const si = require('systeminformation');
const os = require('os');
const { execFile } = require('child_process');
const { psJson, psStream } = require('./ps');
const { memorySlots, slotName } = require('./smbios');

// Fields that identify this exact machine. The UI hides them unless the user asks.
const PRIVATE = 'private';
const priv = (v) => ({ [PRIVATE]: v || null });

// Everything Windows-specific that systeminformation gets wrong or misses, read in one PowerShell call.
const EXTRA = `
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class DmTopo {
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetLogicalProcessorInformationEx(int rel, IntPtr buf, ref int len);
  [DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(int f);
  public static string Cores() {
    int len = 0; GetLogicalProcessorInformationEx(0, IntPtr.Zero, ref len);
    IntPtr b = Marshal.AllocHGlobal(len);
    try {
      if (!GetLogicalProcessorInformationEx(0, b, ref len)) return "";
      var parts = new List<string>(); int off = 0;
      while (off < len) { int size = Marshal.ReadInt32(b, off + 4); parts.Add(Marshal.ReadByte(b, off + 9) + ":" + Marshal.ReadByte(b, off + 8)); off += size; }
      return string.Join(",", parts);
    } finally { Marshal.FreeHGlobal(b); }
  }
}
'@
$feat = [ordered]@{ 'SSE3'=13; 'SSSE3'=36; 'SSE4.1'=37; 'SSE4.2'=38; 'AVX'=39; 'AVX2'=40; 'AVX-512'=41; 'RDRAND'=28 }
$cv = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
$parts = Get-Partition -ErrorAction SilentlyContinue | Where-Object DriveLetter
$pd = @(Get-PhysicalDisk -ErrorAction SilentlyContinue)
$sb = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\SecureBoot\\State' -ErrorAction SilentlyContinue).UEFISecureBootEnabled
$smb = try { [Convert]::ToBase64String((Get-CimInstance -Namespace root\\wmi -ClassName MSSmBios_RawSMBiosTables -ErrorAction Stop).SMBiosData) } catch { $null }
[pscustomobject]@{
  cores = [DmTopo]::Cores()
  features = @($feat.Keys | Where-Object { [DmTopo]::IsProcessorFeaturePresent($feat[$_]) })
  smbios = $smb
  displayVersion = $cv.DisplayVersion; ubr = $cv.UBR; edition = $cv.EditionID
  secureBoot = $sb
  lastBoot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToString('o')
  disks = @(Get-Disk -ErrorAction SilentlyContinue | ForEach-Object { $n = $_.Number; $p = $pd | Where-Object DeviceId -eq "$n"
    [pscustomobject]@{ number=$n; name=$_.FriendlyName; bus=[string]$_.BusType; style=[string]$_.PartitionStyle; health=[string]$_.HealthStatus; size=$_.Size
      firmware=$_.FirmwareVersion; media=$(if($p){[string]$p.MediaType}); serial=$_.SerialNumber; boot=$_.IsBoot
      letters=@($parts | Where-Object DiskNumber -eq $n | ForEach-Object { [string]$_.DriveLetter + ':' }) } })
}`;

// NVIDIA cards: nvidia-smi is fast and has far more detail than WMI.
const NV_STATIC = ['name', 'vbios_version', 'pcie.link.gen.max', 'pcie.link.width.max', 'clocks.max.graphics', 'clocks.max.memory', 'power.max_limit', 'memory.total', 'driver_version'];
const NV_LIVE = ['utilization.gpu', 'utilization.memory', 'memory.used', 'memory.total', 'temperature.gpu', 'power.draw', 'power.limit', 'clocks.gr', 'clocks.mem', 'fan.speed', 'pstate', 'pcie.link.gen.current', 'pcie.link.width.current'];
function nvidia(fields) {
  return new Promise((resolve) => {
    execFile('nvidia-smi', [`--query-gpu=${fields.join(',')}`, '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 4000 }, (err, out) => {
      if (err) return resolve(null);
      resolve(out.trim().split(/\r?\n/).map((line) => {
        const vals = line.split(',').map((v) => v.trim());
        return Object.fromEntries(fields.map((f, i) => { const v = vals[i]; return [f, !v || v === '[N/A]' ? null : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]; }));
      }));
    });
  });
}
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

