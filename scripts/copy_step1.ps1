# 复制 IndexTTS2 checkpoints (排除 .cache 目录)
$ErrorActionPreference = "Stop"
$src = "F:\index-tts-V21\checkpoints"
$dst = "G:\AI声音模型\IndexTTS2\checkpoints"

Write-Output "开始复制 IndexTTS2 checkpoints..."
robocopy $src $dst /E /XD .cache /NFL /NDL /NJH /NP
Write-Output "IndexTTS2 checkpoints 复制完成"
