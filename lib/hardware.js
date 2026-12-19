const si = require('systeminformation');
const os = require('os');
const { psJson } = require('./ps');

// Fields that identify this exact machine. The UI hides them unless the user asks.
const PRIVATE = 'private';

let staticCache = null;
async function hardware() {
  if (staticCache) return staticCache;
  const safe = (p, fallback) => p.catch(() => fallback);
  const [cpu, win32cpu, memLayout, board, bios, system, chassis, osInfo, disks, gfx, nics, battery] = await Promise.all([
    si.cpu(),
    safe(psJson('Get-CimInstance Win32_Processor | Select-Object Name,MaxClockSpeed,NumberOfCores,NumberOfLogicalProcessors'), []),
    safe(si.memLayout(), []), safe(si.baseboard(), {}), safe(si.bios(), {}), safe(si.system(), {}), safe(si.chassis(), {}),
    safe(si.osInfo(), {}), safe(si.diskLayout(), []), safe(si.graphics(), { controllers: [], displays: [] }),
    safe(si.networkInterfaces(), []), safe(si.battery(), {}),
  ]);
  const w = win32cpu[0] || {};
  staticCache = {
    cpu: {
      name: (w.Name || `${cpu.manufacturer} ${cpu.brand}`).replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim(),
      vendor: cpu.vendor, socket: cpu.socket, family: cpu.family, model: cpu.model, stepping: cpu.stepping,
      cores: w.NumberOfCores || cpu.physicalCores, threads: w.NumberOfLogicalProcessors || cpu.cores,
      baseGHz: w.MaxClockSpeed ? w.MaxClockSpeed / 1000 : cpu.speed,
      cache: cpu.cache, virtualization: cpu.virtualization,
    },
    memory: {
      total: os.totalmem(), slots: board.memSlots || null, maxSupported: board.memMax || null,
      modules: memLayout.filter((m) => m.size).map((m) => ({
        size: m.size, bank: m.bank, type: m.type, mhz: m.clockSpeed, formFactor: m.formFactor, maker: m.manufacturer,
        part: (m.partNum || '').trim(), voltage: m.voltageConfigured, serial: { [PRIVATE]: m.serialNum },
      })),
    },
    gpus: gfx.controllers.map((g) => ({ model: g.model, vendor: g.vendor, vramMB: g.vram || g.memoryTotal, driver: g.driverVersion, bus: g.bus })),
    displays: gfx.displays.map((d) => ({ model: d.model, vendor: d.vendor, width: d.currentResX, height: d.currentResY, hz: d.currentRefreshRate, connection: d.connection, main: d.main, depth: d.pixelDepth })),
    board: { maker: board.manufacturer, model: board.model, version: board.version, serial: { [PRIVATE]: board.serial } },
    bios: { vendor: bios.vendor, version: bios.version, date: bios.releaseDate },
    system: { maker: system.manufacturer, model: system.model, chassis: chassis.type, virtual: system.virtual, uuid: { [PRIVATE]: system.uuid } },
    drives: disks.map((d) => ({ name: d.name, vendor: d.vendor, type: d.type, iface: d.interfaceType, size: d.size, smart: d.smartStatus, firmware: d.firmwareRevision, temp: d.temperature, serial: { [PRIVATE]: d.serialNum } })),
    network: nics.filter((n) => !n.internal && !n.virtual && n.operstate === 'up').map((n) => ({
      name: n.iface, adapter: n.ifaceName, type: n.type, speedMbps: n.speed, dhcp: n.dhcp, default: n.default,
      ip4: { [PRIVATE]: n.ip4 }, gateway: { [PRIVATE]: n.gateway }, mac: { [PRIVATE]: n.mac },
    })),
    os: {
      name: osInfo.distro, version: osInfo.codename, build: osInfo.build || osInfo.release, arch: osInfo.arch, uefi: osInfo.uefi,
      installed: osInfo.installDate, hypervisor: osInfo.hypervisor, gpuApis: osInfo.hwAcceleration || [], hostname: { [PRIVATE]: osInfo.hostname },
    },
    battery: battery && battery.hasBattery ? { percent: battery.percent, charging: battery.isCharging, health: battery.maxCapacity && battery.designedCapacity ? Math.round((battery.maxCapacity / battery.designedCapacity) * 100) : null, cycles: battery.cycleCount } : null,
  };
  return staticCache;
}

// Called every couple of seconds; GPU stats are slower so they are only read when asked for.
async function live({ gpu = false } = {}) {
  const [load, speed, mem, net, gfx] = await Promise.all([
    si.currentLoad(), si.cpuCurrentSpeed(), si.mem(), si.networkStats('*').catch(() => []),
    gpu ? si.graphics().catch(() => null) : null,
  ]);
  const up = net.filter((n) => n.operstate === 'up');
  const rx = up.reduce((t, n) => t + (n.rx_sec || 0), 0), tx = up.reduce((t, n) => t + (n.tx_sec || 0), 0);
  return {
    cpu: load.currentLoad, cores: load.cpus.map((c) => c.load), ghz: speed.avg,
    memUsed: mem.active, memTotal: mem.total, swapUsed: mem.swapused, swapTotal: mem.swaptotal,
    netRx: rx, netTx: tx, uptime: os.uptime(),
    gpus: gfx ? gfx.controllers.map((g) => ({ model: g.model, util: g.utilizationGpu, memUsed: g.memoryUsed, memTotal: g.memoryTotal, temp: g.temperatureGpu, power: g.powerDraw, powerLimit: g.powerLimit, core: g.clockCore, memClock: g.clockMemory, fan: g.fanSpeed })) : null,
  };
}

module.exports = { hardware, live, PRIVATE };
