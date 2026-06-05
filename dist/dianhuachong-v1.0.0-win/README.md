# 电话虫声纹处理台

DaVinci Resolve Workflow Integration 插件，用 Electron 打开固定 `1400 x 1000` 面板，连接本地 FastAPI 后端做声音克隆和文本转语音，并通过 Resolve API 从时间线提取参考音频、把生成音频导入媒体池或插入播放头处的空白音轨。

## 快速安装

### 第一步：下载并解压

从 Release 页面下载 `dianhuachong-v1.0.0.zip`，解压到任意目录。

解压后目录结构：

```text
dianhuachong-v1.0.0/
├── setup.bat          ← 一键环境配置脚本
├── README.md          ← 使用说明
└── com.local.indextts2.voiceclone/  ← 插件文件（直接复制到 Resolve 目录即可）
    ├── app-config.json
    ├── main.js
    ├── manifest.xml
    ├── package.json
    ├── package-lock.json
    ├── backend/
    ├── electron/
    └── ui/
```

### 第二步：一键配置环境

双击运行 `setup.bat`，脚本会自动：
1. 安装 Node.js 依赖（`npm install`）
2. 安装 Python 依赖（`pip install -r backend/requirements.txt`）
3. 复制 `WorkflowIntegration.node` 到 `electron/` 目录

> 如果 `WorkflowIntegration.node` 自动复制失败，请手动从以下路径复制：
> `C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Developer\Workflow Integrations\Examples\SamplePlugin\WorkflowIntegration.node`
> 到 `com.local.indextts2.voiceclone\electron\` 目录下。

### 第三步：复制插件到 Resolve

**关闭 DaVinci Resolve**，然后将 `com.local.indextts2.voiceclone` 文件夹复制到：

```text
C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\
```

复制后无需重命名，文件夹名与插件 ID 一致，Resolve 会自动识别。

最终目录结构应为：

```text
C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.local.indextts2.voiceclone\
├── app-config.json
├── main.js
├── manifest.xml
├── package.json
├── package-lock.json
├── node_modules\          ← npm install 生成
├── backend\
│   ├── app.py
│   ├── requirements.txt
│   └── ...
├── electron\
│   ├── main.js
│   ├── preload.js
│   └── WorkflowIntegration.node  ← 从 Resolve SDK 复制
└── ui\
    ├── index.html
    ├── renderer.js
    └── style.css
```

### 第四步：启动插件

1. 打开 DaVinci Resolve Studio
2. 菜单：`Workspace > Workflow Integrations > 电话虫声纹处理台`
3. 首次使用需要配置模型路径（见下方）

---

## 模型下载与配置

本项目使用两个本地模型和一个 API 模型，本地模型不会自动下载，需要用户自行准备。

### 模型清单与大小

| 模型 | 大小 | 说明 |
|------|------|------|
| IndexTTS2 checkpoints | ~5.9 GB | 主模型权重（gpt.pth 3.5G + s2mel.pth 1.2G + qwen0.6bemo4-merge 1.2G 等） |
| IndexTTS2 HF 缓存 | ~2.8 GB | 依赖子模型（w2v-bert-2.0 2.2G + bigvgan 428M + MaskGCT 169M + campplus 27M） |
| VoxCPM2 | ~4.7 GB | 主模型权重（model.safetensors 4.4G + audiovae.pth 360M + tokenizer 等） |
| 小米 MiMo | 0 | 纯 API 模型，无需本地文件 |

**总计约 13.4 GB 本地模型文件。**

### 方式一：从百度网盘下载（推荐）

1. 从百度网盘下载 `AI声音模型` 压缩包
2. 解压到任意盘符根目录，如 `G:\AI声音模型`
3. 确保目录结构如下：

```text
G:\AI声音模型\
├── IndexTTS2\
│   ├── checkpoints\          ← 模型目录，在界面中选择此路径
│   │   ├── config.yaml
│   │   ├── gpt.pth
│   │   ├── s2mel.pth
│   │   ├── feat1.pt
│   │   ├── feat2.pt
│   │   ├── bpe.model
│   │   ├── wav2vec2bert_stats.pt
│   │   └── qwen0.6bemo4-merge\
│   │       └── model.safetensors
│   ├── hf_cache\hub\         ← HuggingFace 缓存依赖
│   │   ├── models--amphion--MaskGCT\
│   │   ├── models--facebook--w2v-bert-2.0\
│   │   ├── models--funasr--campplus\
│   │   └── models--nvidia--bigvgan_v2_22khz_80band_256x\
│   ├── indextts\             ← 源码目录
│   │   ├── infer_v2.py
│   │   └── infer.py
│   ├── tools\
│   ├── webui.py
│   └── pyproject.toml
└── VoxCPM2\                  ← VoxCPM2 模型目录
    ├── model.safetensors
    ├── audiovae.pth
    ├── config.json
    ├── tokenizer.json
    ├── tokenizer_config.json
    ├── special_tokens_map.json
    └── tokenization_voxcpm2.py
