const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const APP_ROOT = path.join(__dirname, '..');
const APP_CONFIG_PATH = path.join(APP_ROOT, 'app-config.json');
const APP_CONFIG = JSON.parse(fs.readFileSync(APP_CONFIG_PATH, 'utf8'));
const APP_DEFAULTS = APP_CONFIG.defaults || {};
const APP_INFO = {
  id: APP_CONFIG.pluginId,
  name: APP_CONFIG.name || '电话虫声纹处理台',
  version: APP_CONFIG.version || '0.0.0',
  author: APP_CONFIG.author || '',
  description: APP_CONFIG.description || ''
};
const PLUGIN_ID = APP_INFO.id;
const EXTERNAL_BACKEND_URL = process.env.TTS_BACKEND_URL || '';
const DEFAULT_INDEX_TTS_ROOT = process.env.INDEX_TTS_ROOT || APP_DEFAULTS.indexTtsRoot || 'F:\\index-tts-V21';
const DEFAULT_VOXCPM2_MODEL = process.env.VOXCPM2_MODEL_DIR || APP_DEFAULTS.voxcpm2Model || 'openbmb/VoxCPM2';
const DEFAULT_VOXCPM2_PYTHON = process.env.VOXCPM2_PYTHON || APP_DEFAULTS.voxcpm2Python || '';
const DEFAULT_VOXCPM2_CODE_DIR = process.env.VOXCPM2_CODE_DIR || APP_DEFAULTS.voxcpm2CodeDir || '';
const DEFAULT_MIMO_BASE_URL = process.env.MIMO_BASE_URL || APP_DEFAULTS.mimoBaseUrl || 'https://api.xiaomimimo.com/v1';
const DEFAULT_MIMO_MODEL = process.env.MIMO_MODEL || APP_DEFAULTS.mimoModel || 'mimo-v2.5-tts-voiceclone';
const DEFAULT_MIMO_VOICE = process.env.MIMO_VOICE || APP_DEFAULTS.mimoVoice || '';
const DEFAULT_HF_ENDPOINT = process.env.HF_ENDPOINT || APP_DEFAULTS.hfEndpoint || '';
const BACKEND_HOST = process.env.TTS_BACKEND_HOST || APP_DEFAULTS.backendHost || '127.0.0.1';
const DEFAULT_BACKEND_PORT = Number(process.env.TTS_BACKEND_PORT) || Number(APP_DEFAULTS.backendPort) || 8765;
const BACKEND_READY_TIMEOUT_MS = 30000;
const SILENCE_MAX_VOLUME_DB = -60;
const GOOD_REFERENCE_MAX_VOLUME_DB = -35;
const MAX_REFERENCE_EXTRACTION_ATTEMPTS = 48;
const TTS_TRACK_NAME = 'TTS Clone';
const MIMO_DUBBING_TRACK_NAME = 'MiMo Dubbing';
const APP_ICON_PATH = fs.existsSync(path.join(APP_ROOT, 'ui', 'assets', 'dianhuachong.png'))
  ? path.join(APP_ROOT, 'ui', 'assets', 'dianhuachong.png')
  : path.join(APP_ROOT, 'ui', 'assets', 'dianhuachong.ico');
const USER_DATA_DIR = process.env.TTS_DATA_DIR
  || path.join(process.env.LOCALAPPDATA || APP_ROOT, APP_CONFIG.dataDirName || 'ResolveTTSStudio');
const OUTPUTS_DIR = path.join(USER_DATA_DIR, 'outputs');
const RECORDINGS_DIR = path.join(USER_DATA_DIR, 'recordings');
const REFERENCES_DIR = path.join(USER_DATA_DIR, 'references');
const SETTINGS_PATH = path.join(USER_DATA_DIR, 'settings.json');

let mainWindow;
let backendProcess;
let backendUrl = EXTERNAL_BACKEND_URL || `http://${BACKEND_HOST}:${DEFAULT_BACKEND_PORT}`;
let backendPort = DEFAULT_BACKEND_PORT;
const backendToken = process.env.TTS_API_TOKEN || (EXTERNAL_BACKEND_URL ? '' : crypto.randomBytes(24).toString('hex'));
let workflowIntegrationLoaded = false;
let workflowIntegration = null;
let workflowIntegrationError = '';
let resolveObj = null;
let projectManagerObj = null;

function sendBackendLog(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('backend-log', message);
  }
}

function ensureUserDataDirs() {
  for (const dirPath of [USER_DATA_DIR, OUTPUTS_DIR, RECORDINGS_DIR, REFERENCES_DIR]) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readUserSettings() {
  try {
    if (!fs.existsSync(SETTINGS_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
    return sanitizeUserSettings(parsed);
  } catch (error) {
    sendBackendLog(`Failed to read user settings: ${error.message}`);
    return {};
  }
}

function sanitizeUserSettings(settings = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return {};
  }

  const safeSettings = { ...settings };
  delete safeSettings.mimoApiKey;
  delete safeSettings.mimo_api_key;
  return safeSettings;
}

function writeUserSettings(settings = {}) {
  ensureUserDataDirs();
  const safeSettings = sanitizeUserSettings(settings);
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(safeSettings, null, 2), 'utf8');
  return { ok: true, settingsPath: SETTINGS_PATH };
}

function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, BACKEND_HOST);
  });
}

async function findAvailableBackendPort(startPort) {
  for (let offset = 0; offset < 100; offset += 1) {
    const candidate = startPort + offset;
    if (await checkPortAvailable(candidate)) {
      return candidate;
    }
  }

  throw new Error(`No available backend port found from ${startPort} to ${startPort + 99}.`);
}

function backendAuthHeaders() {
  if (!backendToken) return {};
  return {
    Authorization: `Bearer ${backendToken}`,
    'X-TTS-Token': backendToken
  };
}

function requestBackendHealth() {
  return new Promise((resolve, reject) => {
    const request = http.request(
      `${backendUrl}/api/health`,
      {
        method: 'GET',
        headers: backendAuthHeaders(),
        timeout: 1500
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => {
          if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) {
            resolve(body);
          } else {
            reject(new Error(`HTTP ${response.statusCode}: ${body.slice(0, 300)}`));
          }
        });
      }
    );

    request.on('timeout', () => {
      request.destroy(new Error('Backend health check timed out.'));
    });
    request.on('error', reject);
    request.end();
  });
}

async function waitForBackendReady(timeoutMs = BACKEND_READY_TIMEOUT_MS) {
  const startedAt = Date.now();
  let lastError = null;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      await requestBackendHealth();
      return true;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  throw new Error(`Backend did not become ready within ${Math.round(timeoutMs / 1000)}s: ${lastError?.message || 'unknown error'}`);
}

async function prepareBackend() {
  ensureUserDataDirs();

  if (EXTERNAL_BACKEND_URL) {
    backendUrl = EXTERNAL_BACKEND_URL;
    sendBackendLog(`Using external backend: ${backendUrl}`);
    return;
  }

  backendPort = await findAvailableBackendPort(DEFAULT_BACKEND_PORT);
  backendUrl = `http://${BACKEND_HOST}:${backendPort}`;
}

