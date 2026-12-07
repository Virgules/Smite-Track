# Creates the "Smite Track" shortcut in the Start menu (current user).
# It starts electron.exe directly: no console window flashing.
$dir  = $PSScriptRoot
$exe  = Join-Path $dir 'node_modules\electron\dist\electron.exe'
$lnk  = Join-Path ([Environment]::GetFolderPath('Programs')) 'Smite Track.lnk'
if (-not (Test-Path $exe)) { Write-Host "electron.exe not found: run INSTALLER.bat first"; exit 1 }
$sh = New-Object -ComObject WScript.Shell
$s  = $sh.CreateShortcut($lnk)
$s.TargetPath       = $exe
$s.Arguments        = '"' + $dir + '"'
$s.WorkingDirectory = $dir
$s.IconLocation     = (Join-Path $dir 'icon.ico') + ',0'
$s.Description      = 'Smite Track'
$s.Save()
# Old shortcut (before the rename)
$old = Join-Path ([Environment]::GetFolderPath('Programs')) 'Tracker-Smite.lnk'
if (Test-Path $old) { Remove-Item $old -Force }
Write-Host "Shortcut created: $lnk"
