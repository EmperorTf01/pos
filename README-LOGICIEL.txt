ANIMAL SHOP POS - DESKTOP VERSION
=================================

OPTION 1 - Make a real Windows installer (.exe)  [recommended]
Do this once, on any Windows PC with internet:
 1. Install Node.js (LTS) from https://nodejs.org
 2. Open this folder, click the address bar, type  cmd  and press Enter
 3. Run:   npm install
 4. Run:   npm run dist
 5. Open the new "dist" folder. You get:
      "Animal Shop POS Setup 1.0.0.exe"  -> installer (desktop shortcut, Start menu)
      "Animal Shop POS 1.0.0.exe"        -> portable, runs from a USB key
 Copy the installer to the shop PC and install it.

To test without building:   npm install   then   npm start

OPTION 2 - No install at all
 Double-click  start-without-install.bat  (needs Chrome or Edge).
 It opens the app in its own window like a program.

NOTES
 - Data is saved on the PC inside the app. Make backups (Settings > Backup).
 - Updating the app: replace app/index.html with the new file, rebuild, reinstall.
   Your data stays (the installer keeps it).
 - F11 = full screen. Camera scanning works. Printing opens the normal Windows print window.
 - The installer is not code-signed, so Windows may show "Unknown publisher":
   click "More info" > "Run anyway".

ICON (cat paw)
 - Installer version (Option 1): the paw icon is built into the .exe, the desktop shortcut and the taskbar.
   If you still see an old icon, uninstall the old version first, then install the new one.
 - No-install version (Option 2): run create-desktop-shortcut.bat once to get a desktop shortcut with the paw icon.
   Windows may show the Chrome/Edge icon on the taskbar while it runs: this is normal for that option.
   Use the installer (Option 1) if you want the paw on the taskbar.
 - Installed from the browser (PWA): remove the old installed app (chrome://apps > right-click > Remove),
   clear the site data, then install again so the new icon is used.
