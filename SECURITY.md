# Security policy

## Reporting a problem

If you find a security or privacy problem, please **don't open a public issue**. Report it privately instead:

1. Go to the [Security tab](https://github.com/have-you-tried-restarting/disk-manager-app/security) of this repository.
2. Click **Report a vulnerability** and describe what you found.

Only the maintainer can see these reports. This is a hobby project, so there's no fixed response time, but security reports come first.

Only the latest version gets fixes.

## What the app can access

It runs with your normal user rights, never as administrator, and makes no internet connections.

| What | How it's used |
| --- | --- |
| Running programs, their commands and signatures | Read to score them on the Security page and in Live watch. |
| Startup items, scheduled tasks, services and some Windows settings | Read only. This includes the Run box history, which is checked for commands malware asks people to paste. |
| Files and folders | Names and sizes are read for Storage. Deleting asks first. |
| Windows Defender | Asked for its status, and to scan when you click a scan button. |
| PowerShell | Used to read the details above. Names and paths are passed as data, never as part of a command. |

Results stay in memory and are gone when you close the app. The only thing it remembers is whether sound is on.

## Things worth reporting

- Any way a file name, program or startup item could make the app run a command.
- Any way to delete something the app should protect.
- Anything the app sends over the internet or saves to disk about you or your PC.

A program the Security page missed or flagged by mistake is a normal bug, so a public issue is fine. Please don't attach malware.
