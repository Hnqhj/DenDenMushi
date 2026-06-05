# 复制 IndexTTS2 HuggingFace 缓存依赖
$ErrorActionPreference = "Stop"
$src = "F:\index-tts-V21\hf_cache\hub"
$dst = "G:\AI声音模型\IndexTTS2\hf_cache\hub"

$models = @("models--amphion--MaskGCT", "models--facebook--w2v-bert-2.0", "models--funasr--campplus", "models--nvidia--bigvgan_v2_22khz_80band_256x")

foreach ($model in $models) {
    $modelSrc = Join-Path $src $model
    $modelDst = Join-Path $dst $model
    if (Test-Path $modelSrc) {
        Write-Output "复制 $model..."
        robocopy $modelSrc $modelDst /E /NFL /NDL /NJH /NP
    } else {
        Write-Output "警告: 未找到 $model"
    }
}
Write-Output "IndexTTS2 HuggingFace 缓存复制完成"
