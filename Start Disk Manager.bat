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

if not exist node_modules (
  echo First run: setting things up. This takes a minute or two...
  call npm install
  if errorlevel 1 ( echo Setup failed. See the messages above. & pause & exit /b 1 )
)

echo Starting Disk Manager...
call npm start
