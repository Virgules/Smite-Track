# Crée le raccourci "Smite Track" dans le menu Démarrer (utilisateur courant).
# Il lance directement electron.exe : pas de fenêtre de console qui clignote.
$dir  = $PSScriptRoot
$exe  = Join-Path $dir 'node_modules\electron\dist\electron.exe'
$lnk  = Join-Path ([Environment]::GetFolderPath('Programs')) 'Smite Track.lnk'
if (-not (Test-Path $exe)) { Write-Host "electron.exe introuvable : lance d'abord INSTALLER.bat"; exit 1 }
$sh = New-Object -ComObject WScript.Shell
$s  = $sh.CreateShortcut($lnk)
$s.TargetPath       = $exe
$s.Arguments        = '"' + $dir + '"'
$s.WorkingDirectory = $dir
$s.IconLocation     = (Join-Path $dir 'icon.ico') + ',0'
$s.Description      = 'Smite Track'
$s.Save()
# Ancien raccourci (avant le changement de nom)
$old = Join-Path ([Environment]::GetFolderPath('Programs')) 'Tracker-Smite.lnk'
if (Test-Path $old) { Remove-Item $old -Force }
Write-Host "Raccourci cree : $lnk"
