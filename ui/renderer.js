const state = {
  activeProvider: 'indextts2',
  backendUrl: 'http://127.0.0.1:8765',
  backendToken: '',
  backendConfig: null,
  outputPath: '',
  resolveConnected: false,
  progressTimer: null,
  progressValue: 0,
  generating: false,
  micRecorder: null,
  micStream: null,
  micChunks: [],
  micStartedAt: 0,
  micTimer: null,
  micMimeType: '',
  subtitleScanResult: null,
  subtitleBatchBusy: false,
  settingsReady: false,
  settingsSaveTimer: null,
  theme: localStorage.getItem('tts-theme') || 'light'
};

const el = {
  backendStatus: document.getElementById('backendStatus'),
  resolveStatus: document.getElementById('resolveStatus'),
  modelTabIndexTts: document.getElementById('modelTabIndexTts'),
  modelTabVoxCpm: document.getElementById('modelTabVoxCpm'),
  modelTabMimo: document.getElementById('modelTabMimo'),
  indexTtsPanel: document.getElementById('indexTtsPanel'),
  voxCpmPanel: document.getElementById('voxCpmPanel'),
  mimoPanel: document.getElementById('mimoPanel'),
  modelDir: document.getElementById('modelDir'),
  indexCodeDir: document.getElementById('indexCodeDir'),
  voxcpmModelDir: document.getElementById('voxcpmModelDir'),
  voxcpmPython: document.getElementById('voxcpmPython'),
  voxcpmCodeDir: document.getElementById('voxcpmCodeDir'),
  voxcpmLoadDenoiser: document.getElementById('voxcpmLoadDenoiser'),
  voxcpmUseUltimateClone: document.getElementById('voxcpmUseUltimateClone'),
  voxcpmCfgValue: document.getElementById('voxcpmCfgValue'),
  voxcpmCfgValueText: document.getElementById('voxcpmCfgValueText'),
  voxcpmInferenceTimesteps: document.getElementById('voxcpmInferenceTimesteps'),
  voxcpmTimestepsText: document.getElementById('voxcpmTimestepsText'),
  voxcpmStylePrompt: document.getElementById('voxcpmStylePrompt'),
  voxcpmPromptText: document.getElementById('voxcpmPromptText'),
  mimoApiKey: document.getElementById('mimoApiKey'),
  mimoBaseUrl: document.getElementById('mimoBaseUrl'),
  mimoModel: document.getElementById('mimoModel'),
  mimoVoiceField: document.getElementById('mimoVoiceField'),
  mimoVoice: document.getElementById('mimoVoice'),
  mimoVoiceHint: document.getElementById('mimoVoiceHint'),
  mimoTimeoutSeconds: document.getElementById('mimoTimeoutSeconds'),
  mimoTimeoutText: document.getElementById('mimoTimeoutText'),
  mimoStylePrompt: document.getElementById('mimoStylePrompt'),
  referenceAudio: document.getElementById('referenceAudio'),
  referenceTrack: document.getElementById('referenceTrack'),
  outputDir: document.getElementById('outputDir'),
  text: document.getElementById('text'),
  textCounter: document.getElementById('textCounter'),
  useFp16: document.getElementById('useFp16'),
  useCudaKernel: document.getElementById('useCudaKernel'),
  useDeepspeed: document.getElementById('useDeepspeed'),
  referencePreview: document.getElementById('referencePreview'),
  outputPreview: document.getElementById('outputPreview'),
  outputPath: document.getElementById('outputPath'),
  resultText: document.getElementById('resultText'),
  generate: document.getElementById('generate'),
  revealOutput: document.getElementById('revealOutput'),
  checkResolve: document.getElementById('checkResolve'),
  importToMediaPool: document.getElementById('importToMediaPool'),
  insertAtPlayhead: document.getElementById('insertAtPlayhead'),
  extractReference: document.getElementById('extractReference'),
  startMicRecord: document.getElementById('startMicRecord'),
  stopMicRecord: document.getElementById('stopMicRecord'),
  micRecordStatus: document.getElementById('micRecordStatus'),
  indexEmotionSection: document.getElementById('indexEmotionSection'),
  voxStyleSection: document.getElementById('voxStyleSection'),
  mimoStyleSection: document.getElementById('mimoStyleSection'),
  emotionMode: document.getElementById('emotionMode'),
  emotionAudioPanel: document.getElementById('emotionAudioPanel'),
  emotionVectorPanel: document.getElementById('emotionVectorPanel'),
  emotionTextPanel: document.getElementById('emotionTextPanel'),
  emotionRandomRow: document.getElementById('emotionRandomRow'),
  emotionAudio: document.getElementById('emotionAudio'),
  pickEmotionAudio: document.getElementById('pickEmotionAudio'),
  emotionWeight: document.getElementById('emotionWeight'),
  emotionWeightValue: document.getElementById('emotionWeightValue'),
  emotionPreview: document.getElementById('emotionPreview'),
  emotionJoy: document.getElementById('emotionJoy'),
  emotionAnger: document.getElementById('emotionAnger'),
  emotionSadness: document.getElementById('emotionSadness'),
  emotionFear: document.getElementById('emotionFear'),
  emotionDisgust: document.getElementById('emotionDisgust'),
  emotionDepression: document.getElementById('emotionDepression'),
  emotionSurprise: document.getElementById('emotionSurprise'),
  emotionCalm: document.getElementById('emotionCalm'),
  emotionVectorSummary: document.getElementById('emotionVectorSummary'),
  resetEmotionVector: document.getElementById('resetEmotionVector'),
  emotionText: document.getElementById('emotionText'),
  emotionRandom: document.getElementById('emotionRandom'),
  openLog: document.getElementById('openLog'),
  closeLog: document.getElementById('closeLog'),
  logModal: document.getElementById('logModal'),
  log: document.getElementById('log'),
  progressWrap: document.getElementById('progressWrap'),
  progressFill: document.getElementById('progressFill'),
  progressLabel: document.getElementById('progressLabel'),
  progressValue: document.getElementById('progressValue'),
  scanSubtitleTrack: document.getElementById('scanSubtitleTrack'),
  generateSubtitleDubbing: document.getElementById('generateSubtitleDubbing'),
  subtitleScanStatus: document.getElementById('subtitleScanStatus'),
  subtitlePreviewList: document.getElementById('subtitlePreviewList'),
  windowMinimize: document.getElementById('windowMinimize'),
  windowClose: document.getElementById('windowClose'),
  appMeta: document.getElementById('appMeta')
};

function appendLog(message) {
  if (!message || !el.log) return;
  const line = `[${new Date().toLocaleTimeString()}] ${message}`;
  el.log.textContent = `${line}\n${el.log.textContent}`.slice(0, 16000);
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('tts-theme', theme);
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function setBackendStatus(kind, text) {
  el.backendStatus.className = `status status-${kind}`;
  el.backendStatus.textContent = text;
}

function setResolveStatus(kind, text) {
  el.resolveStatus.className = `status status-${kind}`;
  el.resolveStatus.textContent = text;
}

function setResultText(message) {
  const text = String(message || '');
  el.resultText.textContent = text;
  el.resultText.title = text;
}

function pathToFileUrl(filePath) {
  if (!filePath) return '';
  const normalized = filePath.replace(/\\/g, '/');
  return encodeURI(`file://${normalized.startsWith('/') ? '' : '/'}${normalized}`);
}

function formatSeconds(seconds) {
  const safeSeconds = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = Math.floor(safeSeconds % 60);
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function formatErrorDetail(detail) {
  if (!detail) return '';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg || JSON.stringify(item)).join('；');
  }
  return JSON.stringify(detail);
}

