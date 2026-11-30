@echo off
rem (The paw icon is used by the installer version. This launcher uses the browser window icon.)
rem Opens the shop app like a normal program (no browser bars) using Chrome or Edge.
rem Keep this file in the same folder as the "app" folder. Do not move the folder later,
rem or the app will look empty (data is tied to its location). Make a backup first if you do.
set "URL=file:///%~dp0app/index.html"
set "URL=%URL:\=/%"
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%B ( start "" %%B --app="%URL%" --allow-file-access-from-files & exit /b )
)
echo Chrome or Edge was not found. Please install one of them.
pause
