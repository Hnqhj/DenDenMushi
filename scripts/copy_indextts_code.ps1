# Copy IndexTTS2 source code to G:\AI声音模型\IndexTTS2
$ErrorActionPreference = "Stop"

$src = "F:\index-tts-V21"
$dest = "G:\AI声音模型\IndexTTS2"

Write-Output "=== Copying IndexTTS2 source code ==="
Write-Output "Source: $src"
Write-Output "Destination: $dest"
Write-Output ""

# Files and dirs to copy from F:\index-tts-V21 (excluding checkpoints and hf_cache which are already there)
$items = @(
    "indextts",
    "tools",
    "tests",
    "examples",
    "assets",
    "archive",
    "webui.py",
    "pyproject.toml",
    "README.md",
    "LICENSE",
    "LICENSE_ZH.txt",
    "DISCLAIMER",
    "MANIFEST.in",
    ".gitignore",
    ".python-version"
)

foreach ($item in $items) {
    $srcPath = Join-Path $src $item
    $dstPath = Join-Path $dest $item
    if (Test-Path $srcPath) {
        $isDir = (Get-Item $srcPath).PSIsContainer
        if ($isDir) {
            Write-Output "Copying directory: $item..."
            robocopy $srcPath $dstPath /E /R:0 /W:0 /NFL /NDL /NJH /NP /MT:8
        } else {
            Write-Output "Copying file: $item..."
            Copy-Item -Path $srcPath -Destination $dstPath -Force
        }
    } else {
        Write-Output "Not found: $item"
    }
}

Write-Output ""
Write-Output "=== Verification ==="
$checks = @(
    "$dest\indextts\infer_v2.py",
    "$dest\indextts\infer.py",
    "$dest\webui.py",
    "$dest\pyproject.toml"
)
$allOk = $true
foreach ($c in $checks) {
    if (Test-Path $c) {
        Write-Output "OK: $c"
    } else {
        Write-Output "MISSING: $c"
        $allOk = $false
    }
}

if ($allOk) {
    Write-Output ""
    Write-Output "All source files copied successfully."
    Write-Output ""
    Write-Output "Updated configuration:"
    Write-Output "  Model directory: G:\AI声音模型\IndexTTS2\checkpoints"
    Write-Output "  Code directory:  G:\AI声音模型\IndexTTS2"
} else {
    Write-Output ""
    Write-Output "Some files are missing."
}
