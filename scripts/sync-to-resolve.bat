@echo off
chcp 65001 >nul 2>&1
echo Syncing UI files to Resolve plugin directory...

set "SRC=d:\Documents\tts\ui"
set "DST=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.local.indextts2.voiceclone\ui"

copy /y "%SRC%\styles.css" "%DST%\styles.css"
copy /y "%SRC%\renderer.js" "%DST%\renderer.js"
copy /y "%SRC%\index.html" "%DST%\index.html"

echo.
echo Done! Restart DaVinci Resolve to see changes.
pause