let staticCache = null;
async function hardware(displays = []) {
  if (staticCache) return staticCache;
  const safe = (p, fallback) => p.catch(() => fallback);
  const [cpu, win32cpu, memLayout, board, bios, system, chassis, osInfo, gfx, nics, battery, extraRows, nv] = await Promise.all([
    si.cpu(),
    safe(psJson('Get-CimInstance Win32_Processor | Select-Object Name,MaxClockSpeed,NumberOfCores,NumberOfLogicalProcessors,ProcessorId'), []),
    safe(si.memLayout(), []), safe(si.baseboard(), {}), safe(si.bios(), {}), safe(si.system(), {}), safe(si.chassis(), {}),
    safe(si.osInfo(), {}), safe(si.graphics(), { controllers: [], displays: [] }),
    safe(si.networkInterfaces(), []), safe(si.battery(), {}), safe(psJson(EXTRA), [{}]), nvidia(NV_STATIC),
  ]);
  const w = win32cpu[0] || {};
  const x = extraRows[0] || {};

  // Cores: "efficiencyClass:flags" per physical core. Highest class = performance cores; flag 1 = has Hyper-Threading.
  const coreList = (x.cores || '').split(',').filter(Boolean).map((c) => c.split(':').map(Number));
  const maxClass = Math.max(0, ...coreList.map((c) => c[0]));
  const hybrid = coreList.length && coreList.some((c) => c[0] !== maxClass);
  const pCores = coreList.filter((c) => c[0] === maxClass).length;

  let slots = [];
  try { if (x.smbios) slots = memorySlots(Buffer.from(x.smbios, 'base64')); } catch { /* fall back to the WMI list below */ }
  if (!slots.length) {
    slots = memLayout.filter((m) => m.size).map((m) => ({ locator: m.bank, bank: '', size: m.size, filled: true, type: m.type, ratedMTs: null, configuredMTs: m.clockSpeed, maker: m.manufacturer, part: m.partNum, serial: m.serialNum, rank: null, voltage: m.voltageConfigured }));
  }
  const filled = slots.filter((s) => s.filled);
  const channels = new Set(filled.map((s) => (slotName(s.locator, s.bank) || {}).channel).filter(Boolean));

  const nvStatic = nv || [];
  staticCache = {
    cpu: {
      name: (w.Name || `${cpu.manufacturer} ${cpu.brand}`).replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim(),
      vendor: cpu.vendor, socket: cpu.socket, family: cpu.family, model: cpu.model, stepping: cpu.stepping,
      cores: w.NumberOfCores || cpu.physicalCores, threads: w.NumberOfLogicalProcessors || cpu.cores,
      pCores: hybrid ? pCores : null, eCores: hybrid ? coreList.length - pCores : null,
      baseGHz: w.MaxClockSpeed ? w.MaxClockSpeed / 1000 : cpu.speed,
      cache: cpu.cache, virtualization: cpu.virtualization, features: x.features || [], id: priv(w.ProcessorId),
    },
    memory: {
      usable: os.totalmem(), installed: filled.reduce((t, s) => t + s.size, 0) || os.totalmem(),
      slotCount: slots.length || board.memSlots || null, maxSupported: board.memMax || null,
      channels: channels.size || null,
      slots: slots.map((s) => ({ ...s, name: slotName(s.locator, s.bank), serial: priv(s.serial) })),
    },
    gpus: gfx.controllers.map((g, i) => {
      const n = nvStatic.find((v) => v.name === g.model) || (g.vendor && /nvidia/i.test(g.vendor) ? nvStatic[i] : null);
      return {
        model: g.model, vendor: g.vendor, vramMB: (n && num(n['memory.total'])) || g.vram || g.memoryTotal, driver: (n && n.driver_version) || g.driverVersion, bus: g.bus,
        vbios: n && n.vbios_version, pcieMax: n && n['pcie.link.gen.max'] ? `PCIe ${n['pcie.link.gen.max']}.0 x${n['pcie.link.width.max']}` : null,
        maxCore: n && num(n['clocks.max.graphics']), maxMem: n && num(n['clocks.max.memory']), maxPower: n && num(n['power.max_limit']), nvidia: !!n,
      };
    }),
    displays,
    board: { maker: board.manufacturer, model: board.model, version: board.version, serial: priv(board.serial) },
    bios: { vendor: bios.vendor, version: bios.version, date: bios.releaseDate },
    system: { maker: system.manufacturer, model: system.model, chassis: chassis.type, virtual: system.virtual, uuid: priv(system.uuid) },
    drives: (x.disks || []).sort((a, b) => a.number - b.number).map((d) => ({
      number: d.number, name: d.name, type: d.media && d.media !== 'Unspecified' ? d.media : d.bus === 'USB' ? 'External' : 'Unknown',
      bus: d.bus, style: d.style, health: d.health, size: d.size, firmware: (d.firmware || '').trim(), boot: d.boot, letters: d.letters || [], serial: priv((d.serial || '').trim()),
    })),
    network: nics.filter((n) => !n.internal && !n.virtual && n.operstate === 'up').map((n) => ({
      name: n.iface, adapter: n.ifaceName, type: n.type, speedMbps: n.speed, dhcp: n.dhcp, default: n.default, mtu: n.mtu || null,
      ip4: priv(n.ip4), ip6: priv(n.ip6), gateway: priv(n.gateway), mac: priv(n.mac),
    })),
    os: {
      name: osInfo.distro, version: x.displayVersion || osInfo.codename, build: `${osInfo.build || osInfo.release}${x.ubr ? '.' + x.ubr : ''}`, edition: x.edition,
      arch: osInfo.arch, uefi: osInfo.uefi, secureBoot: x.secureBoot === 1 ? true : x.secureBoot === 0 ? false : null,
      installed: osInfo.installDate, lastBoot: x.lastBoot, hypervisor: osInfo.hypervisor, gpuApis: osInfo.hwAcceleration || [], hostname: priv(osInfo.hostname),
    },
    battery: battery && battery.hasBattery ? { percent: battery.percent, charging: battery.isCharging, health: battery.maxCapacity && battery.designedCapacity ? Math.round((battery.maxCapacity / battery.designedCapacity) * 100) : null, cycles: battery.cycleCount } : null,
  };
  return staticCache;
}

