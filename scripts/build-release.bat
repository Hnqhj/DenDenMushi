@echo off
chcp 65001 >nul 2>&1
echo ============================================
echo   Building Release: dianhuachong-v1.0.0
echo ============================================
echo.

set "PROJECT_ROOT=%~dp0.."
set "DIST_DIR=%PROJECT_ROOT%\dist"

set "WIN_DIR=%DIST_DIR%\dianhuachong-v1.0.0-win"
set "WIN_PLUGIN=%WIN_DIR%\com.local.indextts2.voiceclone"
set "WIN_ZIP=%DIST_DIR%\dianhuachong-v1.0.0-win.zip"

set "MAC_DIR=%DIST_DIR%\dianhuachong-v1.0.0-mac"
set "MAC_PLUGIN=%MAC_DIR%\com.local.indextts2.voiceclone"
set "MAC_ZIP=%DIST_DIR%\dianhuachong-v1.0.0-mac.zip"

if exist "%WIN_DIR%" rmdir /s /q "%WIN_DIR%"
if exist "%MAC_DIR%" rmdir /s /q "%MAC_DIR%"
if exist "%WIN_ZIP%" del /f "%WIN_ZIP%"
if exist "%MAC_ZIP%" del /f "%MAC_ZIP%"

mkdir "%WIN_PLUGIN%"
mkdir "%MAC_PLUGIN%"

echo [1/4] Copying project files...

rem Copy to both versions
xcopy /e /i /q /y "%PROJECT_ROOT%\backend" "%WIN_PLUGIN%\backend"
xcopy /e /i /q /y "%PROJECT_ROOT%\electron" "%WIN_PLUGIN%\electron"
xcopy /e /i /q /y "%PROJECT_ROOT%\ui" "%WIN_PLUGIN%\ui"

xcopy /e /i /q /y "%PROJECT_ROOT%\backend" "%MAC_PLUGIN%\backend"
xcopy /e /i /q /y "%PROJECT_ROOT%\electron" "%MAC_PLUGIN%\electron"
xcopy /e /i /q /y "%PROJECT_ROOT%\ui" "%MAC_PLUGIN%\ui"

rem Copy individual files
copy /y "%PROJECT_ROOT%\app-config.json" "%WIN_PLUGIN%\"
copy /y "%PROJECT_ROOT%\main.js" "%WIN_PLUGIN%\"
copy /y "%PROJECT_ROOT%\manifest.xml" "%WIN_PLUGIN%\"
copy /y "%PROJECT_ROOT%\package.json" "%WIN_PLUGIN%\"
copy /y "%PROJECT_ROOT%\package-lock.json" "%WIN_PLUGIN%\"

copy /y "%PROJECT_ROOT%\app-config.json" "%MAC_PLUGIN%\"
copy /y "%PROJECT_ROOT%\main.js" "%MAC_PLUGIN%\"
copy /y "%PROJECT_ROOT%\manifest.xml" "%MAC_PLUGIN%\"
copy /y "%PROJECT_ROOT%\package.json" "%MAC_PLUGIN%\"
copy /y "%PROJECT_ROOT%\package-lock.json" "%MAC_PLUGIN%\"

copy /y "%PROJECT_ROOT%\README.md" "%WIN_DIR%\"
copy /y "%PROJECT_ROOT%\README.md" "%MAC_DIR%\"

echo   Done.
echo.

echo [2/4] Copying setup scripts...
copy /y "%PROJECT_ROOT%\setup.bat" "%WIN_DIR%\"
copy /y "%PROJECT_ROOT%\setup.sh" "%MAC_DIR%\"
echo   Done.
echo.

echo [3/4] Creating Windows ZIP...
powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('%WIN_DIR%', '%WIN_ZIP%', [System.IO.Compression.CompressionLevel]::Optimal, $false)"
for %%F in ("%WIN_ZIP%") do echo   Win ZIP: %%~zF bytes
echo.

echo [4/4] Creating macOS ZIP...
powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('%MAC_DIR%', '%MAC_ZIP%', [System.IO.Compression.CompressionLevel]::Optimal, $false)"
for %%F in ("%MAC_ZIP%") do echo   Mac ZIP: %%~zF bytes
echo.

echo ============================================
echo   Release build complete!
echo ============================================
echo.
echo   Windows: %WIN_ZIP%
echo   macOS:   %MAC_ZIP%
echo.
pause
