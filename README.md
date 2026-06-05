# 电话虫声纹处理台 / Den Den Mushi Voice Clone

DaVinci Resolve Workflow Integration 插件 — 声音克隆、情绪控制与字幕批量配音，一键插入时间线。

[English](./README_EN.md)

## 功能亮点

- **三种 TTS 引擎**：IndexTTS2（本地克隆+情绪）、VoxCPM2（本地多模式）、小米 MiMo（云端 API）
- **参考音频**：从 Resolve 时间线提取 / 本地文件 / 麦克风录制
- **字幕批量配音**：扫描字幕轨道，逐条生成并自动插入对应位置
- **深色模式**：点击左上角图标切换，自动记忆
- **安全后端**：自动启动 FastAPI 服务，随机 Token 防止未授权调用

## 快速安装

### 1. 下载

从 `dist/` 目录下载对应平台压缩包：

| 文件 | 平台 | 安装脚本 |
|------|------|----------|
| `dianhuachong-v1.0.0-win.zip` | Windows | `setup.bat` |
| `dianhuachong-v1.0.0-mac.zip` | macOS | `setup.sh` |

### 2. 解压并配置环境

**Windows：** 双击 `setup.bat`

**macOS：**
```bash
chmod +x setup.sh
./setup.sh
```

脚本会自动安装 npm/pip 依赖，并复制 `WorkflowIntegration.node`。

> 如果自动复制失败，手动从 Resolve SDK 示例目录复制 `WorkflowIntegration.node` 到 `com.local.indextts2.voiceclone/electron/`。

### 3. 安装插件到 Resolve

**关闭 DaVinci Resolve**，将 `com.local.indextts2.voiceclone` 文件夹复制到：

**Windows：**
```
C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\
```

**macOS：**
```
/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/
```

### 4. 启动

1. 打开 DaVinci Resolve Studio
2. 菜单：`Workspace > Workflow Integrations > 电话虫声纹处理台`
3. 首次使用需配置模型路径（见下方）

## 模型下载与配置

本地模型需自行下载，总计约 **13.4 GB**。

| 模型 | 大小 | 说明 |
|------|------|------|
| IndexTTS2 checkpoints | ~5.9 GB | 主模型权重 |
| IndexTTS2 HF 缓存 | ~2.8 GB | 依赖子模型（w2v-bert、bigvgan、MaskGCT 等） |
| VoxCPM2 | ~4.7 GB | 主模型权重 |
| 小米 MiMo | 0 | 纯 API，无需本地文件 |

### 方式一：百度网盘（推荐）

下载 `AI声音模型` 压缩包，解压到如 `G:\AI声音模型`，确保结构：

```
G:\AI声音模型\
├── IndexTTS2\
│   ├── checkpoints\        ← 包含 config.yaml、gpt.pth、s2mel.pth 等
│   ├── hf_cache\hub\       ← HuggingFace 缓存
│   └── indextts\           ← 源码（infer_v2.py）
└── VoxCPM2\                ← model.safetensors、audiovae.pth 等
```

### 方式二：HuggingFace

```powershell
pip install huggingface_hub
# 可选镜像：$env:HF_ENDPOINT="https://hf-mirror.com"

# IndexTTS2
huggingface-cli download IndexTeam/IndexTTS2 --local-dir G:\AI声音模型\IndexTTS2\checkpoints
huggingface-cli download amphion/MaskGCT --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--amphion--MaskGCT
huggingface-cli download facebook/w2v-bert-2.0 --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0
huggingface-cli download funasr/campplus --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--funasr--campplus
huggingface-cli download nvidia/bigvgan_v2_22khz_80band_256x --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x

# VoxCPM2
huggingface-cli download openbmb/VoxCPM2 --local-dir G:\AI声音模型\VoxCPM2
```

### 界面配置

| 模型 | 配置项 | 路径示例 |
|------|--------|----------|
| IndexTTS2 | 模型目录 | `G:\AI声音模型\IndexTTS2\checkpoints` |
| IndexTTS2 | 代码目录 | `G:\AI声音模型\IndexTTS2` |
| VoxCPM2 | 模型位置 | `G:\AI声音模型\VoxCPM2` 或 `openbmb/VoxCPM2` |
| 小米 MiMo | API Key | 界面输入或 `$env:MIMO_API_KEY` |

## 开发

```powershell
pip install -r backend/requirements.txt
npm install
npm run dev
```

自定义 Python 环境：`$env:TTS_PYTHON="D:\path\to\python.exe"`

外部后端：

```powershell
$env:TTS_API_TOKEN="your-local-token"
npm run backend
# 另一终端
$env:TTS_BACKEND_URL="http://127.0.0.1:8765"
$env:TTS_API_TOKEN="your-local-token"
npm run dev
```

## API 示例

```http
POST /api/clone
```

```json
{
  "provider": "indextts2",
  "model_dir": "G:/AI声音模型/IndexTTS2/checkpoints",
  "indextts_code_dir": "G:/AI声音模型/IndexTTS2",
  "reference_audio_path": "D:/audio/ref.wav",
  "text": "这里是要配音的文本。",
  "output_dir": "C:/Users/Administrator/AppData/Local/ResolveTTSStudio/outputs"
}
```

## 许可证

MIT