async function startBackend() {
  if (EXTERNAL_BACKEND_URL) {
    try {
      await waitForBackendReady(5000);
      sendBackendLog(`External backend is ready: ${backendUrl}`);
    } catch (error) {
      sendBackendLog(`External backend is not ready: ${error.message}`);
    }
    return;
  }

  const backendPath = path.join(__dirname, '..', 'backend', 'app.py');
  const portableIndexTtsPython = path.join(DEFAULT_INDEX_TTS_ROOT, 'python', 'python.exe');
  const python = process.env.TTS_PYTHON || (fs.existsSync(portableIndexTtsPython) ? portableIndexTtsPython : 'python');

  sendBackendLog(`Starting backend on ${backendUrl}`);
  backendProcess = spawn(python, [backendPath], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      ...backendModelCacheEnv(),
      PYTHONNOUSERSITE: process.env.PYTHONNOUSERSITE || '1',
      PYTHONUNBUFFERED: '1',
      TTS_API_TOKEN: backendToken,
      TTS_BACKEND_HOST: BACKEND_HOST,
      TTS_BACKEND_PORT: String(backendPort),
      TTS_DATA_DIR: USER_DATA_DIR,
      TTS_OUTPUT_DIR: OUTPUTS_DIR
    },
    windowsHide: true
  });

  backendProcess.stdout.on('data', (data) => {
    sendBackendLog(data.toString().trim());
  });

  backendProcess.stderr.on('data', (data) => {
    sendBackendLog(data.toString().trim());
  });

  backendProcess.on('error', (error) => {
    sendBackendLog(`Backend process failed to start: ${error.message}`);
  });

  backendProcess.on('exit', (code) => {
    sendBackendLog(`Backend exited with code ${code}`);
    backendProcess = null;
  });

  try {
    await waitForBackendReady();
    sendBackendLog(`Backend ready: ${backendUrl}`);
  } catch (error) {
    sendBackendLog(`Backend startup failed: ${error.message}`);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 1050,
    minWidth: 1180,
    minHeight: 900,
    resizable: true,
    maximizable: true,
    frame: false,
    transparent: false,
    thickFrame: false,
    hasShadow: false,
    backgroundColor: '#2b1b14',
    icon: APP_ICON_PATH,
    title: APP_INFO.name,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'microphone');
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const currentUrl = mainWindow.webContents.getURL();
    if (targetUrl !== currentUrl) {
      event.preventDefault();
    }
  });

  mainWindow.setMenu(null);
  mainWindow.setBackgroundColor('#2b1b14');
  mainWindow.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
}

async function pickDirectory(title) {
  const result = await dialog.showOpenDialog(mainWindow, {
    title,
    properties: ['openDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
}

async function pickAudioFile() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择参考音频',
    properties: ['openFile'],
    filters: [
      { name: 'Audio', extensions: ['wav', 'mp3', 'm4a', 'flac', 'aac', 'ogg'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  return result.canceled ? null : result.filePaths[0];
}

async function pickPythonFile() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Python interpreter',
    properties: ['openFile'],
    filters: [
      { name: 'Python', extensions: ['exe'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  return result.canceled ? null : result.filePaths[0];
}

function getDefaultConfig() {
  const modelDir = path.join(DEFAULT_INDEX_TTS_ROOT, 'checkpoints');
  const codeDir = DEFAULT_INDEX_TTS_ROOT;
  const referenceAudio = path.join(DEFAULT_INDEX_TTS_ROOT, 'examples', 'voice_01.wav');

  return {
    modelDir: fs.existsSync(path.join(modelDir, 'config.yaml')) ? modelDir : '',
    indexCodeDir: fs.existsSync(path.join(codeDir, 'indextts', 'infer_v2.py')) ? codeDir : '',
    referenceAudio: fs.existsSync(referenceAudio) ? referenceAudio : '',
    voxcpmModelDir: DEFAULT_VOXCPM2_MODEL,
    voxcpmPython: DEFAULT_VOXCPM2_PYTHON,
    voxcpmCodeDir: DEFAULT_VOXCPM2_CODE_DIR,
    mimoBaseUrl: DEFAULT_MIMO_BASE_URL,
    mimoModel: DEFAULT_MIMO_MODEL,
    mimoVoice: DEFAULT_MIMO_VOICE,
    outputDir: OUTPUTS_DIR
  };
}

function getBackendConfig() {
  return {
    appInfo: APP_INFO,
    url: backendUrl,
    token: backendToken,
    dataDir: USER_DATA_DIR,
    outputDir: OUTPUTS_DIR,
    recordingsDir: RECORDINGS_DIR,
    referencesDir: REFERENCES_DIR,
    external: Boolean(EXTERNAL_BACKEND_URL)
  };
}

function backendModelCacheEnv() {
  const env = {};
  const defaultHfHome = path.join(DEFAULT_INDEX_TTS_ROOT, 'hf_cache');
  const hfHome = process.env.HF_HOME || (fs.existsSync(defaultHfHome) ? defaultHfHome : '');
  if (hfHome) {
    env.HF_HOME = hfHome;
    env.HF_HUB_CACHE = process.env.HF_HUB_CACHE || path.join(hfHome, 'hub');
    env.TRANSFORMERS_CACHE = process.env.TRANSFORMERS_CACHE || env.HF_HUB_CACHE;
  }
  if (DEFAULT_HF_ENDPOINT) {
    env.HF_ENDPOINT = DEFAULT_HF_ENDPOINT;
  }
  env.HF_HUB_DISABLE_SYMLINKS_WARNING = process.env.HF_HUB_DISABLE_SYMLINKS_WARNING || '1';
  return env;
}

function getRecordingExtension(mimeType = '') {
  const normalized = String(mimeType).toLowerCase();
  if (normalized.includes('wav')) return 'wav';
  if (normalized.includes('ogg')) return 'ogg';
  if (normalized.includes('mp4') || normalized.includes('m4a')) return 'm4a';
  if (normalized.includes('mpeg') || normalized.includes('mp3')) return 'mp3';
  return 'webm';
}

function getAudioBufferFromPayload(payload) {
  const data = payload?.audioData;
  if (!data) {
    throw new Error('No recorded audio data was received.');
  }

  if (Buffer.isBuffer(data)) {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  if (Array.isArray(data)) {
    return Buffer.from(data);
  }

  throw new Error('Unsupported recorded audio payload.');
}

async function saveRecordedAudio(_event, payload = {}) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });

  const buffer = getAudioBufferFromPayload(payload);
  if (buffer.length < 1024) {
    throw new Error('Recorded audio is too short.');
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sourceExt = getRecordingExtension(payload.mimeType);
  const sourcePath = path.join(RECORDINGS_DIR, `mic_${timestamp}_raw.${sourceExt}`);
  const wavPath = path.join(RECORDINGS_DIR, `mic_${timestamp}.wav`);

  fs.writeFileSync(sourcePath, buffer);

  await runProcess(getFfmpegPath(), [
    '-y',
    '-i', sourcePath,
    '-vn',
    '-ac', '1',
    '-ar', '24000',
    '-c:a', 'pcm_s16le',
    wavPath
  ]);

  const wavInfo = getWavInfo(wavPath);
  const volume = await detectAudioVolume(wavPath);
  if (volume.maxVolumeDb < SILENCE_MAX_VOLUME_DB) {
    throw new Error('录音结果接近静音，请检查麦克风输入后重录。');
  }

  sendBackendLog(`Microphone reference saved: ${wavPath}`);
  return {
    ok: true,
    outputPath: wavPath,
    sourcePath,
    durationSeconds: wavInfo?.durationSeconds || 0,
    maxVolumeDb: volume.maxVolumeDb,
    meanVolumeDb: volume.meanVolumeDb
  };
}

function loadWorkflowIntegration() {
  if (workflowIntegrationLoaded) return workflowIntegration;

  workflowIntegrationLoaded = true;
  const candidates = [
    path.join(__dirname, 'WorkflowIntegration.node'),
    path.join(__dirname, '..', 'WorkflowIntegration.node')
  ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;

    try {
      workflowIntegration = require(candidate);
      workflowIntegrationError = '';
      return workflowIntegration;
    } catch (error) {
      workflowIntegrationError = `Failed to load ${candidate}: ${error.message}`;
    }
  }

  if (!workflowIntegrationError) {
    workflowIntegrationError = 'WorkflowIntegration.node was not found. Install this folder as a Resolve Workflow Integration plugin.';
  }

  return null;
}

async function initResolveInterface() {
  const WorkflowIntegration = loadWorkflowIntegration();
  if (!WorkflowIntegration) {
    throw new Error(workflowIntegrationError);
  }

  const initialized = await WorkflowIntegration.Initialize(PLUGIN_ID);
  if (!initialized) {
    throw new Error('Resolve workflow interface initialization failed. Open this panel from DaVinci Resolve.');
  }

  const resolve = await WorkflowIntegration.GetResolve();
  if (!resolve) {
    throw new Error('Resolve object was not returned by WorkflowIntegration.');
  }

  resolveObj = resolve;
  return resolveObj;
}

async function getResolve() {
  if (!resolveObj) {
    resolveObj = await initResolveInterface();
  }
  return resolveObj;
}

async function getProjectManager() {
  if (!projectManagerObj) {
    const resolve = await getResolve();
    projectManagerObj = await resolve.GetProjectManager();
  }
  return projectManagerObj;
}

async function getCurrentProject() {
  const projectManager = await getProjectManager();
  if (!projectManager) return null;
  return await projectManager.GetCurrentProject();
}

async function getMediaPool() {
  const project = await getCurrentProject();
  if (!project) return null;
  return await project.GetMediaPool();
}

function ensureExistingFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`File does not exist: ${filePath || '(empty)'}`);
  }
}

function summarizeImportedClips(clips) {
  if (Array.isArray(clips)) {
    return { ok: clips.length > 0, count: clips.length };
  }
  return { ok: Boolean(clips), count: clips ? 1 : 0 };
}

function getWavDurationSamples(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let blockAlign = 0;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16) {
      blockAlign = buffer.readUInt16LE(chunkStart + 12);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (!blockAlign || !dataSize) return null;
  return Math.floor(dataSize / blockAlign);
}

function getWavInfo(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let blockAlign = 0;
  let dataSize = 0;
  let sampleRate = 0;
  let channels = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16) {
      channels = buffer.readUInt16LE(chunkStart + 2);
      sampleRate = buffer.readUInt32LE(chunkStart + 4);
      blockAlign = buffer.readUInt16LE(chunkStart + 12);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (!blockAlign || !dataSize || !sampleRate) return null;
  const samples = Math.floor(dataSize / blockAlign);
  return {
    channels,
    sampleRate,
    samples,
    durationSeconds: samples / sampleRate
  };
}

function getFfmpegPath() {
  const candidates = [
    process.env.FFMPEG_PATH,
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    path.join(DEFAULT_INDEX_TTS_ROOT, 'python', 'ffmpeg', 'bin', 'ffmpeg.exe'),
    'ffmpeg'
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'ffmpeg' || fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return 'ffmpeg';
}

function getFfprobePath() {
  const ffmpegPath = getFfmpegPath();
  if (ffmpegPath && ffmpegPath !== 'ffmpeg') {
    const candidate = path.join(path.dirname(ffmpegPath), 'ffprobe.exe');
    if (fs.existsSync(candidate)) return candidate;
  }

  return process.env.FFPROBE_PATH || 'ffprobe';
}

function runProcessCapture(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const error = new Error(stderr.trim() || `${command} exited with code ${code}`);
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      }
    });
  });
}

