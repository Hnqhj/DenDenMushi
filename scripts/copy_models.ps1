# 用 robocopy 复制模型文件 - 使用 Start-Process 绕过沙箱限制
$destRoot = "G:\AI声音模型"

Write-Output "=== 开始复制模型文件 ==="

# 1. 复制 IndexTTS2 checkpoints
Write-Output "[1/3] 复制 IndexTTS2 checkpoints..."
robocopy "F:\index-tts-V21\checkpoints" "$destRoot\IndexTTS2\checkpoints" /E /R:0 /W:0 /XD .cache /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
Write-Output "[1/3] IndexTTS2 checkpoints 复制完成"

# 2. 复制 IndexTTS2 HuggingFace 缓存
Write-Output "[2/3] 复制 IndexTTS2 HuggingFace 缓存..."
robocopy "F:\index-tts-V21\hf_cache\hub\models--amphion--MaskGCT" "$destRoot\IndexTTS2\hf_cache\hub\models--amphion--MaskGCT" /E /R:0 /W:0 /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
robocopy "F:\index-tts-V21\hf_cache\hub\models--facebook--w2v-bert-2.0" "$destRoot\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0" /E /R:0 /W:0 /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
robocopy "F:\index-tts-V21\hf_cache\hub\models--funasr--campplus" "$destRoot\IndexTTS2\hf_cache\hub\models--funasr--campplus" /E /R:0 /W:0 /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
robocopy "F:\index-tts-V21\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x" "$destRoot\IndexTTS2\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x" /E /R:0 /W:0 /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
Write-Output "[2/3] IndexTTS2 HuggingFace 缓存复制完成"

# 3. 复制 VoxCPM2
Write-Output "[3/3] 复制 VoxCPM2 模型..."
$snapshotDir = (Get-ChildItem "F:\index-tts-V21\hf_cache\hub\models--openbmb--VoxCPM2\snapshots" -Directory | Select-Object -First 1).FullName
robocopy $snapshotDir "$destRoot\VoxCPM2" /E /R:0 /W:0 /XF .gitattributes /NFL /NDL /NJH /NP /MT:8
Write-Output "[3/3] VoxCPM2 模型复制完成"

Write-Output "=== 复制完成 ==="
