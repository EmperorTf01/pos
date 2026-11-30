@echo off
rem Creates a desktop shortcut "Animal Shop POS" with the paw icon (for the no-install option).
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Animal Shop POS.lnk'); $s.TargetPath='%~dp0start-without-install.bat'; $s.IconLocation='%~dp0app\icon.ico'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Save()"
echo Shortcut created on your desktop.
pause