function runProcess(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stderr = '';

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
      }
    });
  });
}

async function probeAudioStreams(filePath) {
  try {
    const result = await runProcessCapture(getFfprobePath(), [
      '-v', 'error',
      '-select_streams', 'a',
      '-show_entries', 'stream=index,channels,sample_rate,duration',
      '-of', 'json',
      filePath
    ]);
    const parsed = JSON.parse(result.stdout || '{}');
    return normalizeItemList(parsed.streams).map((stream, ordinal) => ({
      ordinal,
      index: Number(stream.index),
      channels: Number(stream.channels) || 0,
      sampleRate: Number(stream.sample_rate) || 0,
      durationSeconds: Number(stream.duration) || 0
    }));
  } catch (error) {
    sendBackendLog(`ffprobe failed for ${filePath}: ${error.message}`);
    return [];
  }
}

async function detectAudioVolume(filePath) {
  try {
    const result = await runProcessCapture(getFfmpegPath(), [
      '-hide_banner',
      '-i', filePath,
      '-af', 'volumedetect',
      '-f', 'null',
      'NUL'
    ]);
    const output = `${result.stdout}\n${result.stderr}`;
    const meanMatch = output.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
    const maxMatch = output.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);

    return {
      meanVolumeDb: meanMatch ? Number(meanMatch[1]) : Number.NEGATIVE_INFINITY,
      maxVolumeDb: maxMatch ? Number(maxMatch[1]) : Number.NEGATIVE_INFINITY
    };
  } catch (error) {
    sendBackendLog(`volumedetect failed for ${filePath}: ${error.message}`);
    return {
      meanVolumeDb: Number.NEGATIVE_INFINITY,
      maxVolumeDb: Number.NEGATIVE_INFINITY
    };
  }
}