// Real CPU clock and disk activity come from Windows performance counters, sampled by one long-running PowerShell.
// shortcut: counters are read through WMI classes (locale-independent); if WMI is broken these values just stay empty.
let counters = null, counterProc = null;
function startCounters() {
  if (counterProc) return;
  counterProc = psStream(`while ($true) {
    $c = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
    $d = @(Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object Name -ne '_Total' | ForEach-Object {
      [pscustomobject]@{ name=$_.Name; read=[double]$_.DiskReadBytesPersec; write=[double]$_.DiskWriteBytesPersec; busy=100-[double]$_.PercentIdleTime } })
    [pscustomobject]@{ perf=[double]$c.PercentProcessorPerformance; freq=[double]$c.ProcessorFrequency; disks=$d } | ConvertTo-Json -Compress -Depth 3
    Start-Sleep -Seconds 2 }`, (j) => { counters = j; });
}
function stopCounters() { if (counterProc) { counterProc.kill(); counterProc = null; } }

let peakGHz = 0;
async function live({ gpu = false } = {}) {
  startCounters();
  const [load, mem, net, nv, gfx] = await Promise.all([
    si.currentLoad(), si.mem(), si.networkStats('*').catch(() => []),
    gpu ? nvidia(NV_LIVE) : null,
    gpu ? si.graphics().catch(() => null) : null,
  ]);
  const up = net.filter((n) => n.operstate === 'up');
  const ghz = counters && counters.freq ? (counters.freq * counters.perf) / 100 / 1000 : null;
  if (ghz) peakGHz = Math.max(peakGHz, ghz);
  let gpus = null;
  if (gpu) {
    gpus = (gfx ? gfx.controllers : []).map((g, i) => {
      const n = nv && nv[i];
      if (n) return { util: num(n['utilization.gpu']), memUtil: num(n['utilization.memory']), memUsed: num(n['memory.used']), memTotal: num(n['memory.total']), temp: num(n['temperature.gpu']), power: num(n['power.draw']), powerLimit: num(n['power.limit']), core: num(n['clocks.gr']), memClock: num(n['clocks.mem']), fan: num(n['fan.speed']), pstate: n.pstate, pcie: n['pcie.link.gen.current'] ? `PCIe ${n['pcie.link.gen.current']}.0 x${n['pcie.link.width.current']}` : null };
      return { util: g.utilizationGpu, memUsed: g.memoryUsed, memTotal: g.memoryTotal, temp: g.temperatureGpu, power: g.powerDraw, powerLimit: g.powerLimit, core: g.clockCore, memClock: g.clockMemory, fan: g.fanSpeed };
    });
  }
  return {
    cpu: load.currentLoad, cores: load.cpus.map((c) => c.load), ghz, peakGHz: peakGHz || null,
    memUsed: mem.active, memTotal: mem.total, swapUsed: mem.swapused, swapTotal: mem.swaptotal,
    netRx: up.reduce((t, n) => t + (n.rx_sec || 0), 0), netTx: up.reduce((t, n) => t + (n.tx_sec || 0), 0), uptime: os.uptime(),
    disks: counters ? counters.disks : null, gpus,
  };
}

module.exports = { hardware, live, stopCounters, PRIVATE };
