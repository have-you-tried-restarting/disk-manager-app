<p align="center"><img src="build/icon.png" width="88" alt="Disk Manager icon"></p>

<h1 align="center">Disk Manager</h1>

<p align="center"><b>Task Manager, if it actually told you things.</b><br>
See what is filling your drives, what is running, what is inside your PC, and whether anything looks off.</p>

<p align="center">
  <a href="https://github.com/have-you-tried-restarting/disk-manager-app/releases/latest"><img src="https://img.shields.io/github/v/release/have-you-tried-restarting/disk-manager-app?style=for-the-badge&color=22C55E&label=download%20for%20windows" alt="Download for Windows"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white" alt="Windows 10 or 11">
  <img src="https://img.shields.io/badge/admin%20rights-not%20needed-22C55E?style=flat-square" alt="No admin rights needed">
  <img src="https://img.shields.io/badge/internet-never%20used-22C55E?style=flat-square" alt="Makes no internet connections">
  <img src="https://img.shields.io/badge/built%20with-Electron-47848F?style=flat-square&logo=electron&logoColor=white" alt="Built with Electron">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-555?style=flat-square" alt="MIT licence"></a>
</p>

<p align="center"><img src="docs/showcase.gif" alt="A tour of Disk Manager with made-up example data: the Overview with live CPU, memory and network graphs and drive cards; Storage scanning drive C and drilling into a user folder with its largest files; Processes grouped by app; the System tabs for CPU, memory slots, graphics card and drives; Security with a flagged download and possibly unwanted programs; and the privacy and safety panel" width="900"></p>

<p align="center"><sub>Every screenshot here uses made-up example data.</sub></p>

<p align="center">
  <b>Find space hogs</b> &nbsp;·&nbsp; <b>Watch every process</b> &nbsp;·&nbsp; <b>Know your hardware</b> &nbsp;·&nbsp; <b>Spot sketchy apps</b> &nbsp;·&nbsp; <b>Nothing leaves your PC</b>
</p>

---

## Quick start

1. Go to the **[latest release](../../releases/latest)**.
2. Download **`Disk-Manager-Setup-x.y.z.exe`** to install it, or **`Disk-Manager-Portable-x.y.z.exe`** to run it without installing.
3. Double-click it. That's it.

> [!NOTE]
> **"Windows protected your PC"?** The app isn't code-signed yet (certificates cost money), so SmartScreen is cautious. Click **More info**, then **Run anyway**. Rather check first? All the code is right here, and you can [build it yourself](#build-it-yourself).

## What's inside

<table>
<tr>
<td width="50%"><img src="docs/screens/overview.png" alt="Overview page with live CPU, memory and network graphs and a card for each drive"></td>
<td>

### Overview
Live CPU, memory and network graphs, a card for every drive showing how full it is, and one-click cleanup for the Recycle Bin and temporary files. Plus a "This PC" summary of your parts.

</td>
</tr>
<tr>
<td>

### Storage
Scan a drive and click into folders, biggest first. Common folders come with a plain-English note and a label: **Safe to clean**, **Careful** or **Leave alone**. Sort by name, files or size, and search inside a folder. Your largest files are listed alongside, and anything you remove goes to the Recycle Bin. A progress bar shows how far the scan is and about how long is left.

</td>
<td width="50%"><img src="docs/screens/storage.png" alt="Storage page drilling into a user folder, with folder sizes, notes and a largest files list"></td>
</tr>
<tr>
<td width="50%"><img src="docs/screens/processes.png" alt="Processes page listing apps grouped by name with CPU and memory use"></td>
<td>

### Processes
Everything that's running, grouped by app, with CPU and memory use. Search, sort, expand an app to see each process, and end tasks. Rows stay still while you point at them, so you don't end the wrong one.

</td>
</tr>
<tr>
<td>

### System, for the nerds
CPU-Z-style detail on every part. CPU model, performance and efficient cores, cache and live clock speed. **Which slot each RAM stick is in**, XMP and channel mode. GPU load, temperature, power, PCIe link and vBIOS. Displays with their real resolution and refresh rate. Which drive letters live on which drive. **Copy specs** gives you a clean summary for forums or Discord.

