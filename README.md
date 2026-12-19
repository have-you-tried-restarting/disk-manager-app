# Disk Manager

A Windows desktop app: a cleaner, friendlier Task Manager that also shows what is filling your disks.

- See every drive and what is taking up space
- Browse folders by size and send junk to the Recycle Bin
- View and end running processes
- Check Windows Defender status, startup apps and possibly unwanted programs

## Run it

Needs Windows 10/11 and [Node.js](https://nodejs.org) 20+.

```
npm install
npm start
```

Run `npm test` for the unit tests.

## What it does not do

- It never deletes Windows, Program Files or your profile folders, and folder deletes go to the Recycle Bin.
- "Possibly unwanted" flags are name-based hints, and the running-program check looks at signatures and folders. Neither is a virus scan: use the Defender buttons for that.
- Some processes and folders need administrator rights; the app runs without them and says when it is blocked.