function parseFrameRate(value) {
  if (!value) return 24;
  if (typeof value === 'number') return value;

  const cleaned = String(value).trim();
  if (cleaned.includes('/')) {
    const [num, den] = cleaned.split('/').map(Number);
    if (num && den) return num / den;
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 24;
}

function timecodeToFrames(timecode, fps) {
  if (!timecode) return 0;
  const parts = String(timecode).replace(';', ':').split(':').map(Number);
  if (parts.length < 4 || parts.some((part) => !Number.isFinite(part))) return 0;

  const nominalFps = Math.round(fps);
  const [hours, minutes, seconds, frames] = parts;
  return (((hours * 60 + minutes) * 60 + seconds) * nominalFps) + frames;
}

function framesToTimecode(frame, fps) {
  const nominalFps = Math.max(1, Math.round(fps || 24));
  const safeFrame = Math.max(0, Math.round(Number(frame) || 0));
  const frames = safeFrame % nominalFps;
  const totalSeconds = Math.floor(safeFrame / nominalFps);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  return [hours, minutes, seconds, frames]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

async function callOptional(object, methodName, args = []) {
  if (!object || typeof object[methodName] !== 'function') return undefined;

  try {
    return await object[methodName](...args);
  } catch (_error) {
    return undefined;
  }
}

async function getTimelineFrameRate(project, timeline) {
  const timelineRate = await callOptional(timeline, 'GetSetting', ['timelineFrameRate']);
  if (timelineRate) return parseFrameRate(timelineRate);

  const projectRate = await callOptional(project, 'GetSetting', ['timelineFrameRate']);
  if (projectRate) return parseFrameRate(projectRate);

  return 24;
}

async function getCurrentTimelineFrame(project, timeline) {
  const fps = await getTimelineFrameRate(project, timeline);
  const currentTimecode = await timeline.GetCurrentTimecode();
  const startTimecode = await callOptional(timeline, 'GetStartTimecode');
  const startFrame = Number(await callOptional(timeline, 'GetStartFrame')) || 0;
  const currentAbsolute = timecodeToFrames(currentTimecode, fps);
  const startAbsolute = timecodeToFrames(startTimecode, fps);

  return {
    fps,
    frame: startFrame + Math.max(0, currentAbsolute - startAbsolute),
    timecode: currentTimecode
  };
}

async function getTimelineItemRange(item) {
  const start = Number(await callOptional(item, 'GetStart', [false]) ?? await callOptional(item, 'GetStart') ?? 0);
  const end = Number(await callOptional(item, 'GetEnd', [false]) ?? await callOptional(item, 'GetEnd') ?? start);
  return { start, end };
}

function normalizeSubtitleText(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value.replace(/\r\n?/g, '\n').trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  return '';
}

function getSubtitleTextFromProperties(properties) {
  if (!properties || typeof properties !== 'object') return '';

  const directKeys = [
    'Text',
    'text',
    'Caption',
    'caption',
    'Subtitle',
    'subtitle',
    'Title',
    'title',
    'Content',
    'content',
    'Styled Text',
    'StyledText'
  ];

  for (const key of directKeys) {
    const value = normalizeSubtitleText(properties[key]);
    if (value) return value;
  }

  for (const [key, rawValue] of Object.entries(properties)) {
    const normalizedKey = key.toLowerCase().replace(/[\s_-]+/g, '');
    if (
      normalizedKey.includes('text')
      || normalizedKey.includes('caption')
      || normalizedKey.includes('subtitle')
      || normalizedKey.includes('content')
    ) {
      const value = normalizeSubtitleText(rawValue);
      if (value) return value;
    }
  }

  return '';
}

async function getSubtitleItemText(item) {
  const textMethodNames = [
    'GetText',
    'GetSubtitleText',
    'GetCaptionText',
    'GetTitle',
    'GetName'
  ];

  for (const methodName of textMethodNames) {
    const value = normalizeSubtitleText(await callOptional(item, methodName));
    if (value) return { text: value, source: methodName };
  }

  const propertyMethodNames = ['GetProperty', 'GetClipProperty', 'GetMetadata'];
  for (const methodName of propertyMethodNames) {
    const properties = await callOptional(item, methodName);
    const value = getSubtitleTextFromProperties(properties);
    if (value) return { text: value, source: methodName };
  }

  return { text: '', source: '' };
}

async function scanSubtitleTrack(_event) {
  try {
    const project = await getCurrentProject();
    if (!project) throw new Error('No current Resolve project.');

    const timeline = await project.GetCurrentTimeline();
    if (!timeline) throw new Error('No current Resolve timeline.');

    const fps = await getTimelineFrameRate(project, timeline);
    const timelineStartFrame = Number(await callOptional(timeline, 'GetStartFrame')) || 0;
    const timelineStartTimecode = await callOptional(timeline, 'GetStartTimecode');
    const displayStartFrame = timecodeToFrames(timelineStartTimecode, fps);
    const trackCount = Number(await timeline.GetTrackCount('subtitle')) || 0;
    const subtitles = [];

    for (let trackIndex = 1; trackIndex <= trackCount; trackIndex += 1) {
      const items = normalizeItemList(await timeline.GetItemListInTrack('subtitle', trackIndex));
      for (const item of items) {
        const range = await getTimelineItemRange(item);
        const textInfo = await getSubtitleItemText(item);
        const startDisplayFrame = displayStartFrame + (range.start - timelineStartFrame);
        const endDisplayFrame = displayStartFrame + (range.end - timelineStartFrame);
        subtitles.push({
          index: subtitles.length + 1,
          trackIndex,
          startFrame: range.start,
          endFrame: range.end,
          durationSeconds: Math.max(0, (range.end - range.start) / fps),
          startTimecode: framesToTimecode(startDisplayFrame, fps),
          endTimecode: framesToTimecode(endDisplayFrame, fps),
          text: textInfo.text,
          textSource: textInfo.source
        });
      }
    }

    subtitles.sort((a, b) => a.startFrame - b.startFrame || a.trackIndex - b.trackIndex);
    subtitles.forEach((subtitle, index) => {
      subtitle.index = index + 1;
    });

    return {
      ok: true,
      fps,
      trackCount,
      count: subtitles.length,
      noTextCount: subtitles.filter((subtitle) => !subtitle.text).length,
      subtitles,
      error: ''
    };
  } catch (error) {
    return {
      ok: false,
      fps: 0,
      trackCount: 0,
      count: 0,
      noTextCount: 0,
      subtitles: [],
      error: error.message
    };
  }
}

async function getTrackTypeAndIndex(item) {
  const trackInfo = await callOptional(item, 'GetTrackTypeAndIndex');
  if (Array.isArray(trackInfo) && trackInfo.length >= 2) {
    return { trackType: trackInfo[0], trackIndex: Number(trackInfo[1]) };
  }

  return { trackType: '', trackIndex: 0 };
}

async function getMediaPoolFilePath(mediaPoolItem) {
  if (!mediaPoolItem || typeof mediaPoolItem.GetClipProperty !== 'function') return '';

  const properties = await mediaPoolItem.GetClipProperty();
  if (!properties || typeof properties !== 'object') return '';

  const directKeys = ['File Path', 'FilePath', 'Path', 'Clip Path'];
  for (const key of directKeys) {
    if (properties[key] && fs.existsSync(properties[key])) {
      return properties[key];
    }
  }

  for (const [key, value] of Object.entries(properties)) {
    const normalizedKey = key.toLowerCase().replace(/\s+/g, '');
    if (normalizedKey.includes('file') && normalizedKey.includes('path') && value && fs.existsSync(value)) {
      return value;
    }
  }

  return '';
}

function parseJsonValue(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch (_error) {
    return null;
  }
}

function addUniqueSource(sources, filePath, label) {
  if (!filePath || !fs.existsSync(filePath)) return;
  const normalized = path.resolve(filePath);
  if (sources.some((source) => source.filePath.toLowerCase() === normalized.toLowerCase())) return;
  sources.push({ filePath: normalized, label });
}

function collectLinkedAudioSources(mapping, sources, labelPrefix) {
  if (!mapping || typeof mapping !== 'object' || !mapping.linked_audio) return;

  for (const [key, audioInfo] of Object.entries(mapping.linked_audio)) {
    if (!audioInfo || typeof audioInfo !== 'object') continue;
    addUniqueSource(sources, audioInfo.path, `${labelPrefix} linked audio ${key}`);
  }
}

async function getAudioSourceFiles(candidate, mediaPoolItem, defaultFilePath) {
  const sources = [];
  addUniqueSource(sources, defaultFilePath, 'media pool file');

  const timelineMapping = parseJsonValue(await callOptional(candidate.item, 'GetSourceAudioChannelMapping'));
  const mediaPoolMapping = parseJsonValue(await callOptional(mediaPoolItem, 'GetAudioMapping'));
  collectLinkedAudioSources(timelineMapping, sources, 'timeline item');
  collectLinkedAudioSources(mediaPoolMapping, sources, 'media pool item');

  return sources;
}

function normalizeItemList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'object') return Object.values(value).filter(Boolean);
  return [];
}

async function getSelectedTimelineAudioItems(timeline) {
  const selectedMethodNames = [
    'GetSelectedTimelineItems',
    'GetSelectedItems',
    'GetSelectedClips'
  ];

  for (const methodName of selectedMethodNames) {
    const selected = normalizeItemList(await callOptional(timeline, methodName));
    if (!selected.length) continue;

    const audioItems = [];
    for (const item of selected) {
      const { trackType, trackIndex } = await getTrackTypeAndIndex(item);
      if (String(trackType).toLowerCase() === 'audio') {
        audioItems.push({ item, trackIndex, source: methodName });
        continue;
      }

      const linkedItems = normalizeItemList(await callOptional(item, 'GetLinkedItems'));
      for (const linkedItem of linkedItems) {
        const linkedTrack = await getTrackTypeAndIndex(linkedItem);
        if (String(linkedTrack.trackType).toLowerCase() === 'audio') {
          audioItems.push({
            item: linkedItem,
            trackIndex: linkedTrack.trackIndex,
            source: `${methodName}:linked`
          });
        }
      }
    }

    if (audioItems.length) return audioItems;
  }

  return [];
}