</td>
<td width="50%"><img src="docs/screens/memory.png" alt="System page Memory tab showing slots A1 and B1 empty and A2 and B2 filled, with dual channel and XMP on"></td>
</tr>
<tr>
<td width="50%"><img src="docs/screens/graphics.png" alt="System page Graphics tab with live GPU load, temperature, power and clocks"></td>
<td>

### Live hardware stats
GPU load, video memory, temperature, power against its limit, fan, clocks and performance state, updated every couple of seconds. NVIDIA cards report the most detail.

</td>
</tr>
<tr>
<td>

### Security
Windows Defender status with a one-click quick scan. Scores running programs, startup items, scheduled tasks and services, and says why: fake Windows names, tampered or missing signatures, hidden or encoded commands, download-and-run tricks, crypto miners. Finds programs hidden from the Windows program list. **Live watch** checks new programs and startup items while the app is open, and the **Task Manager test** catches programs that quit when Task Manager opens and sneak back after. Also checks settings malware changes, and flags installed programs known to be unwanted (driver updaters, "PC optimizers", toolbars). Search and sort everything that is installed, and uninstall from there.

</td>
<td width="50%"><img src="docs/screens/security.png" alt="Security page with Defender protected and an unsigned program from Downloads flagged"></td>
</tr>
</table>

## Private and safe by design

| | |
|---|---|
| 🔒 **Nothing leaves your PC** | No internet connections. No accounts, ads, analytics or tracking. |
| 🧠 **Results aren't saved** | They stay in memory and are gone when you close the app. It only remembers whether sound is on. |
| 📦 **Nothing extra installed** | No drivers, services, browser add-ons or startup entries. |
| ✋ **Nothing deleted without asking** | Every delete, cleanup, uninstall, scan and "End task" asks first. Folders go to the Recycle Bin. |
| 🛡️ **Windows is protected** | Windows, Program Files and your main profile folders can't be deleted from the app. |
| 🙈 **Serials stay hidden** | Serial numbers, IP and MAC addresses are hidden unless you turn them on, and never copied. |
| 👤 **No admin rights** | Runs as a normal app. Virus scans are done by Windows Defender itself. |

The "possibly unwanted" and "worth a look" flags are hints based on names, signatures, folders and commands. They can be wrong both ways, only cover the times you check or have the app open (a program that runs for under 3 seconds can slip past Live watch), and can't see malware hidden deep inside Windows itself. They don't replace an antivirus, so keep Defender (or another one) on and use the scan buttons.

## FAQ

<details>
<summary><b>I downloaded the ZIP from the green "Code" button. Where's the app?</b></summary>

That ZIP is the source code. Either grab the `.exe` from [Releases](../../releases/latest), or unzip it and double-click **`Start Disk Manager.bat`**. That route needs [Node.js](https://nodejs.org) (the .bat opens its download page if it's missing), and the first run takes a minute to set up.
</details>

<details>
<summary><b>A process won't end, or a folder looks smaller than expected.</b></summary>

Some system processes and folders need administrator rights. The app runs without them and tells you when it's blocked.
</details>

<details>
<summary><b>Why no CPU temperature?</b></summary>

Windows doesn't share it without extra drivers, and Disk Manager doesn't install any. GPU temperature comes from the graphics driver, so it shows on cards that report it (NVIDIA does).
</details>

<details>
<summary><b>How do I uninstall it?</b></summary>

Installed version: Windows Settings → Apps → Disk Manager → Uninstall. Portable version: delete the `.exe`. Either way, you can also delete the small `%APPDATA%\Disk Manager` folder, which only holds the app window's cache and your sound setting.
</details>

## Build it yourself

Needs [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/have-you-tried-restarting/disk-manager-app.git
cd disk-manager-app
npm install
npm start
```

| Command | What it does |
|---|---|
| `npm start` | Runs the app from source (or double-click `Start Disk Manager.bat`) |
| `npm test` | Runs the tests |
| `npm run dist` | Builds the installer and portable `.exe` into `dist/` |
| `npm run showcase` | Rebuilds the GIF from fake demo data (needs [ffmpeg](https://ffmpeg.org)) |

## License

[MIT](LICENSE). Free to use, change and share.

<p align="center"><br>If Disk Manager helped you free up some space, a ⭐ helps other people find it.</p>