function backendHeaders(extra = {}) {
  const headers = { ...extra };
  if (state.backendToken) {
    headers.Authorization = `Bearer ${state.backendToken}`;
    headers['X-TTS-Token'] = state.backendToken;
  }
  return headers;
}

function currentProviderName() {
  if (state.activeProvider === 'voxcpm2') return 'VoxCPM2';
  if (state.activeProvider === 'mimo') return '小米 MiMo';
  return 'IndexTTS2';
}

function setBusy(isBusy) {
  state.generating = isBusy;
  el.generate.disabled = isBusy;
  el.generate.textContent = isBusy ? '生成中...' : `生成 ${currentProviderName()}`;
}

function setActiveProvider(provider) {
  state.activeProvider = provider;
  const isVox = provider === 'voxcpm2';
  const isMimo = provider === 'mimo';
  const isIndex = provider === 'indextts2';

  el.modelTabIndexTts.classList.toggle('is-active', isIndex);
  el.modelTabVoxCpm.classList.toggle('is-active', isVox);
  el.modelTabMimo.classList.toggle('is-active', isMimo);
  el.modelTabIndexTts.setAttribute('aria-selected', String(isIndex));
  el.modelTabVoxCpm.setAttribute('aria-selected', String(isVox));
  el.modelTabMimo.setAttribute('aria-selected', String(isMimo));
  el.indexTtsPanel.hidden = !isIndex;
  el.voxCpmPanel.hidden = !isVox;
  el.mimoPanel.hidden = !isMimo;
  el.indexEmotionSection.hidden = !isIndex;
  el.voxStyleSection.hidden = !isVox;
  el.mimoStyleSection.hidden = !isMimo;

  updateMimoModelUi();
  setBusy(state.generating);
  scheduleSaveSettings();
}

function updateOutputActions() {
  const hasOutput = Boolean(state.outputPath);
  el.revealOutput.disabled = !hasOutput;
  el.importToMediaPool.disabled = !hasOutput || !window.resolveAPI;
  el.insertAtPlayhead.disabled = !hasOutput || !window.resolveAPI;
}

function setCurrentOutputPath(filePath) {
  const value = String(filePath || '');
  state.outputPath = value;
  el.outputPath.textContent = value;
  el.outputPath.title = value;
  if (value) {
    el.outputPreview.src = pathToFileUrl(value);
  } else {
    el.outputPreview.removeAttribute('src');
  }
  updateOutputActions();
}

function updateCounter() {
  const count = el.text.value.trim().length;
  el.textCounter.textContent = `${count} 字`;
}

function setProgress(value, label, mode = '') {
  state.progressValue = Math.max(0, Math.min(100, value));
  el.progressWrap.hidden = false;
  el.progressWrap.classList.toggle('progress-done', mode === 'done');
  el.progressWrap.classList.toggle('progress-error', mode === 'error');
  el.progressFill.style.width = `${state.progressValue}%`;
  el.progressValue.textContent = `${Math.round(state.progressValue)}%`;
  if (label) el.progressLabel.textContent = label;
}

function stopProgressTimer() {
  if (state.progressTimer) {
    window.clearInterval(state.progressTimer);
    state.progressTimer = null;
  }
}

function startProgress() {
  stopProgressTimer();
  setProgress(6, '准备生成');
  state.progressTimer = window.setInterval(() => {
    const current = state.progressValue;
    const increment = current < 40 ? 4 : current < 70 ? 2 : current < 88 ? 1 : 0.35;
    const next = Math.min(92, current + increment);
    const label = next < 35 ? '加载模型' : next < 75 ? '生成音频' : '整理输出';
    setProgress(next, label);
  }, 900);
}

function finishProgress() {
  stopProgressTimer();
  setProgress(100, '生成完成', 'done');
}

function failProgress() {
  stopProgressTimer();
  setProgress(Math.max(state.progressValue, 18), '生成失败', 'error');
}

function openLogModal() {
  el.logModal.hidden = false;
  el.closeLog.focus();
  void appendBackendDiagnostics();
}

function closeLogModal() {
  el.logModal.hidden = true;
}

