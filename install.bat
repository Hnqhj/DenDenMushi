@echo off
chcp 65001 >nul 2>&1
echo ============================================
echo   Phone Bug Voice Clone - One-Click Install
echo ============================================
echo.

set "SCRIPT_DIR=%~dp0"
set "PLUGIN_ROOT=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins"
set "TARGET_DIR=%PLUGIN_ROOT%\com.local.indextts2.voiceclone"
set "NODE_SOURCE=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Developer\Workflow Integrations\Examples\SamplePlugin\WorkflowIntegration.node"

echo Script directory: %SCRIPT_DIR%
echo Target directory: %TARGET_DIR%
echo.

echo [1/4] Checking prerequisites...
if not exist "%NODE_SOURCE%" (
    echo ERROR: WorkflowIntegration.node not found.
    echo Please install DaVinci Resolve Studio and ensure the Developer SDK is available.
    pause
    exit /b 1
)

echo [2/4] Checking if Resolve is running...
tasklist | findstr /i "Resolve.exe" >nul
if %errorlevel%==0 (
    echo WARNING: DaVinci Resolve is currently running.
    echo Please close Resolve before installing to avoid file lock issues.
    pause
    exit /b 1
)

echo [3/4] Installing plugin...
if not exist "%PLUGIN_ROOT%" mkdir "%PLUGIN_ROOT%"
if exist "%TARGET_DIR%" (
    echo Removing existing installation...
    rmdir /s /q "%TARGET_DIR%" 2>nul
    timeout /t 2 /nobreak >nul
)
mkdir "%TARGET_DIR%"

echo Copying backend...
xcopy /e /i /q /y "%SCRIPT_DIR%backend" "%TARGET_DIR%\backend"
echo Copying electron...
xcopy /e /i /q /y "%SCRIPT_DIR%electron" "%TARGET_DIR%\electron"
echo Copying scripts...
xcopy /e /i /q /y "%SCRIPT_DIR%scripts" "%TARGET_DIR%\scripts"
echo Copying ui...
xcopy /e /i /q /y "%SCRIPT_DIR%ui" "%TARGET_DIR%\ui"
echo Copying files...
copy /y "%SCRIPT_DIR%app-config.json" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%main.js" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%manifest.xml" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%package.json" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%package-lock.json" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%README.md" "%TARGET_DIR%"
copy /y "%SCRIPT_DIR%.gitignore" "%TARGET_DIR%"
copy /y "%NODE_SOURCE%" "%TARGET_DIR%\electron\WorkflowIntegration.node"

echo [4/4] Verifying installation...
if not exist "%TARGET_DIR%\app-config.json" (
    echo ERROR: app-config.json was not copied!
    pause
    exit /b 1
)
echo   OK: app-config.json found
echo.

echo Installation complete!
echo Plugin installed to: %TARGET_DIR%
echo.
echo Next steps:
echo 1. Restart DaVinci Resolve Studio
echo 2. Open Workspace > Workflow Integrations > Phone Bug Voice Clone
echo 3. Configure model paths in the plugin settings
pause
