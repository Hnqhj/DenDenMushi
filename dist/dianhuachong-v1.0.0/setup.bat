@echo off
chcp 65001 >nul 2>&1
echo ============================================
echo   Phone Bug Voice Clone - Environment Setup
echo ============================================
echo.

set "PLUGIN_DIR=%~dp0com.local.indextts2.voiceclone"
set "RESOLVE_DIR=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.local.indextts2.voiceclone"
set "NODE_SOURCE=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Developer\Workflow Integrations\Examples\SamplePlugin\WorkflowIntegration.node"

echo Plugin directory: %PLUGIN_DIR%
echo Resolve directory: %RESOLVE_DIR%
echo.

echo [1/5] Checking prerequisites...
if not exist "%PLUGIN_DIR%" (
    echo ERROR: Plugin folder not found: %PLUGIN_DIR%
    echo Please ensure you extracted the ZIP correctly.
    pause
    exit /b 1
)
if not exist "%NODE_SOURCE%" (
    echo ERROR: WorkflowIntegration.node not found.
    echo Please install DaVinci Resolve Studio with Developer SDK.
    echo Expected: %NODE_SOURCE%
    pause
    exit /b 1
)
echo   OK.
echo.

echo [2/5] Installing Node.js dependencies...
cd /d "%PLUGIN_DIR%"
call npm install
if errorlevel 1 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
)
echo   Done.
echo.

echo [3/5] Installing Python dependencies...
call pip install -r "%PLUGIN_DIR%\backend\requirements.txt"
if errorlevel 1 (
    echo ERROR: pip install failed.
    pause
    exit /b 1
)
echo   Done.
echo.

echo [4/5] Copying WorkflowIntegration.node...
copy /y "%NODE_SOURCE%" "%PLUGIN_DIR%\electron\WorkflowIntegration.node" >nul 2>&1
if errorlevel 1 (
    echo   WARNING: Failed to copy to extracted directory.
) else (
    echo   Copied to extracted directory.
)
if exist "%RESOLVE_DIR%\electron" (
    copy /y "%NODE_SOURCE%" "%RESOLVE_DIR%\electron\WorkflowIntegration.node" >nul 2>&1
    if errorlevel 1 (
        echo   WARNING: Failed to copy to Resolve directory. Is Resolve running?
    ) else (
        echo   Copied to Resolve directory.
    )
)
echo   Done.
echo.

echo [5/5] Verifying...
if exist "%RESOLVE_DIR%\electron\WorkflowIntegration.node" (
    echo   OK: WorkflowIntegration.node found in Resolve directory.
) else if exist "%PLUGIN_DIR%\electron\WorkflowIntegration.node" (
    echo   OK: WorkflowIntegration.node found in extracted directory.
    echo   Make sure to copy the entire folder to Resolve.
) else (
    echo   WARNING: WorkflowIntegration.node not found in either location.
)
echo.

echo ============================================
echo   Environment setup complete!
echo ============================================
echo.
if not exist "%RESOLVE_DIR%\app-config.json" (
    echo Next step: Copy the "com.local.indextts2.voiceclone" folder to:
    echo   C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\
    echo.
)
echo Then restart DaVinci Resolve and open:
echo   Workspace ^> Workflow Integrations ^> Phone Bug Voice Clone
echo.
pause