async function appendBackendDiagnostics() {
  try {
    const response = await fetch(`${state.backendUrl}/api/diagnostics`, {
      headers: backendHeaders()
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const diagnostics = await response.json();
    appendLog(`Diagnostics: ${JSON.stringify(diagnostics, null, 2)}`);
  } catch (error) {
    appendLog(`Diagnostics unavailable: ${error.message}`);
  }
}

async function choosePath(input, picker, afterPick) {
  if (!picker) return;
  const selectedPath = await picker();
  if (!selectedPath) return;
  input.value = selectedPath;
  updateInputTitle(input);
  if (afterPick) afterPick(selectedPath);
  saveSettingsSync();
}

function setValue(input, value) {
  if (!input || value === undefined || value === null) return;
  input.value = String(value);
}

function setChecked(input, value) {
  if (!input || value === undefined || value === null) return;
  input.checked = Boolean(value);
}

function getPathTitleInputs() {
  return [
    el.modelDir,
    el.indexCodeDir,
    el.voxcpmModelDir,
    el.voxcpmPython,
    el.voxcpmCodeDir,
    el.referenceAudio,
    el.emotionAudio,
    el.outputDir
  ].filter(Boolean);
}

function updateInputTitle(input) {
  if (!input) return;
  input.title = input.value.trim();
}

function updatePathInputTitles() {
  getPathTitleInputs().forEach(updateInputTitle);
}

function collectSettings() {
  return {
    version: 1,
    activeProvider: state.activeProvider,
    modelDir: el.modelDir.value.trim(),
    indexCodeDir: el.indexCodeDir.value.trim(),
    voxcpmModelDir: el.voxcpmModelDir.value.trim(),
    voxcpmPython: el.voxcpmPython.value.trim(),
    voxcpmCodeDir: el.voxcpmCodeDir.value.trim(),
    voxcpmLoadDenoiser: el.voxcpmLoadDenoiser.checked,
    voxcpmUseUltimateClone: el.voxcpmUseUltimateClone.checked,
    voxcpmCfgValue: el.voxcpmCfgValue.value,
    voxcpmInferenceTimesteps: el.voxcpmInferenceTimesteps.value,
    voxcpmStylePrompt: el.voxcpmStylePrompt.value,
    voxcpmPromptText: el.voxcpmPromptText.value,
    mimoApiKey: el.mimoApiKey.value.trim(),
    mimoBaseUrl: el.mimoBaseUrl.value.trim(),
    mimoModel: el.mimoModel.value,
    mimoVoice: el.mimoVoice.value.trim(),
    mimoTimeoutSeconds: el.mimoTimeoutSeconds.value,
    mimoStylePrompt: el.mimoStylePrompt.value,
    referenceAudio: el.referenceAudio.value.trim(),
    referenceTrack: el.referenceTrack.value,
    outputDir: el.outputDir.value.trim(),
    text: el.text.value,
    useFp16: el.useFp16.checked,
    useCudaKernel: el.useCudaKernel.checked,
    useDeepspeed: el.useDeepspeed.checked,
    emotionMode: el.emotionMode.value,
    emotionAudio: el.emotionAudio.value.trim(),
    emotionWeight: el.emotionWeight.value,
    emotionVector: getEmotionVector(),
    emotionText: el.emotionText.value,
    emotionRandom: el.emotionRandom.checked
  };
}

function applySettings(settings = {}) {
  if (!settings || typeof settings !== 'object') return;

  setValue(el.modelDir, settings.modelDir);
  setValue(el.indexCodeDir, settings.indexCodeDir);
  setValue(el.voxcpmModelDir, settings.voxcpmModelDir);
  setValue(el.voxcpmPython, settings.voxcpmPython);
  setValue(el.voxcpmCodeDir, settings.voxcpmCodeDir);
  setChecked(el.voxcpmLoadDenoiser, settings.voxcpmLoadDenoiser);
  setChecked(el.voxcpmUseUltimateClone, settings.voxcpmUseUltimateClone);
  setValue(el.voxcpmCfgValue, settings.voxcpmCfgValue);
  setValue(el.voxcpmInferenceTimesteps, settings.voxcpmInferenceTimesteps);
  setValue(el.voxcpmStylePrompt, settings.voxcpmStylePrompt);
  setValue(el.voxcpmPromptText, settings.voxcpmPromptText);
  setValue(el.mimoApiKey, settings.mimoApiKey);
  setValue(el.mimoBaseUrl, settings.mimoBaseUrl);
  setValue(el.mimoModel, settings.mimoModel);
  setValue(el.mimoVoice, settings.mimoVoice);
  setValue(el.mimoTimeoutSeconds, settings.mimoTimeoutSeconds);
  setValue(el.mimoStylePrompt, settings.mimoStylePrompt);
  setValue(el.referenceAudio, settings.referenceAudio);
  setValue(el.referenceTrack, settings.referenceTrack);
  setValue(el.outputDir, settings.outputDir);
  setValue(el.text, settings.text);
  setChecked(el.useFp16, settings.useFp16);
  setChecked(el.useCudaKernel, settings.useCudaKernel);
  setChecked(el.useDeepspeed, settings.useDeepspeed);
  setValue(el.emotionMode, settings.emotionMode);
  setValue(el.emotionAudio, settings.emotionAudio);
  setValue(el.emotionWeight, settings.emotionWeight);
  setValue(el.emotionText, settings.emotionText);
  setChecked(el.emotionRandom, settings.emotionRandom);

  if (Array.isArray(settings.emotionVector)) {
    getEmotionVectorInputs().forEach((input, index) => {
      if (settings.emotionVector[index] !== undefined) {
        input.value = String(settings.emotionVector[index]);
      }
    });
  }

  if (settings.referenceAudio) {
    el.referencePreview.src = pathToFileUrl(settings.referenceAudio);
  }
  if (settings.emotionAudio) {
    el.emotionPreview.src = pathToFileUrl(settings.emotionAudio);
  }
  updatePathInputTitles();
  if (['indextts2', 'voxcpm2', 'mimo'].includes(settings.activeProvider)) {
    setActiveProvider(settings.activeProvider);
  }
}

function clearSettingsSaveTimer() {
  if (state.settingsSaveTimer) {
    window.clearTimeout(state.settingsSaveTimer);
    state.settingsSaveTimer = null;
  }
}

async function saveSettingsNow() {
  if (!state.settingsReady || !window.ttsApp?.setSettings) return;
  try {
    await window.ttsApp.setSettings(collectSettings());
  } catch (error) {
    appendLog(`Settings save failed: ${error.message}`);
  }
}

function saveSettingsSync() {
  if (!state.settingsReady) return;
  clearSettingsSaveTimer();
  try {
    if (window.ttsApp?.setSettingsSync) {
      window.ttsApp.setSettingsSync(collectSettings());
    } else {
      void saveSettingsNow();
    }
  } catch (error) {
    appendLog(`Settings save failed: ${error.message}`);
  }
}

function scheduleSaveSettings(delayMs = 350) {
  if (!state.settingsReady || !window.ttsApp?.setSettings) return;
  const saveDelayMs = Number.isFinite(delayMs) ? delayMs : 350;
  clearSettingsSaveTimer();
  state.settingsSaveTimer = window.setTimeout(() => {
    state.settingsSaveTimer = null;
    void saveSettingsNow();
  }, saveDelayMs);
}

async function checkBackend() {
  try {
    const response = await fetch(`${state.backendUrl}/api/health`, {
      headers: backendHeaders()
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const label = data.loaded_models > 0 ? `后端已连接，缓存 ${data.loaded_models}` : '后端已连接';
    setBackendStatus('ok', label);
  } catch (_error) {
    setBackendStatus('error', '后端未连接');
  }
}

async function applyDefaultConfig() {
  if (!window.ttsApp?.getDefaultConfig) return;

  const defaults = await window.ttsApp.getDefaultConfig();
  if (defaults.modelDir && !el.modelDir.value.trim()) {
    el.modelDir.value = defaults.modelDir;
  }
  if (defaults.indexCodeDir && !el.indexCodeDir.value.trim()) {
    el.indexCodeDir.value = defaults.indexCodeDir;
  }
  if (defaults.referenceAudio && !el.referenceAudio.value.trim()) {
    el.referenceAudio.value = defaults.referenceAudio;
    el.referencePreview.src = pathToFileUrl(defaults.referenceAudio);
  }
  if (defaults.voxcpmModelDir && !el.voxcpmModelDir.value.trim()) {
    el.voxcpmModelDir.value = defaults.voxcpmModelDir;
  }
  if (defaults.voxcpmPython && !el.voxcpmPython.value.trim()) {
    el.voxcpmPython.value = defaults.voxcpmPython;
  }
  if (defaults.voxcpmCodeDir && !el.voxcpmCodeDir.value.trim()) {
    el.voxcpmCodeDir.value = defaults.voxcpmCodeDir;
  }
  if (defaults.mimoBaseUrl && !el.mimoBaseUrl.value.trim()) {
    el.mimoBaseUrl.value = defaults.mimoBaseUrl;
  }
  if (defaults.mimoModel && !el.mimoModel.value.trim()) {
    el.mimoModel.value = defaults.mimoModel;
  }
  if (defaults.mimoVoice && !el.mimoVoice.value.trim()) {
    el.mimoVoice.value = defaults.mimoVoice;
  }
  if (defaults.outputDir && !el.outputDir.value.trim()) {
    el.outputDir.value = defaults.outputDir;
  }
  updatePathInputTitles();
}

async function checkResolve(showLog = false) {
  if (!window.resolveAPI) {
    state.resolveConnected = false;
    setResolveStatus('error', 'Resolve 未接入');
    updateOutputActions();
    return null;
  }

  const status = await window.resolveAPI.getStatus();
  state.resolveConnected = Boolean(status.connected);

  if (status.connected) {
    const label = status.timelineName ? `Resolve: ${status.timelineName}` : 'Resolve 已连接';
    setResolveStatus('ok', label);
    if (showLog) appendLog(`Resolve connected: ${status.projectName || '(unnamed project)'}`);
  } else if (status.available) {
    setResolveStatus('error', 'Resolve 未连接');
    if (showLog && status.error) appendLog(`Resolve unavailable: ${status.error}`);
  } else {
    setResolveStatus('error', 'Resolve 未接入');
    if (showLog && status.error) appendLog(status.error);
  }

  updateOutputActions();
  updateSubtitleDubbingActions();
  return status;
}

function getEmotionVectorInputs() {
  return [
    el.emotionJoy,
    el.emotionAnger,
    el.emotionSadness,
    el.emotionFear,
    el.emotionDisgust,
    el.emotionDepression,
    el.emotionSurprise,
    el.emotionCalm
  ];
}

function getEmotionVector() {
  return getEmotionVectorInputs().map((input) => Number(input.value) || 0);
}

function updateEmotionWeight() {
  el.emotionWeightValue.textContent = Number(el.emotionWeight.value).toFixed(2);
}

function updateEmotionVectorSummary() {
  const total = getEmotionVector().reduce((sum, value) => sum + value, 0);
  el.emotionVectorSummary.textContent = `总和 ${total.toFixed(2)} / 1.50`;
  el.emotionVectorSummary.classList.toggle('is-invalid', total > 1.5);
}

function updateEmotionMode() {
  const mode = el.emotionMode.value;
  el.emotionAudioPanel.hidden = mode !== 'audio';
  el.emotionVectorPanel.hidden = mode !== 'vector';
  el.emotionTextPanel.hidden = mode !== 'text';
  el.emotionRandomRow.hidden = mode !== 'vector' && mode !== 'text';
}

function buildEmotionPayload() {
  if (state.activeProvider !== 'indextts2') {
    return {};
  }

  const mode = el.emotionMode.value;
  const payload = {
    emotion_mode: mode,
    emotion_random: el.emotionRandom.checked
  };

  if (mode === 'audio') {
    payload.emotion_audio_path = el.emotionAudio.value.trim();
    payload.emotion_weight = Number(el.emotionWeight.value) || 0.8;
  } else if (mode === 'vector') {
    payload.emotion_vector = getEmotionVector();
  } else if (mode === 'text') {
    payload.emotion_text = el.emotionText.value.trim() || null;
  }

  return payload;
}

function updateVoxCpmParamText() {
  el.voxcpmCfgValueText.textContent = Number(el.voxcpmCfgValue.value).toFixed(1);
  el.voxcpmTimestepsText.textContent = String(Number(el.voxcpmInferenceTimesteps.value) || 10);
}

function updateMimoParamText() {
  el.mimoTimeoutText.textContent = `${Number(el.mimoTimeoutSeconds.value) || 600}s`;
}

function isMimoPlainTtsModel() {
  const model = el.mimoModel.value || '';
  return !model.includes('voiceclone') && !model.includes('voicedesign');
}

function updateMimoModelUi() {
  const isPlainTts = isMimoPlainTtsModel();
  el.mimoVoiceField.hidden = !isPlainTts;
  el.mimoVoice.disabled = !isPlainTts || state.subtitleBatchBusy;
  el.mimoModel.disabled = state.subtitleBatchBusy;
  el.mimoStyleSection.hidden = state.activeProvider !== 'mimo' || isPlainTts;
  if (isPlainTts && !el.mimoVoice.value) {
    el.mimoVoice.value = 'mimo_default';
  }
  el.mimoVoiceHint.textContent = isPlainTts
    ? '普通 TTS 使用固定音色；字幕配音也会沿用此音色。'
    : '当前模型不使用固定音色。';
  updateSubtitleDubbingActions();
}

function setSubtitleScanStatus(text, kind = '') {
  el.subtitleScanStatus.textContent = text;
  el.subtitleScanStatus.title = text;
  el.subtitleScanStatus.classList.toggle('is-ok', kind === 'ok');
  el.subtitleScanStatus.classList.toggle('is-error', kind === 'error');
}

function getDubbableSubtitles(result = state.subtitleScanResult) {
  if (!result?.ok || !Array.isArray(result.subtitles)) return [];
  return result.subtitles.filter((subtitle) => String(subtitle.text || '').trim());
}

function updateSubtitleDubbingActions() {
  if (!el.generateSubtitleDubbing) return;

  const subtitles = getDubbableSubtitles();
  const hasScan = Boolean(state.subtitleScanResult?.ok);
  const hasInsertApi = Boolean(window.resolveAPI?.insertAudioAtFrame);
  const canGenerate = !state.subtitleBatchBusy
    && state.activeProvider === 'mimo'
    && isMimoPlainTtsModel()
    && hasScan
    && subtitles.length > 0
    && hasInsertApi;

  el.generateSubtitleDubbing.disabled = !canGenerate;
  if (state.subtitleBatchBusy) {
    el.generateSubtitleDubbing.title = '字幕配音正在生成。';
  } else if (!hasInsertApi) {
    el.generateSubtitleDubbing.title = '指定帧插入接口不可用，请重启 Resolve 后重新打开插件。';
  } else if (!hasScan) {
    el.generateSubtitleDubbing.title = '请先扫描字幕轨。';
  } else if (!subtitles.length) {
    el.generateSubtitleDubbing.title = '扫描结果里没有可配音的字幕文本。';
  } else if (!isMimoPlainTtsModel()) {
    el.generateSubtitleDubbing.title = '字幕批量配音请切换到普通 TTS 模型。';
  } else {
    el.generateSubtitleDubbing.title = '按字幕文本逐条生成，并插入到 MiMo Dubbing 音轨。';
  }
}

function setSubtitleBatchBusy(isBusy) {
  state.subtitleBatchBusy = isBusy;
  el.scanSubtitleTrack.disabled = isBusy;
  el.generateSubtitleDubbing.textContent = isBusy ? '生成中...' : '按字幕生成配音';
  [
    el.mimoApiKey,
    el.mimoBaseUrl,
    el.mimoTimeoutSeconds,
    el.mimoStylePrompt
  ].forEach((input) => {
    input.disabled = isBusy;
  });
  updateMimoModelUi();
  updateSubtitleDubbingActions();
}

function setSubtitleItemStatus(subtitleIndex, kind, text, title = '') {
  const item = Array.from(el.subtitlePreviewList.querySelectorAll('.subtitle-preview-item'))
    .find((node) => node.dataset.subtitleIndex === String(subtitleIndex));
  if (!item) return;

  item.classList.remove('is-generating', 'is-inserted', 'is-failed', 'is-warning');
  if (kind) {
    item.classList.add(`is-${kind}`);
  }

  const badge = item.querySelector('.subtitle-preview-state');
  if (badge) {
    badge.textContent = text;
    badge.title = title || text;
  }
  item.title = title || '';
}

function buildSubtitleOutputName(subtitle) {
  const index = String(Number(subtitle.index) || 0).padStart(4, '0');
  const startFrame = Math.max(0, Math.floor(Number(subtitle.startFrame) || 0));
  return `mimo_subtitle_${index}_${startFrame}`;
}

function validateSubtitleDubbing(subtitles) {
  if (state.activeProvider !== 'mimo') return '请先切换到小米 MiMo。';
  if (!isMimoPlainTtsModel()) return '字幕批量配音请使用普通 TTS 模型。';
  if (!window.resolveAPI?.insertAudioAtFrame) return '当前插件缺少指定帧插入接口，请重启 Resolve 后重新打开插件。';
  if (!subtitles.length) return '请先扫描字幕轨，并确认至少有一条字幕文本。';
  return '';
}

async function readJsonBody(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (_error) {
    return { detail: text };
  }
}

function getInsertedDurationSeconds(insertResult, subtitleFps) {
  const durationSeconds = Number(insertResult.durationSeconds);
  if (Number.isFinite(durationSeconds) && durationSeconds > 0) return durationSeconds;

  const durationFrames = Number(insertResult.durationFrames);
  const fps = Number(subtitleFps);
  if (Number.isFinite(durationFrames) && durationFrames > 0 && Number.isFinite(fps) && fps > 0) {
    return durationFrames / fps;
  }

  return 0;
}

function formatSubtitleDuration(seconds) {
  const value = Number(seconds) || 0;
  return `${value.toFixed(value >= 10 ? 1 : 2)}s`;
}

function renderSubtitlePreview(result) {
  state.subtitleScanResult = result || null;
  el.subtitlePreviewList.replaceChildren();

  if (!result?.ok) {
    const empty = document.createElement('div');
    empty.className = 'subtitle-preview-empty';
    empty.textContent = result?.error || '未读取到字幕轨。';
    el.subtitlePreviewList.appendChild(empty);
    updateSubtitleDubbingActions();
    return;
  }

  if (!result.subtitles?.length) {
    const empty = document.createElement('div');
    empty.className = 'subtitle-preview-empty';
    empty.textContent = result.trackCount > 0 ? '字幕轨为空。' : '当前时间线没有字幕轨。';
    el.subtitlePreviewList.appendChild(empty);
    updateSubtitleDubbingActions();
    return;
  }

  const fragment = document.createDocumentFragment();
  result.subtitles.slice(0, 40).forEach((subtitle) => {
    const item = document.createElement('article');
    item.className = 'subtitle-preview-item';
    item.dataset.subtitleIndex = String(subtitle.index);

    const meta = document.createElement('div');
    meta.className = 'subtitle-preview-meta';

    const timing = document.createElement('span');
    timing.className = 'subtitle-preview-timing';
    timing.textContent = `#${subtitle.index} · S${subtitle.trackIndex} · ${subtitle.startTimecode} - ${subtitle.endTimecode} · ${formatSubtitleDuration(subtitle.durationSeconds)}`;

    const status = document.createElement('span');
    status.className = 'subtitle-preview-state';
    status.textContent = subtitle.text ? '待生成' : '无文本';
    status.title = status.textContent;

    meta.append(timing, status);

    const text = document.createElement('p');
    text.className = 'subtitle-preview-text';
    text.textContent = subtitle.text || '未能读取字幕文本';
    text.title = subtitle.text || '未能读取字幕文本';

    if (!subtitle.text) {
      item.classList.add('is-missing-text');
    }

    item.append(meta, text);
    fragment.appendChild(item);
  });

  if (result.subtitles.length > 40) {
    const more = document.createElement('div');
    more.className = 'subtitle-preview-empty';
    more.textContent = `还有 ${result.subtitles.length - 40} 条未显示，后续批量生成会处理完整列表。`;
    fragment.appendChild(more);
  }

  el.subtitlePreviewList.appendChild(fragment);
  updateSubtitleDubbingActions();
}

async function scanSubtitleTrack() {
  if (!window.resolveAPI?.scanSubtitleTrack) {
    setSubtitleScanStatus('当前窗口没有字幕扫描接口', 'error');
    renderSubtitlePreview({ ok: false, error: '请从 Resolve 的 Workflow Integration 面板打开插件。' });
    return;
  }

  el.scanSubtitleTrack.disabled = true;
  setSubtitleScanStatus('扫描中...');
  try {
    const result = await window.resolveAPI.scanSubtitleTrack();
    renderSubtitlePreview(result);
    if (!result.ok) {
      setSubtitleScanStatus('扫描失败', 'error');
      appendLog(`Subtitle scan failed: ${result.error}`);
      return;
    }

    const missingText = result.noTextCount ? `，${result.noTextCount} 条无文本` : '';
    setSubtitleScanStatus(`读取 ${result.count} 条${missingText}`, result.noTextCount ? 'error' : 'ok');
    appendLog(`Subtitle scan: tracks=${result.trackCount}, subtitles=${result.count}, noText=${result.noTextCount}`);
  } catch (error) {
    setSubtitleScanStatus('扫描失败', 'error');
    renderSubtitlePreview({ ok: false, error: error.message });
    appendLog(`Subtitle scan failed: ${error.message}`);
  } finally {
    el.scanSubtitleTrack.disabled = state.subtitleBatchBusy;
    updateSubtitleDubbingActions();
  }
}

function validateForm() {
  if (!el.text.value.trim()) return '请输入要生成的配音文本。';

  if (state.activeProvider === 'indextts2') {
    if (!el.modelDir.value.trim()) return '请选择包含 config.yaml 的 IndexTTS2 模型目录。';
    if (!el.referenceAudio.value.trim()) return 'IndexTTS2 需要参考音频。请选择音频、从 Resolve 提取，或用麦克风录入。';

    const emotionMode = el.emotionMode.value;
    if (emotionMode === 'audio' && !el.emotionAudio.value.trim()) {
      return '情绪控制选择了参考音频模式，请选择情绪参考音频。';
    }
    if (emotionMode === 'vector') {
      const total = getEmotionVector().reduce((sum, value) => sum + value, 0);
      if (total > 1.5) return '情绪向量总和不能超过 1.50。';
    }
  }

  if (state.activeProvider === 'voxcpm2') {
    if (el.voxcpmUseUltimateClone.checked && !el.referenceAudio.value.trim()) {
      return 'VoxCPM2 高相似度克隆需要参考音频。';
    }
    if (el.voxcpmUseUltimateClone.checked && !el.voxcpmPromptText.value.trim()) {
      return 'VoxCPM2 高相似度克隆需要填写参考音频文本。';
    }
  }

  if (state.activeProvider === 'mimo') {
    const model = el.mimoModel.value;
    if (model.includes('voiceclone') && !el.referenceAudio.value.trim()) {
      return '小米 MiMo 声音克隆需要参考音频。请选择音频、从 Resolve 提取，或用麦克风录入。';
    }
    if (model.includes('voicedesign') && !el.mimoStylePrompt.value.trim()) {
      return '小米 MiMo 音色设计需要填写风格提示。';
    }
  }

  return '';
}

function describeReferenceSource(result) {
  if (result.source === 'playhead-track') {
    return `播放头所在 A${result.trackIndex}`;
  }
  if (result.source === 'playhead') {
    return '播放头所在片段';
  }
  return '选中片段';
}

function getSupportedRecordingMimeType() {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4'
  ];

  if (!window.MediaRecorder?.isTypeSupported) return '';
  return candidates.find((candidate) => window.MediaRecorder.isTypeSupported(candidate)) || '';
}

function stopMicTracks() {
  if (state.micStream) {
    state.micStream.getTracks().forEach((track) => track.stop());
    state.micStream = null;
  }
}

function stopMicTimer() {
  if (state.micTimer) {
    window.clearInterval(state.micTimer);
    state.micTimer = null;
  }
}

function setMicRecordingUi(isRecording) {
  el.startMicRecord.disabled = isRecording;
  el.stopMicRecord.disabled = !isRecording;
}

function updateMicTimerLabel() {
  const elapsed = (Date.now() - state.micStartedAt) / 1000;
  el.micRecordStatus.textContent = `录音中 ${formatSeconds(elapsed)}`;
}

async function startMicRecording() {
  if (!window.ttsApp?.saveRecordedAudio) {
    el.micRecordStatus.textContent = '当前窗口不支持保存麦克风录音。';
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    el.micRecordStatus.textContent = '当前 Electron 环境不支持麦克风录音。';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    const mimeType = getSupportedRecordingMimeType();
    const options = mimeType ? { mimeType } : undefined;
    const recorder = new MediaRecorder(stream, options);

    state.micStream = stream;
    state.micRecorder = recorder;
    state.micChunks = [];
    state.micMimeType = recorder.mimeType || mimeType || 'audio/webm';
    state.micStartedAt = Date.now();

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data && event.data.size > 0) {
        state.micChunks.push(event.data);
      }
    });
    recorder.addEventListener('error', (event) => {
      appendLog(`Microphone recorder error: ${event.error?.message || 'unknown error'}`);
    });

    recorder.start();
    setMicRecordingUi(true);
    updateMicTimerLabel();
    state.micTimer = window.setInterval(updateMicTimerLabel, 500);
  } catch (error) {
    stopMicTracks();
    setMicRecordingUi(false);
    el.micRecordStatus.textContent = `麦克风启动失败：${error.message}`;
    appendLog(`Microphone start failed: ${error.message}`);
  }
}

