// Run: node_modules/.bin/electron tools/smoke-electron.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 850, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, offscreen: true } });
  const errors = [];
  win.webContents.on('console-message', (_event, level, message) => { if (level === 3) errors.push(message); });
  win.webContents.on('preload-error', (_event, _file, error) => errors.push(String(error)));
  try {
    await win.loadFile(path.join(root, 'index.html'));
    fs.mkdirSync(path.join(root, 'previews'), { recursive: true });
    for (const mode of ['frequency-ring', 'classic-rings', 'arc-reactor', 'sphere-nodes', 'quarter-rings', 'original']) {
      await win.webContents.executeJavaScript(`window.jarvis.setMode(${JSON.stringify(mode)}); document.getElementById('mode').value=${JSON.stringify(mode)}; document.querySelector('button[data-state="thinking"]').click();`);
      await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      const info = await win.webContents.executeJavaScript(`({width: window.jarvis.canvas.width, height: window.jarvis.canvas.height, state: window.jarvis.currentState, overflow: document.documentElement.scrollWidth > innerWidth})`);
      if (!info.width || !info.height || info.overflow || info.state !== 'thinking') throw new Error(JSON.stringify(info));
    }
    await win.webContents.executeJavaScript("window.jarvis.setMode('frequency-ring'); document.getElementById('mode').value='frequency-ring';");
    for (const state of ['idle', 'listening', 'thinking']) {
      await win.webContents.executeJavaScript(`document.querySelector('button[data-state="${state}"]').click()`);
      await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      await new Promise(resolve => setTimeout(resolve, 400));
      fs.writeFileSync(path.join(root, 'previews', state + '.png'), (await win.webContents.capturePage()).toPNG());
    }
    win.setContentSize(390, 760);
    await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await new Promise(resolve => setTimeout(resolve, 400));
    const overflow = await win.webContents.executeJavaScript('document.documentElement.scrollWidth > innerWidth');
    if (overflow) throw new Error('Horizontal overflow at 390px');
    fs.writeFileSync(path.join(root, 'previews', 'narrow.png'), (await win.webContents.capturePage()).toPNG());
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('PASS: Electron loaded six modes, state buttons, 390px layout; captured three states and narrow preview.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
