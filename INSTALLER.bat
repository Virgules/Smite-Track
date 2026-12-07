@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Smite Track : installation ===
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js n'est pas installe.
  echo Installe la version LTS depuis https://nodejs.org puis relance ce fichier.
  start https://nodejs.org
  pause
  exit /b 1
)
echo Installation des fichiers...
call npm install --no-audit --no-fund
if errorlevel 1 goto :fail_npm
if not exist "node_modules\electron\index.js" goto :fail_npm

if exist "node_modules\electron\dist\electron.exe" goto :ok
echo.
echo Telechargement d'Electron ^(~110 Mo, 1-2 min^)...
rem Electron 45+ n'a plus de script postinstall : le binaire est telecharge
rem au premier require('electron'). On le declenche ici.
node -e "require('electron')"
if not exist "node_modules\electron\dist\electron.exe" (
  echo.
  echo Le telechargement d'Electron a echoue. Envoie une capture de cette fenetre a Claude.
  pause
  exit /b 1
)

:ok
rem Le profil SmiteSource se choisit dans la fenetre de l'appli au premier lancement
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0creer-raccourci.ps1"
echo.
echo Installation terminee. Lance "Smite Track" depuis le menu Demarrer
echo ^(ou double-clic sur Smite-Track.bat^).
pause
exit /b 0

:fail_npm
echo.
echo L'installation a echoue. Envoie une capture de cette fenetre a Claude.
pause
exit /b 1