async function stopMicRecording() {
  const recorder = state.micRecorder;
  if (!recorder || recorder.state === 'inactive') return;

  el.stopMicRecord.disabled = true;
  el.micRecordStatus.textContent = '正在保存录音...';

  try {
    const stopped = new Promise((resolve) => {
      recorder.addEventListener('stop', resolve, { once: true });
    });
    recorder.stop();
    await stopped;

    stopMicTimer();
    stopMicTracks();
    state.micRecorder = null;

    const duration = (Date.now() - state.micStartedAt) / 1000;
    if (duration < 1) {
      throw new Error('录音时间太短，请至少录制 3 秒左右的人声。');
    }

    const blob = new Blob(state.micChunks, { type: state.micMimeType });
    const audioData = await blob.arrayBuffer();
    const result = await window.ttsApp.saveRecordedAudio({
      audioData,
      mimeType: blob.type || state.micMimeType
    });
    if (!result.ok) {
      throw new Error(result.error || '录音保存失败。');
    }

    el.referenceAudio.value = result.outputPath;
    el.referencePreview.src = pathToFileUrl(result.outputPath);
    scheduleSaveSettings();
    const peak = Number(result.maxVolumeDb);
    const peakText = Number.isFinite(peak) ? `，峰值 ${peak.toFixed(1)} dB` : '';
    el.micRecordStatus.textContent = `已保存 ${Number(result.durationSeconds).toFixed(1)}s 录音${peakText}`;
    setResultText('麦克风录音已设为参考音频。');
    appendLog(`Microphone reference saved: ${result.outputPath}`);
  } catch (error) {
    el.micRecordStatus.textContent = `录音失败：${error.message}`;
    appendLog(`Microphone save failed: ${error.message}`);
  } finally {
    state.micChunks = [];
    setMicRecordingUi(false);
  }
}

