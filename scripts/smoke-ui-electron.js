const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');

const root = path.join(__dirname, '..');
const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'app-config.json'), 'utf8'));
const outputDir = path.join(root, 'outputs');
const width = Number(process.env.UI_SMOKE_WIDTH) || 1400;
const height = Number(process.env.UI_SMOKE_HEIGHT) || 1000;
const scenario = process.env.UI_SMOKE_SCENARIO || 'idle';
const screenshotPath = path.join(outputDir, `ui-smoke-${scenario}-${width}x${height}.png`);
const smokeUserDataDir = path.join(outputDir, '.smoke-user-data', `${scenario}-${width}x${height}-${process.pid}`);

fs.mkdirSync(smokeUserDataDir, { recursive: true });
app.setPath('userData', smokeUserDataDir);
app.commandLine.appendSwitch('disk-cache-dir', path.join(smokeUserDataDir, 'cache'));

function writeSmokeWav(filePath, durationSeconds = 0.8) {
  const sampleRate = 24000;
  const channels = 2;
  const bitsPerSample = 16;
  const sampleCount = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const dataSize = sampleCount * channels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(channels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function safeSmokeOutputName(rawName) {
  const stem = String(rawName || `smoke_mimo_${Date.now()}`)
    .replace(/[^\w.-]+/g, '_')
    .replace(/^\.+|\.+$/g, '')
    || `smoke_mimo_${Date.now()}`;
  return `${stem}.wav`;
}

function startSmokeBackend() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      if (request.url === '/api/health') {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ ok: true, version: appConfig.version, loaded_models: 0 }));
        return;
      }

      if (request.url === '/api/diagnostics') {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ ok: true, version: appConfig.version, smoke: true }));
        return;
      }

      if (request.method === 'POST' && request.url === '/api/clone') {
        let body = '';
        request.setEncoding('utf8');
        request.on('data', (chunk) => {
          body += chunk;
        });
        request.on('end', () => {
          let payload = {};
          try {
            payload = body ? JSON.parse(body) : {};
          } catch (_error) {
            payload = {};
          }
          const targetDir = typeof payload.output_dir === 'string' && payload.output_dir
            ? payload.output_dir
            : outputDir;
          const outputPath = path.join(targetDir, safeSmokeOutputName(payload.output_name));
          writeSmokeWav(outputPath);
          response.writeHead(200, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({
            ok: true,
            output_path: outputPath,
            elapsed_seconds: 0.01,
            cached_model: true
          }));
        });
        return;
      }

      response.writeHead(404, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ detail: 'Not found' }));
    });

    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}`
      });
    });
  });
}

function registerStubHandlers(backendUrl) {
  const appInfo = {
    id: appConfig.pluginId,
    name: appConfig.name,
    version: appConfig.version,
    author: appConfig.author,
    description: appConfig.description
  };

  ipcMain.handle('get-backend-config', () => ({
    appInfo,
    url: backendUrl,
    token: '',
    dataDir: outputDir,
    outputDir,
    recordingsDir: outputDir,
    referencesDir: outputDir,
    external: true
  }));
  ipcMain.handle('get-app-info', () => appInfo);
  ipcMain.handle('get-default-config', () => ({
    modelDir: '',
    indexCodeDir: '',
    referenceAudio: '',
    voxcpmModelDir: appConfig.defaults?.voxcpm2Model || 'openbmb/VoxCPM2',
    voxcpmPython: '',
    voxcpmCodeDir: '',
    mimoBaseUrl: appConfig.defaults?.mimoBaseUrl || 'https://api.xiaomimimo.com/v1',
    mimoModel: appConfig.defaults?.mimoModel || 'mimo-v2.5-tts-voiceclone',
    mimoVoice: '',
    outputDir
  }));
  ipcMain.handle('settings:get', () => ({}));
  ipcMain.handle('settings:set', () => ({ ok: true }));
  ipcMain.on('settings:set-sync', (event) => {
    event.returnValue = { ok: true };
  });
  ipcMain.handle('resolve:get-status', () => ({
    available: false,
    connected: false,
    error: 'Smoke test stub.'
  }));
  ipcMain.handle('resolve:scan-subtitle-track', () => ({
    ok: true,
    fps: 24,
    trackCount: 1,
    count: 4,
    noTextCount: 0,
    subtitles: [
      {
        index: 1,
        trackIndex: 1,
        startFrame: 120,
        endFrame: 180,
        durationSeconds: 2.5,
        startTimecode: '00:00:05:00',
        endTimecode: '00:00:07:12',
        text: '第一句字幕，用来验证小米 MiMo 时间线配音预览。',
        textSource: 'smoke'
      },
      {
        index: 2,
        trackIndex: 1,
        startFrame: 196,
        endFrame: 268,
        durationSeconds: 3,
        startTimecode: '00:00:08:04',
        endTimecode: '00:00:11:04',
        text: '第二句字幕会生成独立音频，并对齐到字幕开始位置。',
        textSource: 'smoke'
      },
      {
        index: 3,
        trackIndex: 1,
        startFrame: 300,
        endFrame: 360,
        durationSeconds: 2.5,
        startTimecode: '00:00:12:12',
        endTimecode: '00:00:15:00',
        text: '预览列表固定高度，避免右侧参数栏布局跳动。',
        textSource: 'smoke'
      },
      {
        index: 4,
        trackIndex: 1,
        startFrame: 390,
        endFrame: 456,
        durationSeconds: 2.75,
        startTimecode: '00:00:16:06',
        endTimecode: '00:00:19:00',
        text: '后续批量生成会复用这些时间码和字幕内容。',
        textSource: 'smoke'
      }
    ],
    error: ''
  }));
  ipcMain.handle('resolve:insert-audio-at-frame', (_event, options = {}) => ({
    ok: true,
    filePath: options.filePath || '',
    trackIndex: 5,
    trackName: options.trackName || 'MiMo Dubbing',
    recordFrame: Number(options.recordFrame) || 0,
    durationFrames: 19,
    durationSeconds: 0.8,
    createdTrack: true,
    error: ''
  }));
  ipcMain.handle('resolve:cleanup', () => true);
  ipcMain.handle('window:minimize', () => true);
  ipcMain.handle('window:close', () => true);
}

async function main() {
  fs.mkdirSync(outputDir, { recursive: true });
  const smokeBackend = await startSmokeBackend();
  registerStubHandlers(smokeBackend.url);

  await app.whenReady();
  const win = new BrowserWindow({
    width,
    height,
    show: false,
    transparent: false,
    backgroundColor: '#2b1b14',
    webPreferences: {
      preload: path.join(root, 'electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
  await win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const timer = setInterval(() => {
        if (window.__ttsAppReady) {
          clearInterval(timer);
          resolve(true);
        } else if (Date.now() - startedAt > 7000) {
          clearInterval(timer);
          reject(new Error('UI did not finish initialization before smoke capture.'));
        }
      }, 50);
    })
  `);
  if (scenario === 'vox-tab') {
    const smokeState = await win.webContents.executeJavaScript(`
      (() => {
        document.getElementById('modelTabVoxCpm').click();
        const indexPanel = document.getElementById('indexTtsPanel');
        const voxPanel = document.getElementById('voxCpmPanel');
        const mimoPanel = document.getElementById('mimoPanel');
        return {
          activeButton: document.querySelector('.model-tab.is-active')?.id || '',
          indexHidden: indexPanel.hidden,
          voxHidden: voxPanel.hidden,
          mimoHidden: mimoPanel.hidden,
          indexDisplay: getComputedStyle(indexPanel).display,
          voxDisplay: getComputedStyle(voxPanel).display,
          mimoDisplay: getComputedStyle(mimoPanel).display
        };
      })();
    `);
    if (
      smokeState.activeButton !== 'modelTabVoxCpm' ||
      !smokeState.indexHidden ||
      smokeState.voxHidden ||
      !smokeState.mimoHidden ||
      smokeState.indexDisplay !== 'none' ||
      smokeState.voxDisplay === 'none' ||
      smokeState.mimoDisplay !== 'none'
    ) {
      throw new Error(`VoxCPM tab smoke failed: ${JSON.stringify(smokeState)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  } else if (scenario === 'provider-tabs') {
    const smokeState = await win.webContents.executeJavaScript(`
      (() => {
        const panels = {
          index: document.getElementById('indexTtsPanel'),
          vox: document.getElementById('voxCpmPanel'),
          mimo: document.getElementById('mimoPanel')
        };
        const read = () => ({
          activeButton: document.querySelector('.model-tab.is-active')?.id || '',
          indexHidden: panels.index.hidden,
          voxHidden: panels.vox.hidden,
          mimoHidden: panels.mimo.hidden,
          indexDisplay: getComputedStyle(panels.index).display,
          voxDisplay: getComputedStyle(panels.vox).display,
          mimoDisplay: getComputedStyle(panels.mimo).display
        });

        document.getElementById('modelTabIndexTts').click();
        const indexState = read();
        document.getElementById('modelTabVoxCpm').click();
        const voxState = read();
        document.getElementById('modelTabMimo').click();
        const mimoState = read();
        return { indexState, voxState, mimoState };
      })();
    `);
    if (
      smokeState.indexState.indexHidden ||
      !smokeState.indexState.voxHidden ||
      !smokeState.indexState.mimoHidden ||
      smokeState.indexState.voxDisplay !== 'none' ||
      smokeState.indexState.mimoDisplay !== 'none' ||
      !smokeState.voxState.indexHidden ||
      smokeState.voxState.voxHidden ||
      !smokeState.voxState.mimoHidden ||
      smokeState.voxState.indexDisplay !== 'none' ||
      smokeState.voxState.mimoDisplay !== 'none' ||
      !smokeState.mimoState.indexHidden ||
      !smokeState.mimoState.voxHidden ||
      smokeState.mimoState.mimoHidden ||
      smokeState.mimoState.indexDisplay !== 'none' ||
      smokeState.mimoState.voxDisplay !== 'none'
    ) {
      throw new Error(`Provider tab smoke failed: ${JSON.stringify(smokeState)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  } else if (scenario === 'mimo-subtitles') {
    const smokeState = await win.webContents.executeJavaScript(`
      (async () => {
        document.getElementById('modelTabMimo').click();

        const model = document.getElementById('mimoModel');
        const voiceField = document.getElementById('mimoVoiceField');
        const voice = document.getElementById('mimoVoice');
        model.value = 'mimo-v2.5-tts';
        model.dispatchEvent(new Event('change', { bubbles: true }));
        const plainState = {
          providerVisible: !document.getElementById('mimoPanel').hidden,
          voiceHidden: voiceField.hidden,
          voiceDisabled: voice.disabled,
          voiceValue: voice.value
        };

        model.value = 'mimo-v2.5-tts-voiceclone';
        model.dispatchEvent(new Event('change', { bubbles: true }));
        const cloneState = {
          voiceHidden: voiceField.hidden,
          voiceDisabled: voice.disabled
        };

        model.value = 'mimo-v2.5-tts';
        model.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('scanSubtitleTrack').click();

        await new Promise((resolve) => {
          const startedAt = Date.now();
          const timer = setInterval(() => {
            const status = document.getElementById('subtitleScanStatus').textContent;
            if (status.includes('读取') || status.includes('失败') || Date.now() - startedAt > 3000) {
              clearInterval(timer);
              resolve(true);
            }
          }, 50);
        });

        const generateButton = document.getElementById('generateSubtitleDubbing');
        const generateDisabledAfterScan = generateButton.disabled;
        generateButton.click();

        await new Promise((resolve) => {
          const startedAt = Date.now();
          const timer = setInterval(() => {
            const status = document.getElementById('subtitleScanStatus').textContent;
            if (status.includes('字幕配音完成') || status.includes('失败') || Date.now() - startedAt > 6000) {
              clearInterval(timer);
              resolve(true);
            }
          }, 50);
        });

        const previewItems = document.querySelectorAll('.subtitle-preview-item');
        return {
          plainState,
          cloneState,
          status: document.getElementById('subtitleScanStatus').textContent,
          previewCount: previewItems.length,
          firstText: previewItems[0]?.querySelector('.subtitle-preview-text')?.textContent || '',
          generateDisabledAfterScan,
          firstState: previewItems[0]?.querySelector('.subtitle-preview-state')?.textContent || '',
          progressHidden: document.getElementById('progressWrap').hidden,
          outputPath: document.getElementById('outputPath').textContent
        };
      })();
    `);
    if (
      !smokeState.plainState.providerVisible ||
      smokeState.plainState.voiceHidden ||
      smokeState.plainState.voiceDisabled ||
      !smokeState.plainState.voiceValue ||
      !smokeState.cloneState.voiceHidden ||
      !smokeState.cloneState.voiceDisabled ||
      smokeState.generateDisabledAfterScan ||
      !smokeState.status.includes('完成 4/4') ||
      smokeState.previewCount !== 4 ||
      !smokeState.firstText ||
      !smokeState.firstState.includes('已插入') ||
      smokeState.progressHidden ||
      !smokeState.outputPath
    ) {
      throw new Error(`MiMo subtitle smoke failed: ${JSON.stringify(smokeState)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  } else if (['generated', 'generating', 'error'].includes(scenario)) {
    const resultText = scenario === 'error'
      ? '提取参考音频失败：播放头下有多条音频。请先选中目标音频片段，或在参考音轨里指定 A1/A2/A3 后再提取。'
      : scenario === 'generated'
        ? '生成完成，用时 171.574s，模型来自缓存。'
        : '正在用 VoxCPM2 生成音频，首次运行会比较慢。';
    const readSmokeStateScript = `
      (() => {
        const progressWrap = document.getElementById('progressWrap');
        const progressLabel = document.getElementById('progressLabel');
        const progressValue = document.getElementById('progressValue');
        const resultText = document.getElementById('resultText');
        const outputPath = document.getElementById('outputPath');
        return {
          progressHidden: progressWrap.hidden,
          progressLabel: progressLabel.textContent,
          progressValue: progressValue.textContent,
          resultText: resultText.textContent,
          outputPath: outputPath.textContent
        };
      })();
    `;
    const smokeState = await win.webContents.executeJavaScript(`
      (() => {
        const progressWrap = document.getElementById('progressWrap');
        const progressFill = document.getElementById('progressFill');
        const progressLabel = document.getElementById('progressLabel');
        const progressValue = document.getElementById('progressValue');
        const resultText = document.getElementById('resultText');
        const outputPath = document.getElementById('outputPath');
        const outputPreview = document.getElementById('outputPreview');
        progressWrap.hidden = false;
        progressFill.style.width = '${scenario === 'generated' ? '100%' : '67%'}';
        progressLabel.textContent = '${scenario === 'generated' ? '生成完成' : scenario === 'error' ? '提取失败' : '生成音频'}';
        progressValue.textContent = '${scenario === 'generated' ? '100%' : scenario === 'error' ? '18%' : '67%'}';
        resultText.textContent = ${JSON.stringify(resultText)};
        resultText.title = ${JSON.stringify(resultText)};
        outputPath.textContent = 'D:\\\\Documents\\\\tts\\\\outputs\\\\very_long_voxcpm2_clone_output_name_for_layout_regression_20260604_201500.wav';
        outputPath.title = outputPath.textContent;
        outputPreview.setAttribute('src', '');
        document.getElementById('insertAtPlayhead').disabled = false;
        document.getElementById('importToMediaPool').disabled = false;
        document.getElementById('revealOutput').disabled = false;
        return {
          progressHidden: progressWrap.hidden,
          progressLabel: progressLabel.textContent,
          progressValue: progressValue.textContent,
          resultText: resultText.textContent,
          outputPath: outputPath.textContent
        };
      })();
    `);
    const expectedLabel = scenario === 'generated' ? '生成完成' : scenario === 'error' ? '提取失败' : '生成音频';
    if (
      smokeState.progressHidden ||
      smokeState.progressLabel !== expectedLabel ||
      !smokeState.resultText ||
      !smokeState.outputPath
    ) {
      throw new Error(`Smoke scenario injection failed: ${JSON.stringify(smokeState)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    const settledSmokeState = await win.webContents.executeJavaScript(readSmokeStateScript);
    if (
      settledSmokeState.progressHidden ||
      settledSmokeState.progressLabel !== expectedLabel ||
      !settledSmokeState.resultText ||
      !settledSmokeState.outputPath
    ) {
      throw new Error(`Smoke scenario was overwritten before capture: ${JSON.stringify(settledSmokeState)}`);
    }
  } else {
    await new Promise((resolve) => setTimeout(resolve, 800));
  }

  win.showInactive();
  await win.webContents.executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const image = await win.capturePage();
  fs.writeFileSync(screenshotPath, image.toPNG());
  console.log(`UI smoke screenshot: ${screenshotPath}`);
  smokeBackend.server.close();
  app.quit();
}

main().catch((error) => {
  console.error(error);
  app.exit(1);
});
