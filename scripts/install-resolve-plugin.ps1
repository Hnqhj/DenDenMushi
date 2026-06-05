[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$PluginRoot = "C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins",
    [string]$WorkflowNodeSource = "C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Developer\Workflow Integrations\Examples\SamplePlugin\WorkflowIntegration.node"
)

$ErrorActionPreference = "Stop"

function Resolve-FullPath {
    param([Parameter(Mandatory = $true)][string]$Path)

    $executionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
}

function Assert-SafeTarget {
    param(
        [Parameter(Mandatory = $true)][string]$Root,
        [Parameter(Mandatory = $true)][string]$Target
    )

    $rootFull = Resolve-FullPath $Root
    $targetFull = Resolve-FullPath $Target
    $rootWithSlash = $rootFull.TrimEnd('\') + '\'

    if (-not $targetFull.StartsWith($rootWithSlash, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to install outside plugin root. Target: $targetFull Root: $rootFull"
    }
    if ([System.IO.Path]::GetFileName($targetFull) -ne "com.local.indextts2.voiceclone") {
        throw "Refusing to install into unexpected plugin directory: $targetFull"
    }
}

function Copy-ManagedItem {
    param(
        [Parameter(Mandatory = $true)][string]$Source,
        [Parameter(Mandatory = $true)][string]$Destination
    )

    if (-not (Test-Path -LiteralPath $Source)) {
        return
    }

    if ((Get-Item -LiteralPath $Source).PSIsContainer) {
        $sourceFull = Resolve-FullPath $Source
        New-Item -ItemType Directory -Force -Path $Destination | Out-Null
        Get-ChildItem -LiteralPath $Source -Recurse -File | ForEach-Object {
            $relativePath = $_.FullName.Substring($sourceFull.Length).TrimStart('\', '/')
            $targetFile = Join-Path $Destination $relativePath
            $targetDir = Split-Path -Parent $targetFile
            New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
            Copy-Item -LiteralPath $_.FullName -Destination $targetFile -Force
        }
        return
    }

    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Destination) | Out-Null
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

$sourceRoot = Resolve-FullPath (Join-Path $PSScriptRoot "..")
$pluginRootFull = Resolve-FullPath $PluginRoot
$targetRoot = Join-Path $pluginRootFull "com.local.indextts2.voiceclone"
$targetRootFull = Resolve-FullPath $targetRoot

Assert-SafeTarget -Root $pluginRootFull -Target $targetRootFull

Push-Location $sourceRoot
try {
    node scripts/sync-app-config.js
}
finally {
    Pop-Location
}

if (-not (Test-Path -LiteralPath $WorkflowNodeSource)) {
    throw "WorkflowIntegration.node not found: $WorkflowNodeSource"
}

if ($PSCmdlet.ShouldProcess($targetRootFull, "Install 电话虫声纹处理台 without deleting target directory")) {
    New-Item -ItemType Directory -Force -Path $targetRootFull | Out-Null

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

    foreach ($item in $itemsToCopy) {
        $source = Join-Path $sourceRoot $item
        $destination = Join-Path $targetRootFull $item
        Copy-ManagedItem -Source $source -Destination $destination
    }

    $targetNodeDir = Join-Path $targetRootFull "electron"
    New-Item -ItemType Directory -Force -Path $targetNodeDir | Out-Null
    $targetNode = Join-Path $targetNodeDir "WorkflowIntegration.node"
    try {
        Copy-Item -LiteralPath $WorkflowNodeSource -Destination $targetNode -Force
    }
    catch {
        if (Test-Path -LiteralPath $targetNode) {
            Write-Warning "WorkflowIntegration.node is in use; kept existing file at $targetNode"
        }
        else {
            throw
        }
    }
}

Write-Host "Installed Resolve workflow plugin to:"
Write-Host $targetRootFull
Write-Host ""
Write-Host "Restart DaVinci Resolve Studio, then open Workspace > Workflow Integrations > 电话虫声纹处理台."
