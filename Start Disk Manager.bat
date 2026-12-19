@echo off
title Disk Manager
cd /d "%~dp0"

rem Runs the app from the source code. Most people should download the .exe from the Releases page instead.
where npm >nul 2>nul
if errorlevel 1 (
  echo Disk Manager needs Node.js to run from source.
  echo Opening the download page. Install the LTS version, then run this file again.
  start "" https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo First run: setting things up. This takes a minute or two...
  call npm install
  if errorlevel 1 ( echo Setup failed. See the messages above. & pause & exit /b 1 )
)

rem Start the app as its own window so this console can close straight away.
start "" "node_modules\electron\dist\electron.exe" .
exit /b 0