async function findAudioItemsAtPlayhead(timeline, playheadFrame, preferredTrackIndex = 0) {
  const trackCount = Number(await timeline.GetTrackCount('audio')) || 0;
  const matches = [];
  const trackIndexes = preferredTrackIndex > 0
    ? [preferredTrackIndex]
    : Array.from({ length: trackCount }, (_value, index) => index + 1);

  for (const trackIndex of trackIndexes) {
    if (trackIndex < 1 || trackIndex > trackCount) continue;
    const items = normalizeItemList(await timeline.GetItemListInTrack('audio', trackIndex));
    for (const item of items) {
      const range = await getTimelineItemRange(item);
      if (range.start <= playheadFrame && range.end > playheadFrame) {
        matches.push({ item, trackIndex, source: preferredTrackIndex > 0 ? 'playhead-track' : 'playhead' });
      }
    }
  }

  return matches;
}

async function getTimelineAudioReferenceCandidate(project, timeline, options = {}) {
  const current = await getCurrentTimelineFrame(project, timeline);
  const preferredTrackIndex = Number(options.referenceTrackIndex) || 0;
  const selectedItems = await getSelectedTimelineAudioItems(timeline);
  if (selectedItems.length) {
    return { ...selectedItems[0], playheadFrame: current.frame, fps: current.fps };
  }

  const playheadItems = await findAudioItemsAtPlayhead(timeline, current.frame, preferredTrackIndex);
  if (preferredTrackIndex > 0) {
    if (playheadItems.length) {
      return { ...playheadItems[0], playheadFrame: current.frame, fps: current.fps };
    }
    throw new Error(`No audio item under the playhead on audio track A${preferredTrackIndex}.`);
  }

  if (playheadItems.length === 1) {
    return { ...playheadItems[0], playheadFrame: current.frame, fps: current.fps };
  }

  if (playheadItems.length > 1) {
    const tracks = playheadItems.map((item) => `A${item.trackIndex}`).join(', ');
    throw new Error(`Multiple audio items under the playhead (${tracks}). Resolve did not expose a selected timeline item; choose a reference audio track in the plugin.`);
  }

  return null;
}

function addUniqueNumber(values, value) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < 0) return;
  const rounded = Math.max(0, Math.round(numberValue * 1000) / 1000);
  if (!values.some((existing) => Math.abs(existing - rounded) < 0.001)) {
    values.push(rounded);
  }
}

function getBestDurationSeconds(values, fallbackSeconds) {
  const candidates = values
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0.05)
    .sort((a, b) => b - a);
  const selected = candidates[0] || fallbackSeconds || 0.25;
  return Math.min(15, Math.max(0.25, selected));
}

