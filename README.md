<p align="center"><img src="build/icon.png" width="96" alt="Disk Manager icon"></p>

<h1 align="center">Disk Manager</h1>

<p align="center">See what is filling your drives, what is running, what is inside your PC, and whether anything looks off.<br>A friendlier Task Manager for Windows 10 and 11.</p>

<p align="center">
  <a href="https://github.com/have-you-tried-restarting/disk-manager-app/releases/latest"><img src="https://img.shields.io/github/v/release/have-you-tried-restarting/disk-manager-app?label=release" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4" alt="Windows 10 or 11">
  <img src="https://img.shields.io/badge/admin%20rights-not%20needed-2ea44f" alt="No admin rights needed">
  <img src="https://img.shields.io/badge/internet-not%20used-2ea44f" alt="Makes no internet connections">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
</p>

<p align="center"><img src="docs/showcase.gif" alt="A tour of Disk Manager with made-up example data: the Overview with live CPU, memory and network graphs and drive cards; Storage scanning drive C and drilling into a user folder with its largest files; Processes grouped by app; the System tabs for CPU, memory slots, graphics card and drives; Security with a flagged download, possibly unwanted programs; and the privacy and safety panel" width="960"></p>

<p align="center"><sub>Shown with made-up example data.</sub></p>

---

## Download

1. Open the **[Releases](../../releases/latest)** page.
2. Download one of these:
   - **`Disk-Manager-Setup-x.y.z.exe`**: installs the app with a Start menu and desktop shortcut. Uninstall it any time from Windows Settings.
   - **`Disk-Manager-Portable-x.y.z.exe`**: no install. Double-click it and it runs. Delete the file when you are done.
3. Run it.

> **Downloaded the ZIP from the green "Code" button instead?** That is the source code, not the app. Either grab the `.exe` from Releases, or unzip it and double-click **`Start Disk Manager.bat`**. The first run needs [Node.js](https://nodejs.org) (the .bat opens the download page if it's missing) and takes a minute to set up.

> **"Windows protected your PC"?** The app is not code-signed yet (a certificate costs money), so SmartScreen warns about it. Click **More info**, then **Run anyway**. If you'd rather check first, the code is all here and you can build the app yourself (see below).

## What it does

| Page | What you get |
|---|---|
| **Overview** | Live CPU, memory and network graphs, every drive with how full it is, one-click cleanup of the Recycle Bin and temporary files, and a quick summary of your PC. |
| **Storage** | Scan any drive, then click through folders sorted by size. Common folders are labelled ("Safe to clean", "Leave alone") with a short note on what they are. Shows your largest files too. Send folders to the Recycle Bin or open them in Explorer. |
| **Processes** | Everything running, grouped by app, with CPU and memory use. Search, sort and end tasks. |
| **System** | CPU-Z style details: CPU model, clocks, caches and per-thread load; RAM sticks, speed and free slots; GPU load, temperature, power, clocks and video memory; displays; motherboard and BIOS; physical drives and their health; network adapters; Windows version and build. **Copy specs** copies a clean summary for forums or Discord. |
| **Security** | Windows Defender status, past detections and a quick-scan button. Checks running programs for missing signatures or odd locations, flags installed programs known to be unwanted (driver updaters, "PC optimizers", toolbars), and lists what starts with Windows. |

## Privacy and safety

- **Nothing leaves your PC.** No internet connections, accounts, ads, analytics or tracking.
- **Nothing is saved.** Results live in memory and are gone when you close the app.
- **Nothing extra is installed.** No drivers, services, browser add-ons or startup entries.
- **Nothing is deleted without asking.** Every delete, cleanup, uninstall and "End task" asks first, and folders go to the Recycle Bin.
- **Windows is protected.** Windows, Program Files and your main profile folders can't be deleted from the app.
- **Serials stay hidden.** Serial numbers, IP and MAC addresses are hidden unless you turn them on, and "Copy specs" never includes them.
- **No admin rights needed.** Virus scans are done by Windows Defender itself.

Good to know: the "possibly unwanted" and "worth a look" flags are hints based on names, signatures and folders. They are not a virus scan. Use the Defender buttons for that.

## Build it yourself

Needs [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/have-you-tried-restarting/disk-manager-app.git
cd disk-manager-app
npm install
npm start
```

On Windows you can also just double-click `Start Disk Manager.bat`.

- `npm test` runs the tests.
- `npm run dist` builds the installer and portable `.exe` into `dist/`.
- `npm run showcase` rebuilds `docs/showcase.gif` from fake demo data (needs [ffmpeg](https://ffmpeg.org) on your PATH).

## Troubleshooting

- **A process won't end, or a folder shows as smaller than expected.** Some system processes and folders need administrator rights. The app tells you when it is blocked.
- **No GPU temperature or power numbers.** These come from the graphics driver. NVIDIA cards report them; some others don't.
- **CPU temperature isn't shown.** Windows doesn't share it without extra drivers, and the app doesn't install any.

## License

[MIT](LICENSE). Free to use, change and share.