async function extractReferenceAudio() {
  if (!window.resolveAPI?.extractReferenceAudio) {
    setResultText('当前窗口没有 Resolve 时间线接口。请从 Resolve 的 Workflow Integration 面板打开插件。');
    return;
  }

  el.extractReference.disabled = true;
  setResultText('正在从 Resolve 时间线提取参考音频...');

  try {
    const referenceTrackIndex = Number(el.referenceTrack.value) || 0;
    const result = await window.resolveAPI.extractReferenceAudio({ referenceTrackIndex });
    if (!result.ok) {
      throw new Error(result.error || 'Resolve 未返回参考音频。');
    }

    el.referenceAudio.value = result.outputPath;
    el.referencePreview.src = pathToFileUrl(result.outputPath);
    scheduleSaveSettings();

    const sourceText = describeReferenceSource(result);
    const duration = Number(result.durationSeconds);
    const peak = Number(result.maxVolumeDb);
    const durationText = Number.isFinite(duration) ? `${duration.toFixed(1)}s` : '未知时长';
    const peakText = Number.isFinite(peak) ? `，峰值 ${peak.toFixed(1)} dB` : '';
    const methodText = result.extractionMethod === 'timeline-export' ? '时间线导出' : '源文件提取';
    setResultText(`已通过${methodText}提取 ${sourceText} 作为参考音频，来自 A${result.trackIndex}，时长 ${durationText}${peakText}。`);

    appendLog(`Resolve reference extracted: ${result.outputPath}`);
    if (result.extractionMethod) appendLog(`Reference extraction method: ${result.extractionMethod}`);
    if (result.sourceFile) appendLog(`Reference source: ${result.sourceFile}`);
    if (result.sourceLabel) appendLog(`Reference source type: ${result.sourceLabel}`);
    await checkResolve(false);
  } catch (error) {
    const message = error.message || '';
    if (message.includes('No handler registered')) {
      setResultText('提取参考音频失败：Resolve 仍在运行旧插件进程。请关闭插件窗口并重启 DaVinci Resolve 后再打开本插件。');
    } else if (message.includes('Multiple audio items under the playhead')) {
      setResultText('提取参考音频失败：播放头下有多条音频。请先选中目标音频片段，或在参考音轨里指定 A1/A2/A3 后再提取。');
    } else if (message.includes('almost silent') || message.includes('接近静音')) {
      setResultText('提取参考音频失败：提取结果接近静音。请确认选中的是有人声的音频片段，或把播放头放在人声处后重试。');
    } else {
      setResultText(`提取参考音频失败：${message}`);
    }
    appendLog(`Resolve reference failed: ${message}`);
    await checkResolve(true);
  } finally {
    el.extractReference.disabled = false;
  }
}