async function getReferenceSegment(candidate) {
  const mediaPoolItem = await callOptional(candidate.item, 'GetMediaPoolItem');
  const filePath = await getMediaPoolFilePath(mediaPoolItem);
  if (!filePath) {
    throw new Error('Cannot resolve source file path for the selected timeline audio item.');
  }

  const range = await getTimelineItemRange(candidate.item);
  const itemDuration = Number(await callOptional(candidate.item, 'GetDuration', [false]) ?? await callOptional(candidate.item, 'GetDuration'));
  const sourceStartFrame = Number(await callOptional(candidate.item, 'GetSourceStartFrame'));
  const sourceEndFrame = Number(await callOptional(candidate.item, 'GetSourceEndFrame'));
  const sourceStartTime = Number(await callOptional(candidate.item, 'GetSourceStartTime'));
  const sourceEndTime = Number(await callOptional(candidate.item, 'GetSourceEndTime'));
  const fallbackDurationSeconds = Math.max(0.25, (range.end - range.start) / candidate.fps);
  const playheadOffsetSeconds = (
    Number.isFinite(candidate.playheadFrame)
    && candidate.playheadFrame >= range.start
    && candidate.playheadFrame < range.end
  )
    ? Math.max(0, (candidate.playheadFrame - range.start) / candidate.fps)
    : 0;
  const durationCandidates = [];
  const startCandidates = [];

  addUniqueNumber(startCandidates, sourceStartTime);
  if (Number.isFinite(sourceStartTime)) {
    addUniqueNumber(startCandidates, sourceStartTime + playheadOffsetSeconds);
  }
  if (Number.isFinite(sourceStartFrame)) {
    addUniqueNumber(startCandidates, sourceStartFrame / candidate.fps);
    addUniqueNumber(startCandidates, (sourceStartFrame / candidate.fps) + playheadOffsetSeconds);
  }
  addUniqueNumber(startCandidates, playheadOffsetSeconds);
  addUniqueNumber(startCandidates, 0);

  if (Number.isFinite(sourceStartTime) && Number.isFinite(sourceEndTime) && sourceEndTime > sourceStartTime) {
    durationCandidates.push(sourceEndTime - sourceStartTime);
  }
  if (Number.isFinite(sourceStartFrame) && Number.isFinite(sourceEndFrame) && sourceEndFrame > sourceStartFrame) {
    durationCandidates.push((sourceEndFrame - sourceStartFrame) / candidate.fps);
  }
  if (Number.isFinite(itemDuration) && itemDuration > 0) {
    durationCandidates.push(itemDuration / candidate.fps);
  }
  if (playheadOffsetSeconds > 0) {
    durationCandidates.push(Math.max(0.25, fallbackDurationSeconds - playheadOffsetSeconds));
  }
  durationCandidates.push(fallbackDurationSeconds);
  const durationSeconds = getBestDurationSeconds(durationCandidates, fallbackDurationSeconds);
  const sources = await getAudioSourceFiles(candidate, mediaPoolItem, filePath);

  return {
    sources,
    filePath: sources[0]?.filePath || filePath,
    startCandidates,
    durationSeconds,
    timelineStart: range.start,
    timelineEnd: range.end,
    sourceStartFrame,
    sourceEndFrame,
    sourceStartTime,
    sourceEndTime
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTimelineExportRange(candidate, segment) {
  const itemStart = Number(segment.timelineStart) || 0;
  const itemEnd = Math.max(itemStart + 1, Number(segment.timelineEnd) || itemStart + 1);
  const playheadFrame = Number(candidate.playheadFrame);
  const startsAtPlayhead = String(candidate.source || '').startsWith('playhead')
    && Number.isFinite(playheadFrame)
    && playheadFrame >= itemStart
    && playheadFrame < itemEnd;
  const startFrame = startsAtPlayhead ? playheadFrame : itemStart;
  const durationFrames = Math.max(1, Math.ceil((Number(segment.durationSeconds) || 0.25) * candidate.fps));
  const endFrameExclusive = Math.min(itemEnd, startFrame + durationFrames);

  return {
    markIn: Math.round(startFrame),
    markOut: Math.max(Math.round(startFrame), Math.round(endFrameExclusive) - 1),
    durationFrames: Math.max(1, Math.round(endFrameExclusive - startFrame))
  };
}

function findRenderOutput(outputDir, baseName, startedAtMs) {
  const allowedExtensions = new Set(['.wav', '.aif', '.aiff', '.flac', '.m4a', '.mp3', '.mov', '.mp4']);
  if (!fs.existsSync(outputDir)) return '';

  const candidates = fs.readdirSync(outputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(outputDir, entry.name))
    .filter((filePath) => {
      const parsed = path.parse(filePath);
      if (!parsed.name.startsWith(baseName)) return false;
      if (!allowedExtensions.has(parsed.ext.toLowerCase())) return false;
      const stat = fs.statSync(filePath);
      return stat.mtimeMs >= startedAtMs - 2000 && stat.size > 1024;
    })
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);

  return candidates[0] || '';
}

async function startResolveRender(project, jobId) {
  const attempts = [
    [jobId],
    [[jobId]],
    [jobId, false],
    []
  ];

  for (const args of attempts) {
    const result = await callOptional(project, 'StartRendering', args);
    if (result !== undefined && result !== false) {
      return true;
    }
  }

  return false;
}

async function waitForResolveRender(project, jobId, outputDir, baseName, startedAtMs) {
  const timeoutMs = 5 * 60 * 1000;
  const startedWaitingAt = Date.now();
  let lastStatus = '';

  while (Date.now() - startedWaitingAt < timeoutMs) {
    const status = await callOptional(project, 'GetRenderJobStatus', [jobId]);
    if (status && typeof status === 'object') {
      lastStatus = String(status.JobStatus || status.Status || status.status || '');
      if (/fail|error|cancel/i.test(lastStatus)) {
        throw new Error(`Resolve render failed: ${lastStatus}`);
      }
    }

    const inProgress = await callOptional(project, 'IsRenderingInProgress');
    const renderedFile = findRenderOutput(outputDir, baseName, startedAtMs);
    if (renderedFile && (inProgress === false || /complete|finish|done/i.test(lastStatus))) {
      return renderedFile;
    }

    if (renderedFile && inProgress === undefined && Date.now() - fs.statSync(renderedFile).mtimeMs > 750) {
      return renderedFile;
    }

    await sleep(500);
  }

  throw new Error(`Resolve render timed out. Last status: ${lastStatus || 'unknown'}`);
}

async function normalizeTimelineExport(sourcePath, outputPath) {
  const tempPath = outputPath.replace(/\.wav$/i, '_normalized.wav');
  await runProcess(getFfmpegPath(), [
    '-y',
    '-i', sourcePath,
    '-vn',
    '-ac', '1',
    '-ar', '24000',
    '-c:a', 'pcm_s16le',
    tempPath
  ]);

  if (fs.existsSync(outputPath)) {
    fs.rmSync(outputPath, { force: true });
  }
  fs.renameSync(tempPath, outputPath);
}

async function exportTimelineReferenceAudio(project, timeline, candidate, segment, outputPath) {
  const outputDir = path.dirname(outputPath);
  const baseName = `${path.parse(outputPath).name}_timeline`;
  const { markIn, markOut, durationFrames } = getTimelineExportRange(candidate, segment);
  const startedAtMs = Date.now();

  sendBackendLog(`Reference timeline export requested: A${candidate.trackIndex}, frames ${markIn}-${markOut}.`);

  await callOptional(project, 'LoadRenderPreset', ['Audio Only']);
  const renderSettings = {
    TargetDir: outputDir,
    CustomName: baseName,
    ExportVideo: false,
    ExportAudio: true,
    Format: 'wav',
    AudioCodec: 'Linear PCM',
    AudioSampleRate: 24000,
    AudioBitDepth: 16,
    SelectAllFrames: false,
    MarkIn: markIn,
    MarkOut: markOut
  };

  const settingsApplied = await callOptional(project, 'SetRenderSettings', [renderSettings]);
  if (settingsApplied === false || settingsApplied === undefined) {
    throw new Error('Resolve did not accept audio render settings.');
  }

  const jobId = await callOptional(project, 'AddRenderJob');
  if (!jobId) {
    throw new Error('Resolve did not create a render job.');
  }

  try {
    const started = await startResolveRender(project, jobId);
    if (!started) {
      throw new Error('Resolve did not start the render job.');
    }

    const renderedFile = await waitForResolveRender(project, jobId, outputDir, baseName, startedAtMs);
    await normalizeTimelineExport(renderedFile, outputPath);

    if (renderedFile.toLowerCase() !== outputPath.toLowerCase() && fs.existsSync(renderedFile)) {
      fs.rmSync(renderedFile, { force: true });
    }

    const wavInfo = getWavInfo(outputPath);
    const volume = await detectAudioVolume(outputPath);
    sendBackendLog(`Reference timeline export finished: max ${volume.maxVolumeDb} dB, ${outputPath}`);

    if (volume.maxVolumeDb < SILENCE_MAX_VOLUME_DB) {
      throw new Error(`Timeline export is almost silent (max ${volume.maxVolumeDb} dB).`);
    }

    return {
      outputPath,
      sourceFile: segment.filePath,
      sourceLabel: 'timeline export',
      startSeconds: 0,
      durationSeconds: wavInfo?.durationSeconds || durationFrames / candidate.fps,
      maxVolumeDb: volume.maxVolumeDb,
      meanVolumeDb: volume.meanVolumeDb,
      streamOrdinal: null,
      streamIndex: null,
      channelIndex: null,
      extractionMethod: 'timeline-export'
    };
  } finally {
    await callOptional(project, 'DeleteRenderJob', [jobId]);
  }
}

async function getExtractionAttempts(segment) {
  const attempts = [];

  for (const source of segment.sources) {
    const streams = await probeAudioStreams(source.filePath);
    const streamCandidates = streams.length ? streams : [{ ordinal: null, index: null, channels: 0 }];

    for (const startSeconds of segment.startCandidates) {
      for (const stream of streamCandidates) {
        attempts.push({
          source,
          startSeconds,
          durationSeconds: segment.durationSeconds,
          streamOrdinal: stream.ordinal,
          streamIndex: stream.index,
          channelIndex: null,
          label: `${source.label}; start ${startSeconds}s; ${stream.ordinal === null ? 'default audio' : `audio stream ${stream.ordinal}`}`
        });

        const channelCount = Math.min(Number(stream.channels) || 0, 8);
        for (let channelIndex = 0; channelIndex < channelCount; channelIndex += 1) {
          attempts.push({
            source,
            startSeconds,
            durationSeconds: segment.durationSeconds,
            streamOrdinal: stream.ordinal,
            streamIndex: stream.index,
            channelIndex,
            label: `${source.label}; start ${startSeconds}s; ${stream.ordinal === null ? 'default audio' : `audio stream ${stream.ordinal}`}; channel ${channelIndex + 1}`
          });
        }
      }
    }
  }

  return attempts.slice(0, MAX_REFERENCE_EXTRACTION_ATTEMPTS);
}

async function extractReferenceAttempt(attempt, outputPath) {
  const args = [
    '-y',
    '-ss', String(attempt.startSeconds),
    '-t', String(attempt.durationSeconds),
    '-i', attempt.source.filePath
  ];

  if (attempt.streamOrdinal !== null && attempt.streamOrdinal !== undefined) {
    args.push('-map', `0:a:${attempt.streamOrdinal}`);
  }

  args.push('-vn');

  if (attempt.channelIndex !== null && attempt.channelIndex !== undefined) {
    args.push('-af', `pan=mono|c0=c${attempt.channelIndex}`);
  } else {
    args.push('-ac', '1');
  }

  args.push(
    '-ar', '24000',
    '-c:a', 'pcm_s16le',
    outputPath
  );

  await runProcess(getFfmpegPath(), args);
}

async function extractBestReferenceAudio(segment, outputPath) {
  const attempts = await getExtractionAttempts(segment);
  let best = null;

  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    const attemptPath = outputPath.replace(/\.wav$/i, `_try${index + 1}.wav`);

    try {
      await extractReferenceAttempt(attempt, attemptPath);
      const wavInfo = getWavInfo(attemptPath);
      const volume = await detectAudioVolume(attemptPath);
      const result = { ...attempt, outputPath: attemptPath, wavInfo, volume };

      sendBackendLog(`Reference attempt ${index + 1}: max ${volume.maxVolumeDb} dB, ${attempt.label}`);

      if (!best || volume.maxVolumeDb > best.volume.maxVolumeDb) {
        if (best?.outputPath && best.outputPath !== attemptPath && fs.existsSync(best.outputPath)) {
          fs.rmSync(best.outputPath, { force: true });
        }
        best = result;
      } else if (fs.existsSync(attemptPath)) {
        fs.rmSync(attemptPath, { force: true });
      }

      if (volume.maxVolumeDb >= GOOD_REFERENCE_MAX_VOLUME_DB) {
        break;
      }
    } catch (error) {
      sendBackendLog(`Reference attempt ${index + 1} failed: ${error.message}`);
      if (fs.existsSync(attemptPath)) {
        fs.rmSync(attemptPath, { force: true });
      }
    }
  }

  if (!best) {
    throw new Error('Could not extract audio from the selected Resolve timeline item.');
  }

  if (best.volume.maxVolumeDb < SILENCE_MAX_VOLUME_DB) {
    throw new Error(`Extracted reference is almost silent (max ${best.volume.maxVolumeDb} dB). Move the playhead onto an audible part, or choose a clip/channel that contains voice.`);
  }

  if (fs.existsSync(outputPath)) {
    fs.rmSync(outputPath, { force: true });
  }
  fs.renameSync(best.outputPath, outputPath);

  return {
    outputPath,
    sourceFile: best.source.filePath,
    sourceLabel: best.source.label,
    startSeconds: best.startSeconds,
    durationSeconds: best.wavInfo?.durationSeconds || best.durationSeconds,
    maxVolumeDb: best.volume.maxVolumeDb,
    meanVolumeDb: best.volume.meanVolumeDb,
    streamOrdinal: best.streamOrdinal,
    streamIndex: best.streamIndex,
    channelIndex: best.channelIndex,
    extractionMethod: 'source-ffmpeg'
  };
}