```

### 方式二：从 HuggingFace 下载

#### IndexTTS2

```powershell
pip install huggingface_hub
# 如果网络慢，设置镜像：$env:HF_ENDPOINT="https://hf-mirror.com"

# 下载 IndexTTS2 主模型
huggingface-cli download IndexTeam/IndexTTS2 --local-dir G:\AI声音模型\IndexTTS2\checkpoints
# 下载依赖子模型
huggingface-cli download amphion/MaskGCT --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--amphion--MaskGCT
huggingface-cli download facebook/w2v-bert-2.0 --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--facebook--w2v-bert-2.0
huggingface-cli download funasr/campplus --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--funasr--campplus
huggingface-cli download nvidia/bigvgan_v2_22khz_80band_256x --local-dir G:\AI声音模型\IndexTTS2\hf_cache\hub\models--nvidia--bigvgan_v2_22khz_80band_256x
```

#### VoxCPM2

```powershell
huggingface-cli download openbmb/VoxCPM2 --local-dir G:\AI声音模型\VoxCPM2
```

### 界面配置路径

下载或复制完成后，在插件界面中配置：

**IndexTTS2：**
- 模型目录：`G:\AI声音模型\IndexTTS2\checkpoints`（选择包含 `config.yaml` 的目录）
- 代码目录：`G:\AI声音模型\IndexTTS2`（选择包含 `indextts\infer_v2.py` 的目录）

**VoxCPM2：**
- 模型位置：`G:\AI声音模型\VoxCPM2`
- 也可以填写 HuggingFace 模型名 `openbmb/VoxCPM2`（首次使用会自动下载）
- 若使用专用 Python 环境，选择对应的 `python.exe`，该环境需能导入 `voxcpm` 和 `soundfile`

**小米 MiMo：**
- 纯 API 模型，无需下载本地文件
- 在界面输入 API Key，或通过环境变量 `$env:MIMO_API_KEY="你的 API Key"` 提供

---

## 功能说明

- 三个模型入口：
  - `IndexTTS2`：本地模型，支持参考音频克隆和情绪控制。
  - `VoxCPM2`：本地模型，支持普通 TTS、参考音频克隆、风格提示和高相似度克隆。
  - `小米 MiMo`：API 模型，支持 TTS、VoiceClone 和 VoiceDesign，需要 API Key。
- 参考音频来源：
  - 手动选择本地音频文件。
  - 从 Resolve 当前时间线提取选中音频片段。
  - 如果 Resolve 没有暴露选中项，可指定 A1-A8，在播放头所在片段提取。
  - 麦克风录入后自动转为 `24 kHz mono WAV` 作为参考音频。
- 输出和缓存目录默认写入：
  - `%LOCALAPPDATA%\ResolveTTSStudio\outputs`
  - `%LOCALAPPDATA%\ResolveTTSStudio\recordings`
  - `%LOCALAPPDATA%\ResolveTTSStudio\references`
- Resolve 插入策略：
  - 优先插入 `TTS Clone` 音轨。
  - 如果播放头范围已有音频重叠，会新建 `TTS Clone 2`、`TTS Clone 3` 等空白层。
  - 只有在 Resolve 无法新建轨道时才回退查找其他无重叠音轨，避免覆盖已有音频。

## 开发环境运行

```powershell
pip install -r backend/requirements.txt
npm install
npm run dev
```

如果 IndexTTS2 安装在专用 Python 环境里：

```powershell
$env:TTS_PYTHON="D:\path\to\python.exe"
npm run dev
```

检查代码：

```powershell
npm run check
```

## 后端

Electron 默认自动启动后端，并从 `8765` 开始寻找可用端口。为了避免本机其他网页误调用，自动启动的后端会使用随机本地 token，前端通过 preload 安全获取并随请求发送。

也可以连接外部后端。外部后端现在必须设置 token，并让 Electron 使用同一个 token：

```powershell
$env:TTS_API_TOKEN="换成一段足够长的本地 token"
npm run backend
```

另一个终端启动 Electron：

```powershell
$env:TTS_BACKEND_URL="http://127.0.0.1:8765"
$env:TTS_API_TOKEN="同一段本地 token"
npm run dev
```

仅本机临时调试裸后端时，可以显式设置 `$env:TTS_ALLOW_NO_TOKEN="1"` 放开 token 校验；不要在日常使用或可被其他程序访问的环境中这样运行。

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
  "output_dir": "C:/Users/Administrator/AppData/Local/ResolveTTSStudio/outputs",
  "use_fp16": false,
  "use_cuda_kernel": false,
  "use_deepspeed": false
}
```