function buildIndexPayload() {
  return {
    provider: 'indextts2',
    model_dir: el.modelDir.value.trim(),
    indextts_code_dir: el.indexCodeDir.value.trim() || null,
    reference_audio_path: el.referenceAudio.value.trim(),
    output_dir: el.outputDir.value.trim() || null,
    text: el.text.value.trim(),
    ...buildEmotionPayload(),
    use_fp16: el.useFp16.checked,
    use_cuda_kernel: el.useCudaKernel.checked,
    use_deepspeed: el.useDeepspeed.checked,
    verbose: true
  };
}

function buildVoxCpmPayload() {
  return {
    provider: 'voxcpm2',
    model_dir: el.voxcpmModelDir.value.trim() || 'openbmb/VoxCPM2',
    reference_audio_path: el.referenceAudio.value.trim() || null,
    output_dir: el.outputDir.value.trim() || null,
    text: el.text.value.trim(),
    voxcpm_python: el.voxcpmPython.value.trim() || null,
    voxcpm_code_dir: el.voxcpmCodeDir.value.trim() || null,
    voxcpm_style_prompt: el.voxcpmStylePrompt.value.trim() || null,
    voxcpm_prompt_text: el.voxcpmPromptText.value.trim() || null,
    voxcpm_use_ultimate_clone: el.voxcpmUseUltimateClone.checked,
    voxcpm_cfg_value: Number(el.voxcpmCfgValue.value) || 2,
    voxcpm_inference_timesteps: Number(el.voxcpmInferenceTimesteps.value) || 10,
    voxcpm_load_denoiser: el.voxcpmLoadDenoiser.checked,
    verbose: true
  };
}

function buildMimoPayload(overrides = {}) {
  return {
    provider: 'mimo',
    model_dir: '',
    reference_audio_path: el.referenceAudio.value.trim() || null,
    output_dir: el.outputDir.value.trim() || null,
    text: el.text.value.trim(),
    mimo_api_key: el.mimoApiKey.value.trim() || null,
    mimo_base_url: el.mimoBaseUrl.value.trim() || 'https://api.xiaomimimo.com/v1',
    mimo_model: el.mimoModel.value,
    mimo_voice: el.mimoVoice.value.trim() || null,
    mimo_style_prompt: el.mimoStylePrompt.value.trim() || null,
    mimo_audio_format: 'wav',
    mimo_timeout_seconds: Number(el.mimoTimeoutSeconds.value) || 600,
    verbose: true,
    ...overrides
  };
}

function buildPayload() {
  if (state.activeProvider === 'voxcpm2') return buildVoxCpmPayload();
  if (state.activeProvider === 'mimo') return buildMimoPayload();
  return buildIndexPayload();
}