async function extractReferenceAudioFromTimeline(_event, options = {}) {
  try {
    const project = await getCurrentProject();
    if (!project) throw new Error('No current Resolve project.');

    const timeline = await project.GetCurrentTimeline();
    if (!timeline) throw new Error('No current Resolve timeline.');

    const candidate = await getTimelineAudioReferenceCandidate(project, timeline, options);
    if (!candidate) {
      throw new Error('No selected audio timeline item and no audio item under the playhead.');
    }

    const segment = await getReferenceSegment(candidate);
    const outputDir = REFERENCES_DIR;
    fs.mkdirSync(outputDir, { recursive: true });

    const outputPath = path.join(outputDir, `resolve_reference_${Date.now()}.wav`);
    const extracted = await extractBestReferenceAudio(segment, outputPath);

    return {
      ok: true,
      outputPath,
      sourceFile: extracted.sourceFile,
      sourceLabel: extracted.sourceLabel,
      source: candidate.source,
      trackIndex: candidate.trackIndex,
      durationSeconds: extracted.durationSeconds,
      startSeconds: extracted.startSeconds,
      maxVolumeDb: extracted.maxVolumeDb,
      meanVolumeDb: extracted.meanVolumeDb,
      streamOrdinal: extracted.streamOrdinal,
      streamIndex: extracted.streamIndex,
      channelIndex: extracted.channelIndex,
      extractionMethod: extracted.extractionMethod,
      timelineStart: segment.timelineStart,
      timelineEnd: segment.timelineEnd,
      error: ''
    };
  } catch (error) {
    return { ok: false, outputPath: '', error: error.message };
  }
}

async function getResolveStatus() {
  if (!loadWorkflowIntegration()) {
    return {
      available: false,
      connected: false,
      error: workflowIntegrationError
    };
  }

  try {
    const resolve = await getResolve();
    const currentPage = await resolve.GetCurrentPage();
    const project = await getCurrentProject();
    const timeline = project ? await project.GetCurrentTimeline() : null;
    const projectName = project ? await project.GetName() : '';
    const timelineName = timeline ? await timeline.GetName() : '';

    return {
      available: true,
      connected: Boolean(project),
      currentPage,
      projectName,
      timelineName,
      error: project ? '' : 'No current Resolve project.'
    };
  } catch (error) {
    return {
      available: Boolean(workflowIntegration),
      connected: false,
      error: error.message
    };
  }
}

async function importMediaToPool(_event, filePath) {
  try {
    ensureExistingFile(filePath);
    const mediaPool = await getMediaPool();
    if (!mediaPool) throw new Error('No current Resolve project or media pool.');

    let clips = await mediaPool.ImportMedia([filePath]);
    let summary = summarizeImportedClips(clips);

    if (!summary.ok) {
      const resolve = await getResolve();
      const mediaStorage = await resolve.GetMediaStorage();
      clips = await mediaStorage.AddItemListToMediaPool([filePath]);
      summary = summarizeImportedClips(clips);
    }

    return {
      ...summary,
      filePath,
      error: summary.ok ? '' : 'Resolve returned no imported media items.'
    };
  } catch (error) {
    return { ok: false, count: 0, filePath, error: error.message };
  }
}

async function importMediaPoolItems(filePath) {
  const mediaPool = await getMediaPool();
  if (!mediaPool) throw new Error('No current Resolve project or media pool.');

  let items = normalizeItemList(await mediaPool.ImportMedia([filePath]));
  if (!items.length) {
    const resolve = await getResolve();
    const mediaStorage = await resolve.GetMediaStorage();
    items = normalizeItemList(await mediaStorage.AddItemListToMediaPool([filePath]));
  }

  if (!items.length) {
    throw new Error('Resolve returned no imported media items.');
  }

  return { mediaPool, mediaPoolItem: items[0], count: items.length };
}

async function trackHasOverlap(timeline, trackIndex, startFrame, endFrame) {
  const isLocked = await callOptional(timeline, 'GetIsTrackLocked', ['audio', trackIndex]);
  if (isLocked) return true;

  const items = normalizeItemList(await timeline.GetItemListInTrack('audio', trackIndex));
  for (const item of items) {
    const range = await getTimelineItemRange(item);
    if (range.start < endFrame && range.end > startFrame) {
      return true;
    }
  }

  return false;
}

async function getAudioTrackName(timeline, trackIndex) {
  const name = await callOptional(timeline, 'GetTrackName', ['audio', trackIndex]);
  return typeof name === 'string' ? name.trim() : '';
}

