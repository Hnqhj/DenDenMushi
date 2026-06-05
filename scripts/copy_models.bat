@echo off
chcp 65001 >nul 2>&1
setlocal enabledelayedexpansion

echo ============================================
echo   Phone Bug Voice Clone - Model Copy Script
echo   Copy models from F: to G:\AI声音模型
echo   Total size ~13.4 GB, ensure enough space
echo ============================================
echo.

set "DEST=G:\AI声音模型"

echo [1/3] Copying IndexTTS2 checkpoints (~5.9 GB)...
robocopy "F:\index-tts-V21\checkpoints" "%DEST%\IndexTTS2\checkpoints" /E /R:1 /W:5 /XD .cache /XF .gitattributes /MT:8 /NFL /NDL /NP
echo [1/3] IndexTTS2 checkpoints done
echo.

echo [2/3] Copying IndexTTS2 HF cache dependencies (~2.8 GB)...
robocopy "F:\index-tts-V21\hf_cache\hub\models--amphion--MaskGCT" "%DEST%\IndexTTS2\hf_cache\hub\models--amphion--MaskGCT" /E /R:1 /W:5 /XF .gitattributes /MT:8 /NFL /NDL /NP
robocopy "F:\index-tts-V21\hf_cache\hub\models--facebook--w2v-bert-2.0" "%DEST%\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0" /E /R:1 /W:5 /XF .gitattributes /MT:8 /NFL /NDL /NP
robocopy "F:\index-tts-V21\hf_cache\hub\models--funasr--campplus" "%DEST%\IndexTTS2\hf_cache\hub\models--funasr--campplus" /E /R:1 /W:5 /XF .gitattributes /MT:8 /NFL /NDL /NP
robocopy "F:\index-tts-V21\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x" "%DEST%\IndexTTS2\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x" /E /R:1 /W:5 /XF .gitattributes /MT:8 /NFL /NDL /NP
echo [2/3] IndexTTS2 HF cache done
echo.

echo [3/3] Copying VoxCPM2 model (~4.7 GB)...
for /d %%i in ("F:\index-tts-V21\hf_cache\hub\models--openbmb--VoxCPM2\snapshots\*") do (
    robocopy "%%i" "%DEST%\VoxCPM2" /E /R:1 /W:5 /XF .gitattributes /MT:8 /NFL /NDL /NP
)
echo [3/3] VoxCPM2 model done
echo.

echo ============================================
echo   Verification
echo ============================================
set OK=0
set FAIL=0

if exist "%DEST%\IndexTTS2\checkpoints\config.yaml" (echo   [OK] IndexTTS2 config.yaml & set /a OK+=1) else (echo   [MISSING] IndexTTS2 config.yaml & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\gpt.pth" (echo   [OK] IndexTTS2 gpt.pth & set /a OK+=1) else (echo   [MISSING] IndexTTS2 gpt.pth & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\s2mel.pth" (echo   [OK] IndexTTS2 s2mel.pth & set /a OK+=1) else (echo   [MISSING] IndexTTS2 s2mel.pth & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\feat1.pt" (echo   [OK] IndexTTS2 feat1.pt & set /a OK+=1) else (echo   [MISSING] IndexTTS2 feat1.pt & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\feat2.pt" (echo   [OK] IndexTTS2 feat2.pt & set /a OK+=1) else (echo   [MISSING] IndexTTS2 feat2.pt & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\bpe.model" (echo   [OK] IndexTTS2 bpe.model & set /a OK+=1) else (echo   [MISSING] IndexTTS2 bpe.model & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\wav2vec2bert_stats.pt" (echo   [OK] IndexTTS2 wav2vec2bert_stats.pt & set /a OK+=1) else (echo   [MISSING] IndexTTS2 wav2vec2bert_stats.pt & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\checkpoints\qwen0.6bemo4-merge\model.safetensors" (echo   [OK] IndexTTS2 qwen0.6bemo4-merge & set /a OK+=1) else (echo   [MISSING] IndexTTS2 qwen0.6bemo4-merge & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\hf_cache\hub\models--amphion--MaskGCT" (echo   [OK] HF MaskGCT & set /a OK+=1) else (echo   [MISSING] HF MaskGCT & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0" (echo   [OK] HF w2v-bert-2.0 & set /a OK+=1) else (echo   [MISSING] HF w2v-bert-2.0 & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\hf_cache\hub\models--funasr--campplus" (echo   [OK] HF campplus & set /a OK+=1) else (echo   [MISSING] HF campplus & set /a FAIL+=1)
if exist "%DEST%\IndexTTS2\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x" (echo   [OK] HF bigvgan & set /a OK+=1) else (echo   [MISSING] HF bigvgan & set /a FAIL+=1)
if exist "%DEST%\VoxCPM2\model.safetensors" (echo   [OK] VoxCPM2 model.safetensors & set /a OK+=1) else (echo   [MISSING] VoxCPM2 model.safetensors & set /a FAIL+=1)
if exist "%DEST%\VoxCPM2\audiovae.pth" (echo   [OK] VoxCPM2 audiovae.pth & set /a OK+=1) else (echo   [MISSING] VoxCPM2 audiovae.pth & set /a FAIL+=1)
if exist "%DEST%\VoxCPM2\config.json" (echo   [OK] VoxCPM2 config.json & set /a OK+=1) else (echo   [MISSING] VoxCPM2 config.json & set /a FAIL+=1)
if exist "%DEST%\VoxCPM2\tokenizer.json" (echo   [OK] VoxCPM2 tokenizer.json & set /a OK+=1) else (echo   [MISSING] VoxCPM2 tokenizer.json & set /a FAIL+=1)

echo.
echo Verification: %OK% passed, %FAIL% missing
if %FAIL%==0 (echo All model files verified!) else (echo Some files missing, please check)
echo.
pause
