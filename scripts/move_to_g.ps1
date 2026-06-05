# 将 D: 盘的模型文件移动到 G:\AI声音模型
$ErrorActionPreference = "Stop"

$srcIndex = "D:\IndexTTS2"
$srcVox = "D:\VoxCPM2"
$dest = "G:\AI声音模型"

Write-Output "=== Moving model files from D: to G:\AI声音模型 ==="

# Create destination directories
New-Item -ItemType Directory -Path "$dest\IndexTTS2" -Force | Out-Null
New-Item -ItemType Directory -Path "$dest\VoxCPM2" -Force | Out-Null

# Move IndexTTS2
if (Test-Path $srcIndex) {
    Write-Output "Moving IndexTTS2 from $srcIndex to $dest\IndexTTS2..."
    Move-Item -Path "$srcIndex\*" -Destination "$dest\IndexTTS2" -Force
    Remove-Item -Path $srcIndex -Recurse -Force
    Write-Output "IndexTTS2 moved."
} else {
    Write-Output "Source not found: $srcIndex"
}

# Move VoxCPM2
if (Test-Path $srcVox) {
    Write-Output "Moving VoxCPM2 from $srcVox to $dest\VoxCPM2..."
    Move-Item -Path "$srcVox\*" -Destination "$dest\VoxCPM2" -Force
    Remove-Item -Path $srcVox -Recurse -Force
    Write-Output "VoxCPM2 moved."
} else {
    Write-Output "Source not found: $srcVox"
}

# Verify
Write-Output ""
Write-Output "=== Verification ==="
$checks = @(
    "$dest\IndexTTS2\checkpoints\config.yaml",
    "$dest\IndexTTS2\checkpoints\gpt.pth",
    "$dest\IndexTTS2\checkpoints\s2mel.pth",
    "$dest\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0",
    "$dest\VoxCPM2\model.safetensors",
    "$dest\VoxCPM2\audiovae.pth"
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
    Write-Output "All files moved successfully to G:\AI声音模型"
} else {
    Write-Output ""
    Write-Output "Some files are missing, please check."
}