async function getAudioTrackSubType(timeline, trackIndex) {
  const subType = await callOptional(timeline, 'GetTrackSubType', ['audio', trackIndex]);
  return typeof subType === 'string' ? subType.trim().toLowerCase() : '';
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isNamedAudioTrack(name, baseName) {
  const pattern = new RegExp(`^${escapeRegExp(baseName)}(?:\\s+\\d+)?$`, 'i');
  return pattern.test(String(name || '').trim());
}

function isStereoAudioTrack(subType) {
  return String(subType || '').trim().toLowerCase() === 'stereo';
}

async function getNextNamedAudioTrackName(timeline, trackCount, baseName) {
  const names = [];
  for (let trackIndex = 1; trackIndex <= trackCount; trackIndex += 1) {
    names.push(await getAudioTrackName(timeline, trackIndex));
  }

  if (!names.some((name) => String(name).trim().toLowerCase() === baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (names.some((name) => String(name).trim().toLowerCase() === `${baseName} ${suffix}`.toLowerCase())) {
    suffix += 1;
  }

  return `${baseName} ${suffix}`;
}

async function addNamedAudioTrack(timeline, baseName) {
  const beforeCount = Number(await timeline.GetTrackCount('audio')) || 0;
  const trackName = await getNextNamedAudioTrackName(timeline, beforeCount, baseName);

  const addAttempts = [
    ['audio', 'stereo'],
    ['audio', { audioType: 'stereo' }]
  ];

  for (const args of addAttempts) {
    const added = await callOptional(timeline, 'AddTrack', args);
    const afterCount = Number(await timeline.GetTrackCount('audio')) || beforeCount;
    if (added && afterCount > beforeCount) {
      const trackIndex = afterCount;
      await callOptional(timeline, 'SetTrackName', ['audio', trackIndex, trackName]);
      return { trackIndex, created: true, trackName };
    }
  }

  return null;
}

async function findOrCreateEmptyAudioTrack(timeline, startFrame, endFrame, baseName = TTS_TRACK_NAME) {
  let trackCount = Number(await timeline.GetTrackCount('audio')) || 0;

  for (let trackIndex = 1; trackIndex <= trackCount; trackIndex += 1) {
    const trackName = await getAudioTrackName(timeline, trackIndex);
    const trackSubType = await getAudioTrackSubType(timeline, trackIndex);
    if (isNamedAudioTrack(trackName, baseName) && isStereoAudioTrack(trackSubType) && !await trackHasOverlap(timeline, trackIndex, startFrame, endFrame)) {
      return { trackIndex, created: false, trackName };
    }
  }

  const createdTrack = await addNamedAudioTrack(timeline, baseName);
  if (createdTrack) {
    return createdTrack;
  }

  trackCount = Number(await timeline.GetTrackCount('audio')) || trackCount;
  for (let trackIndex = 1; trackIndex <= trackCount; trackIndex += 1) {
    const trackSubType = await getAudioTrackSubType(timeline, trackIndex);
    if (isStereoAudioTrack(trackSubType) && !await trackHasOverlap(timeline, trackIndex, startFrame, endFrame)) {
      const trackName = await getAudioTrackName(timeline, trackIndex);
      return { trackIndex, created: false, trackName };
    }
  }

  throw new Error(`No blank audio layer is available at the target time and Resolve could not create a new ${baseName} track.`);
}

async function appendAudioAtFrame(filePath, recordFrame, trackBaseName = TTS_TRACK_NAME) {
  ensureExistingFile(filePath);

  const wavInfo = getWavInfo(filePath);
  if (!wavInfo) {
    throw new Error('Only WAV output can be inserted through this shortcut.');
  }

  const numericRecordFrame = Number(recordFrame);
  const targetFrame = Math.floor(numericRecordFrame);
  if (recordFrame === null || recordFrame === undefined || recordFrame === '' || !Number.isFinite(targetFrame)) {
    throw new Error('Invalid target timeline frame.');
  }

  const project = await getCurrentProject();
  if (!project) throw new Error('No current Resolve project.');

  const timeline = await project.GetCurrentTimeline();
  if (!timeline) throw new Error('No current Resolve timeline.');

  const fps = await getTimelineFrameRate(project, timeline);
  const durationFrames = Math.max(1, Math.ceil(wavInfo.durationSeconds * fps));
  const endFrame = targetFrame + durationFrames;
  const { trackIndex, created, trackName } = await findOrCreateEmptyAudioTrack(timeline, targetFrame, endFrame, trackBaseName);
  const { mediaPool, mediaPoolItem } = await importMediaPoolItems(filePath);

  let insertedItems = normalizeItemList(await mediaPool.AppendToTimeline([{
    mediaPoolItem,
    mediaType: 2,
    trackIndex,
    recordFrame: targetFrame
  }]));

  if (!insertedItems.length) {
    insertedItems = normalizeItemList(await mediaPool.AppendToTimeline([{
      mediaPoolItem,
      startFrame: 0,
      endFrame: durationFrames,
      mediaType: 2,
      trackIndex,
      recordFrame: targetFrame
    }]));
  }

  return {
    ok: insertedItems.length > 0,
    filePath,
    trackIndex,
    trackName,
    recordFrame: targetFrame,
    durationFrames,
    durationSeconds: wavInfo.durationSeconds,
    createdTrack: created,
    error: insertedItems.length ? '' : 'AppendToTimeline failed.'
  };
}

async function insertAudioAtEmptyTrack(_event, filePath) {
  try {
    const project = await getCurrentProject();
    if (!project) throw new Error('No current Resolve project.');

    const timeline = await project.GetCurrentTimeline();
    if (!timeline) throw new Error('No current Resolve timeline.');

    const current = await getCurrentTimelineFrame(project, timeline);
    return await appendAudioAtFrame(filePath, current.frame, TTS_TRACK_NAME);
  } catch (error) {
    return { ok: false, filePath, trackIndex: 0, trackName: '', recordFrame: 0, durationFrames: 0, durationSeconds: 0, createdTrack: false, error: error.message };
  }
}

async function insertAudioAtPlayhead(_event, filePath) {
  return insertAudioAtEmptyTrack(_event, filePath);
}

async function insertAudioAtFrame(_event, options = {}) {
  const payload = options && typeof options === 'object' && !Array.isArray(options) ? options : {};
  const filePath = typeof options === 'string' ? options : payload.filePath;
  const recordFrame = payload.recordFrame;
  const trackName = payload.trackName
    ? String(payload.trackName).trim()
    : MIMO_DUBBING_TRACK_NAME;

  try {
    return await appendAudioAtFrame(filePath, recordFrame, trackName || MIMO_DUBBING_TRACK_NAME);
  } catch (error) {
    return {
      ok: false,
      filePath: filePath || '',
      trackIndex: 0,
      trackName: '',
      recordFrame: Number(recordFrame) || 0,
      durationFrames: 0,
      durationSeconds: 0,
      createdTrack: false,
      error: error.message
    };
  }
}

async function cleanupResolveInterface() {
  const WorkflowIntegration = loadWorkflowIntegration();
  if (WorkflowIntegration && typeof WorkflowIntegration.CleanUp === 'function') {
    await WorkflowIntegration.CleanUp();
  }

  resolveObj = null;
  projectManagerObj = null;
  return true;
}

function registerHandlers() {
  ipcMain.handle('pick-model-dir', () => pickDirectory('选择 IndexTTS2 模型目录'));
  ipcMain.handle('pick-index-code-dir', () => pickDirectory('选择 IndexTTS2 代码目录'));
  ipcMain.handle('pick-output-dir', () => pickDirectory('选择输出目录'));
  ipcMain.handle('pick-audio-file', () => pickAudioFile());
  ipcMain.handle('pick-python-file', () => pickPythonFile());
  ipcMain.handle('save-recorded-audio', saveRecordedAudio);
  ipcMain.handle('get-backend-url', () => backendUrl);
  ipcMain.handle('get-backend-config', () => getBackendConfig());
  ipcMain.handle('get-app-info', () => APP_INFO);
  ipcMain.handle('get-default-config', () => getDefaultConfig());
  ipcMain.handle('settings:get', () => readUserSettings());
  ipcMain.handle('settings:set', (_event, settings) => writeUserSettings(settings));
  ipcMain.on('settings:set-sync', (event, settings) => {
    try {
      event.returnValue = writeUserSettings(settings);
    } catch (error) {
      event.returnValue = { ok: false, error: error.message };
    }
  });
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
    return true;
  });
  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
    return true;
  });
  ipcMain.handle('reveal-file', async (_event, filePath) => {
    if (!filePath) return false;
    shell.showItemInFolder(filePath);
    return true;
  });

  ipcMain.handle('resolve:get-status', getResolveStatus);
  ipcMain.handle('resolve:scan-subtitle-track', scanSubtitleTrack);
  ipcMain.handle('resolve:extract-reference-audio', extractReferenceAudioFromTimeline);
  ipcMain.handle('resolve:import-media', importMediaToPool);
  ipcMain.handle('resolve:insert-audio-at-playhead', insertAudioAtPlayhead);
  ipcMain.handle('resolve:insert-audio-at-empty-track', insertAudioAtEmptyTrack);
  ipcMain.handle('resolve:insert-audio-at-frame', insertAudioAtFrame);
  ipcMain.handle('resolve:cleanup', cleanupResolveInterface);
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  registerHandlers();
  await prepareBackend();
  createWindow();
  void startBackend();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  if (backendProcess) {
    backendProcess.kill();
  }
  await cleanupResolveInterface();
});
