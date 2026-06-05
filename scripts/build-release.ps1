[CmdletBinding()]
param(
    [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$OutputDir = "dist"
$releaseName = "dianhuachong-v$Version"
$releaseDir = Join-Path $projectRoot $OutputDir $releaseName
$zipPath = Join-Path $projectRoot $OutputDir "$releaseName.zip"

Write-Host "========================================"
Write-Host "  Building Release: $releaseName"
Write-Host "========================================"
Write-Host ""

# Clean and create release directory
if (Test-Path $releaseDir) {
    Remove-Item -Recurse -Force $releaseDir
}
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null

# Files to include in release
$itemsToCopy = @(
    ".gitignore",
    "app-config.json",
    "backend",
    "electron",
    "main.js",
    "manifest.xml",
    "package-lock.json",
    "package.json",
    "README.md",
    "scripts",
    "ui"
)

Write-Host "[1/4] Copying project files..."
foreach ($item in $itemsToCopy) {
    $src = Join-Path $projectRoot $item
    $dst = Join-Path $releaseDir $item
    if (Test-Path $src) {
        if ((Get-Item $src).PSIsContainer) {
            Copy-Item -Recurse -Force $src $dst
        } else {
            Copy-Item -Force $src $dst
        }
        Write-Host "  Copied: $item"
    } else {
        Write-Host "  Skipped (not found): $item"
    }
}
Write-Host ""

# Create install script for end users
Write-Host "[2/4] Creating install script..."
$installScript = @'
@echo off
chcp 65001 >nul 2>&1
echo ============================================
echo   Phone Bug Voice Clone - One-Click Install
echo ============================================
echo.

set "PLUGIN_ROOT=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins"
set "TARGET_DIR=%PLUGIN_ROOT%\com.local.indextts2.voiceclone"
set "NODE_SOURCE=C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Developer\Workflow Integrations\Examples\SamplePlugin\WorkflowIntegration.node"

echo [1/3] Checking prerequisites...
if not exist "%NODE_SOURCE%" (
    echo ERROR: WorkflowIntegration.node not found.
    echo Please install DaVinci Resolve Studio and ensure the Developer SDK is available.
    echo Expected path: %NODE_SOURCE%
    pause
    exit /b 1
)

echo [2/3] Installing plugin...
if not exist "%PLUGIN_ROOT%" mkdir "%PLUGIN_ROOT%"
if exist "%TARGET_DIR%" rmdir /s /q "%TARGET_DIR%"
mkdir "%TARGET_DIR%"

xcopy /e /i /q /y "backend" "%TARGET_DIR%\backend"
xcopy /e /i /q /y "electron" "%TARGET_DIR%\electron"
xcopy /e /i /q /y "scripts" "%TARGET_DIR%\scripts"
xcopy /e /i /q /y "ui" "%TARGET_DIR%\ui"
copy /y "app-config.json" "%TARGET_DIR%"
copy /y "main.js" "%TARGET_DIR%"
copy /y "manifest.xml" "%TARGET_DIR%"
copy /y "package.json" "%TARGET_DIR%"
copy /y "package-lock.json" "%TARGET_DIR%"
copy /y "README.md" "%TARGET_DIR%"
copy /y ".gitignore" "%TARGET_DIR%"
copy /y "%NODE_SOURCE%" "%TARGET_DIR%\electron\WorkflowIntegration.node"

echo [3/3] Installation complete!
echo.
echo Plugin installed to: %TARGET_DIR%
echo.
echo Next steps:
echo 1. Restart DaVinci Resolve Studio
echo 2. Open Workspace ^> Workflow Integrations ^> Phone Bug Voice Clone
echo 3. Configure model paths in the plugin settings
echo.
pause
'@

$installPath = Join-Path $releaseDir "install.bat"
[System.IO.File]::WriteAllText($installPath, $installScript, [System.Text.Encoding]::UTF8)
Write-Host "  Created: install.bat"
Write-Host ""

# Create ZIP archive using .NET to avoid file locking issues
Write-Host "[3/4] Creating ZIP archive..."
if (Test-Path $zipPath) {
    Remove-Item -Force $zipPath
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$compressionLevel = [System.IO.Compression.CompressionLevel]::Optimal
[System.IO.Compression.ZipFile]::CreateFromDirectory($releaseDir, $zipPath, $compressionLevel, $false)

Write-Host "  Created: $zipPath"
Write-Host ""

# Verify
Write-Host "[4/4] Verifying release package..."
$zipSize = (Get-Item $zipPath).Length
Write-Host "  ZIP size: $([math]::Round($zipSize/1MB, 2)) MB"
Write-Host "  ZIP path: $zipPath"
Write-Host ""

# Cleanup temp directory
Remove-Item -Recurse -Force $releaseDir
Write-Host "  Cleaned temp directory"
Write-Host ""

Write-Host "========================================"
Write-Host "  Release build complete!"
Write-Host "========================================"
Write-Host ""
Write-Host "Distribution package: $zipPath"
Write-Host ""
Write-Host "Users can:"
Write-Host "  1. Extract the ZIP"
Write-Host "  2. Run install.bat as Administrator"
Write-Host "  3. Restart DaVinci Resolve Studio"
Write-Host "  4. Open Workspace > Workflow Integrations > Phone Bug Voice Clone"