async function generate() {
  const validationError = validateForm();
  if (validationError) {
    setResultText(validationError);
    return;
  }

  setBusy(true);
  startProgress();
  setResultText(`正在用 ${currentProviderName()} 生成音频，首次运行会比较慢。`);
  setCurrentOutputPath('');

  try {
    const response = await fetch(`${state.backendUrl}/api/clone`, {
      method: 'POST',
      headers: backendHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(buildPayload())
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(formatErrorDetail(data.detail) || `HTTP ${response.status}`);
    }

    setCurrentOutputPath(data.output_path);
    finishProgress();
    const cacheText = data.cached_model ? '模型来自缓存' : '模型已加载';
    setResultText(`生成完成，用时 ${data.elapsed_seconds}s，${cacheText}。`);
    await checkBackend();
    await checkResolve(false);
  } catch (error) {
    failProgress();
    setResultText(`生成失败：${error.message}`);
    appendLog(`Generate failed: ${error.message}`);
    await checkBackend();
  } finally {
    setBusy(false);
  }
}

async function generateSubtitleDubbing() {
  const subtitles = getDubbableSubtitles();
  const validationError = validateSubtitleDubbing(subtitles);
  if (validationError) {
    setSubtitleScanStatus(validationError, 'error');
    setResultText(validationError);
    return;
  }

  const total = subtitles.length;
  const skipped = Math.max(0, (state.subtitleScanResult?.subtitles?.length || 0) - total);
  let successCount = 0;
  let failureCount = 0;
  let warningCount = 0;
  let lastOutputPath = '';

  setBusy(true);
  setSubtitleBatchBusy(true);
  stopProgressTimer();
  setProgress(0, '字幕配音');
  setResultText(`正在按字幕生成配音 0/${total}。`);
  setSubtitleScanStatus(`生成 0/${total}`);

  try {
    for (let index = 0; index < subtitles.length; index += 1) {
      const subtitle = subtitles[index];
      const ordinal = index + 1;
      const progressText = `${ordinal}/${total}`;
      const subtitleText = String(subtitle.text || '').trim();

      setSubtitleScanStatus(`生成 ${progressText}`);
      setSubtitleItemStatus(subtitle.index, 'generating', '生成中');
      setResultText(`正在生成字幕配音 ${progressText}。`);

      try {
        const response = await fetch(`${state.backendUrl}/api/clone`, {
          method: 'POST',
          headers: backendHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(buildMimoPayload({
            text: subtitleText,
            output_name: buildSubtitleOutputName(subtitle)
          }))
        });
        const data = await readJsonBody(response);
        if (!response.ok) {
          throw new Error(formatErrorDetail(data.detail) || `HTTP ${response.status}`);
        }
        if (!data.output_path) {
          throw new Error('后端没有返回输出文件路径。');
        }

        setSubtitleItemStatus(subtitle.index, 'generating', '插入中');
        const insertResult = await window.resolveAPI.insertAudioAtFrame({
          filePath: data.output_path,
          recordFrame: subtitle.startFrame,
          trackName: 'MiMo Dubbing'
        });
        if (!insertResult?.ok) {
          throw new Error(`插入失败：${insertResult?.error || 'Resolve 未返回插入结果。'}`);
        }

        successCount += 1;
        lastOutputPath = data.output_path;
        setCurrentOutputPath(lastOutputPath);

        const insertedSeconds = getInsertedDurationSeconds(insertResult, state.subtitleScanResult?.fps);
        const subtitleSeconds = Number(subtitle.durationSeconds) || 0;
        if (insertedSeconds > 0 && subtitleSeconds > 0 && insertedSeconds > subtitleSeconds + 0.35) {
          warningCount += 1;
          setSubtitleItemStatus(
            subtitle.index,
            'warning',
            `A${insertResult.trackIndex} 偏长`,
            `已插入 A${insertResult.trackIndex}，生成音频 ${insertedSeconds.toFixed(2)}s，字幕 ${subtitleSeconds.toFixed(2)}s。`
          );
        } else {
          setSubtitleItemStatus(subtitle.index, 'inserted', `A${insertResult.trackIndex} 已插入`);
        }

        appendLog(`Subtitle dubbing #${subtitle.index}: ${data.output_path} -> A${insertResult.trackIndex}@${insertResult.recordFrame}`);
      } catch (error) {
        failureCount += 1;
        setSubtitleItemStatus(subtitle.index, 'failed', '失败', error.message);
        appendLog(`Subtitle dubbing #${subtitle.index} failed: ${error.message}`);
      }

      const progressValue = Math.round((ordinal / total) * 100);
      setProgress(progressValue, '字幕配音');
    }

    const skippedText = skipped ? `，跳过 ${skipped} 条无文本` : '';
    const warningText = warningCount ? `，${warningCount} 条偏长` : '';
    const summary = `字幕配音完成：成功 ${successCount}/${total}，失败 ${failureCount}${warningText}${skippedText}。`;
    setSubtitleScanStatus(`完成 ${successCount}/${total}，失败 ${failureCount}`, failureCount ? 'error' : 'ok');
    setResultText(summary);
    setProgress(100, failureCount ? '字幕配音部分失败' : '字幕配音完成', failureCount ? 'error' : 'done');
    await checkBackend();
    await checkResolve(false);
  } finally {
    setBusy(false);
    setSubtitleBatchBusy(false);
    if (lastOutputPath) {
      setCurrentOutputPath(lastOutputPath);
    }
  }
}

async function importToMediaPool() {
  if (!state.outputPath || !window.resolveAPI?.importMedia) return;
  setResultText('正在导入 Resolve 媒体池...');
  const result = await window.resolveAPI.importMedia(state.outputPath);
  if (result.ok) {
    setResultText(`已导入 Resolve 媒体池：${result.count} 个媒体项。`);
    await checkResolve(false);
  } else {
    setResultText(`导入媒体池失败：${result.error}`);
    appendLog(`Resolve import failed: ${result.error}`);
    await checkResolve(true);
  }
}

async function insertAtEmptyTrack() {
  if (!state.outputPath || !window.resolveAPI?.insertAudioAtEmptyTrack) return;
  setResultText('正在插入 Resolve 播放头处的空白音轨...');
  const result = await window.resolveAPI.insertAudioAtEmptyTrack(state.outputPath);
  if (result.ok) {
    const created = result.createdTrack ? '，已自动新建音轨' : '';
    setResultText(`已插入 A${result.trackIndex}${created}，未覆盖现有音频。`);
    await checkResolve(false);
  } else {
    setResultText(`插入空白音轨失败：${result.error}`);
    appendLog(`Resolve insert failed: ${result.error}`);
    await checkResolve(true);
  }
}

async function init() {
  let savedSettings = {};

  if (window.ttsApp?.getBackendConfig) {
    const config = await window.ttsApp.getBackendConfig();
    state.backendConfig = config;
    state.backendUrl = config?.url || state.backendUrl;
    state.backendToken = config?.token || '';
    if (config?.appInfo && el.appMeta) {
      el.appMeta.textContent = `v${config.appInfo.version} · ${config.appInfo.author || config.appInfo.name}`;
    }
    if (config?.outputDir && !el.outputDir.value.trim()) {
      el.outputDir.value = config.outputDir;
    }
  } else if (window.ttsApp?.getBackendUrl) {
    state.backendUrl = await window.ttsApp.getBackendUrl();
  }
  if (!el.appMeta?.textContent && window.ttsApp?.getAppInfo) {
    const appInfo = await window.ttsApp.getAppInfo();
    el.appMeta.textContent = `v${appInfo.version} · ${appInfo.author || appInfo.name}`;
  }
  if (window.ttsApp?.onBackendLog) {
    window.ttsApp.onBackendLog(appendLog);
  }
  if (window.ttsApp?.getSettings) {
    try {
      savedSettings = await window.ttsApp.getSettings();
      appendLog('Local settings loaded.');
    } catch (error) {
      appendLog(`Settings load failed: ${error.message}`);
    }
  }

  await applyDefaultConfig();
  applySettings(savedSettings);

  el.modelTabIndexTts.addEventListener('click', () => setActiveProvider('indextts2'));
  el.modelTabVoxCpm.addEventListener('click', () => setActiveProvider('voxcpm2'));
  el.modelTabMimo.addEventListener('click', () => setActiveProvider('mimo'));

  document.getElementById('pickModelDir').addEventListener('click', () => {
    choosePath(el.modelDir, window.ttsApp?.pickModelDir);
  });
  document.getElementById('pickIndexCodeDir').addEventListener('click', () => {
    choosePath(el.indexCodeDir, window.ttsApp?.pickIndexCodeDir);
  });
  document.getElementById('pickVoxCpmModelDir').addEventListener('click', () => {
    choosePath(el.voxcpmModelDir, window.ttsApp?.pickModelDir);
  });
  document.getElementById('pickVoxCpmPython').addEventListener('click', () => {
    choosePath(el.voxcpmPython, window.ttsApp?.pickPythonFile);
  });
  document.getElementById('pickVoxCpmCodeDir').addEventListener('click', () => {
    choosePath(el.voxcpmCodeDir, window.ttsApp?.pickIndexCodeDir);
  });
  document.getElementById('pickOutputDir').addEventListener('click', () => {
    choosePath(el.outputDir, window.ttsApp?.pickOutputDir);
  });
  document.getElementById('pickAudio').addEventListener('click', () => {
    choosePath(el.referenceAudio, window.ttsApp?.pickAudioFile, (filePath) => {
      el.referencePreview.src = pathToFileUrl(filePath);
    });
  });
  el.pickEmotionAudio.addEventListener('click', () => {
    choosePath(el.emotionAudio, window.ttsApp?.pickAudioFile, (filePath) => {
      el.emotionPreview.src = pathToFileUrl(filePath);
    });
  });

  el.extractReference.addEventListener('click', extractReferenceAudio);
  el.startMicRecord.addEventListener('click', startMicRecording);
  el.stopMicRecord.addEventListener('click', stopMicRecording);
  el.referenceAudio.addEventListener('change', () => {
    updateInputTitle(el.referenceAudio);
    el.referencePreview.src = pathToFileUrl(el.referenceAudio.value.trim());
    saveSettingsSync();
  });
  el.emotionAudio.addEventListener('change', () => {
    updateInputTitle(el.emotionAudio);
    el.emotionPreview.src = pathToFileUrl(el.emotionAudio.value.trim());
    saveSettingsSync();
  });
  el.emotionMode.addEventListener('change', updateEmotionMode);
  el.emotionWeight.addEventListener('input', updateEmotionWeight);
  getEmotionVectorInputs().forEach((input) => {
    input.addEventListener('input', updateEmotionVectorSummary);
  });
  el.resetEmotionVector.addEventListener('click', () => {
    getEmotionVectorInputs().forEach((input) => {
      input.value = '0';
    });
    updateEmotionVectorSummary();
    scheduleSaveSettings();
  });
  el.voxcpmCfgValue.addEventListener('input', updateVoxCpmParamText);
  el.voxcpmInferenceTimesteps.addEventListener('input', updateVoxCpmParamText);
  el.mimoModel.addEventListener('change', updateMimoModelUi);
  el.mimoTimeoutSeconds.addEventListener('input', updateMimoParamText);
  el.text.addEventListener('input', updateCounter);
  el.generate.addEventListener('click', generate);
  el.checkResolve.addEventListener('click', () => checkResolve(true));
  el.scanSubtitleTrack.addEventListener('click', scanSubtitleTrack);
  el.generateSubtitleDubbing.addEventListener('click', generateSubtitleDubbing);
  el.importToMediaPool.addEventListener('click', importToMediaPool);
  el.insertAtPlayhead.addEventListener('click', insertAtEmptyTrack);
  el.revealOutput.addEventListener('click', () => {
    if (state.outputPath && window.ttsApp?.revealFile) window.ttsApp.revealFile(state.outputPath);
  });
  el.openLog.addEventListener('click', openLogModal);
  el.closeLog.addEventListener('click', closeLogModal);
  el.windowMinimize.addEventListener('click', () => {
    if (window.ttsApp?.minimizeWindow) window.ttsApp.minimizeWindow();
  });
  el.windowClose.addEventListener('click', () => {
    if (window.ttsApp?.closeWindow) window.ttsApp.closeWindow();
  });
  el.logModal.addEventListener('click', (event) => {
    if (event.target === el.logModal) closeLogModal();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !el.logModal.hidden) closeLogModal();
  });

  [
    el.modelDir,
    el.indexCodeDir,
    el.voxcpmModelDir,
    el.voxcpmPython,
    el.voxcpmCodeDir,
    el.voxcpmStylePrompt,
    el.voxcpmPromptText,
    el.mimoApiKey,
    el.mimoBaseUrl,
    el.mimoModel,
    el.mimoVoice,
    el.mimoTimeoutSeconds,
    el.mimoStylePrompt,
    el.referenceAudio,
    el.emotionAudio,
    el.referenceTrack,
    el.outputDir,
    el.text,
    el.useFp16,
    el.useCudaKernel,
    el.useDeepspeed,
    el.voxcpmLoadDenoiser,
    el.voxcpmUseUltimateClone,
    el.voxcpmCfgValue,
    el.voxcpmInferenceTimesteps,
    el.emotionMode,
    el.emotionWeight,
    el.emotionText,
    el.emotionRandom,
    ...getEmotionVectorInputs()
  ].forEach((input) => {
    input.addEventListener('input', scheduleSaveSettings);
    input.addEventListener('change', scheduleSaveSettings);
  });

  [
    el.modelDir,
    el.indexCodeDir,
    el.voxcpmModelDir,
    el.voxcpmPython,
    el.voxcpmCodeDir,
    el.mimoApiKey,
    el.mimoBaseUrl,
    el.mimoModel,
    el.mimoVoice,
    el.referenceAudio,
    el.outputDir
  ].forEach((input) => {
    input.addEventListener('input', () => {
      updateInputTitle(input);
      scheduleSaveSettings(150);
    });
    input.addEventListener('blur', saveSettingsSync);
    input.addEventListener('change', saveSettingsSync);
  });

  setActiveProvider(state.activeProvider || 'indextts2');
  updateCounter();
  updateOutputActions();
  updateEmotionMode();
  updateEmotionWeight();
  updateEmotionVectorSummary();
  updateVoxCpmParamText();
  updateMimoParamText();
  updateMimoModelUi();
  setMicRecordingUi(false);
  applyTheme(state.theme);
  document.querySelector('.brand-mark').addEventListener('click', toggleTheme);
  state.settingsReady = true;
  await saveSettingsNow();
  await checkBackend();
  await checkResolve(false);
  window.setInterval(checkBackend, 5000);
  window.setInterval(() => checkResolve(false), 8000);
  window.__ttsAppReady = true;
}

window.addEventListener('beforeunload', () => {
  saveSettingsSync();
  stopProgressTimer();
  stopMicTimer();
  stopMicTracks();
  if (window.resolveAPI) {
    window.resolveAPI.cleanup();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    saveSettingsSync();
  }
});

init();
