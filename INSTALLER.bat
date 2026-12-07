@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Smite Track: install ===
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed.
  echo Install the LTS version from https://nodejs.org then run this file again.
  start https://nodejs.org
  pause
  exit /b 1
)
echo Installing files...
call npm install --no-audit --no-fund
if errorlevel 1 goto :fail_npm
if not exist "node_modules\electron\index.js" goto :fail_npm

if exist "node_modules\electron\dist\electron.exe" goto :ok
echo.
echo Downloading Electron ^(~110 MB, 1-2 min^)...
rem Electron 45+ has no postinstall script: the binary is downloaded
rem on the first require('electron'). We trigger it here.
node -e "require('electron')"
if not exist "node_modules\electron\dist\electron.exe" (
  echo.
  echo Downloading Electron failed. Check your connection and run INSTALLER.bat again.
  echo If it keeps failing: https://github.com/Virgules/Smite-Track/issues
  pause
  exit /b 1
)

:ok
rem The SmiteSource profile is chosen in the app window on first launch
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create-shortcut.ps1"
echo.
echo Install complete. Start "Smite Track" from the Start menu
echo ^(or double-click Smite-Track.bat^).
pause
exit /b 0

:fail_npm
echo.
echo Install failed. Check your connection and run INSTALLER.bat again.
echo If it keeps failing: https://github.com/Virgules/Smite-Track/issues
pause
exit /b 1
