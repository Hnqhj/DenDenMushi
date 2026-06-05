# Den Den Mushi Voice Clone

A DaVinci Resolve Workflow Integration plugin — voice cloning, emotion control, and batch subtitle dubbing, with one-click timeline insertion.

[中文](./README.md)

## Features

- **Three TTS Engines**: IndexTTS2 (local clone + emotion), VoxCPM2 (local multi-mode), Xiaomi MiMo (cloud API)
- **Reference Audio**: Extract from Resolve timeline / local file / microphone recording
- **Batch Subtitle Dubbing**: Scan subtitle tracks, generate audio per line, and auto-insert at corresponding positions
- **Dark Mode**: Click the top-left icon to toggle, preference is persisted
- **Secure Backend**: Auto-starts FastAPI service with random token to prevent unauthorized access

## Quick Install

### 1. Download

Download the package for your platform from the `dist/` directory:

| File | Platform | Setup Script |
|------|----------|--------------|
| `dianhuachong-v1.0.0-win.zip` | Windows | `setup.bat` |
| `dianhuachong-v1.0.0-mac.zip` | macOS | `setup.sh` |

### 2. Extract & Configure

**Windows:** Double-click `setup.bat`

**macOS:**
```bash
chmod +x setup.sh
./setup.sh
```

The script installs npm/pip dependencies and copies `WorkflowIntegration.node`.

> If auto-copy fails, manually copy `WorkflowIntegration.node` from the Resolve SDK examples directory to `com.local.indextts2.voiceclone/electron/`.

### 3. Install Plugin to Resolve

**Close DaVinci Resolve**, then copy the `com.local.indextts2.voiceclone` folder to:

**Windows:**
```
C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\
```

**macOS:**
```
/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/
```

### 4. Launch

1. Open DaVinci Resolve Studio
2. Menu: `Workspace > Workflow Integrations > Den Den Mushi Voice Clone`
3. Configure model paths on first use (see below)

## Model Download & Configuration

Local models must be downloaded separately. Total size: **~13.4 GB**.

| Model | Size | Description |
|-------|------|-------------|
| IndexTTS2 checkpoints | ~5.9 GB | Main model weights |
| IndexTTS2 HF cache | ~2.8 GB | Dependency sub-models (w2v-bert, bigvgan, MaskGCT, etc.) |
| VoxCPM2 | ~4.7 GB | Main model weights |
| Xiaomi MiMo | 0 | Cloud API only, no local files needed |

### Option 1: Baidu Netdisk (Recommended for China)

Download the `AI声音模型` archive and extract to a path like `G:\AI声音模型`. Ensure structure:

```
G:\AI声音模型\
├── IndexTTS2\
│   ├── checkpoints\        ← Contains config.yaml, gpt.pth, s2mel.pth, etc.
│   ├── hf_cache\hub\       ← HuggingFace cache
│   └── indextts\           ← Source code (infer_v2.py)
└── VoxCPM2\                ← model.safetensors, audiovae.pth, etc.
```

### Option 2: HuggingFace

```bash
pip install huggingface_hub
# Optional mirror: export HF_ENDPOINT="https://hf-mirror.com"

# IndexTTS2
huggingface-cli download IndexTeam/IndexTTS2 --local-dir /path/to/AI声音模型/IndexTTS2/checkpoints
huggingface-cli download amphion/MaskGCT --local-dir /path/to/AI声音模型/IndexTTS2/hf_cache/hub/models--amphion--MaskGCT
huggingface-cli download facebook/w2v-bert-2.0 --local-dir /path/to/AI声音模型/IndexTTS2/hf_cache/hub/models--facebook--w2v-bert-2.0
huggingface-cli download funasr/campplus --local-dir /path/to/AI声音模型/IndexTTS2/hf_cache/hub/models--funasr--campplus
huggingface-cli download nvidia/bigvgan_v2_22khz_80band_256x --local-dir /path/to/AI声音模型/IndexTTS2/hf_cache/hub/models--nvidia--bigvgan_v2_22khz_80band_256x

# VoxCPM2
huggingface-cli download openbmb/VoxCPM2 --local-dir /path/to/AI声音模型/VoxCPM2
```

### UI Configuration

| Model | Field | Example Path |
|-------|-------|-------------|
| IndexTTS2 | Model directory | `G:\AI声音模型\IndexTTS2\checkpoints` |
| IndexTTS2 | Code directory | `G:\AI声音模型\IndexTTS2` |
| VoxCPM2 | Model location | `G:\AI声音模型\VoxCPM2` or `openbmb/VoxCPM2` |
| Xiaomi MiMo | API Key | Enter in UI or set `$env:MIMO_API_KEY` |

## Development

```bash
pip install -r backend/requirements.txt
npm install
npm run dev
```

Custom Python environment: `$env:TTS_PYTHON="D:\path\to\python.exe"`

External backend:

```bash
$env:TTS_API_TOKEN="your-local-token"
npm run backend
# In another terminal
$env:TTS_BACKEND_URL="http://127.0.0.1:8765"
$env:TTS_API_TOKEN="your-local-token"
npm run dev
```

## API Example

```http
POST /api/clone
```

```json
{
  "provider": "indextts2",
  "model_dir": "G:/AI声音模型/IndexTTS2/checkpoints",
  "indextts_code_dir": "G:/AI声音模型/IndexTTS2",
  "reference_audio_path": "D:/audio/ref.wav",
  "text": "Text to be dubbed.",
  "output_dir": "C:/Users/Administrator/AppData/Local/ResolveTTSStudio/outputs"
}
```

## License

MIT
