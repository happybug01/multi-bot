// Processus principal Electron : fenêtre + gestion du bot (processus fils Node)
// + mise à jour automatique avec suppression de l'ancienne version.
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { fork } = require('child_process');

let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch {}

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(app.getPath('userData'), 'bot');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

let win = null;
let bot = null;
let pendingDoctor = null;

// ---------- config ----------
function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  try { fs.chmodSync(CONFIG_PATH, 0o600); } catch {}
}

// ---------- bot (processus fils : index.js avec ELECTRON_RUN_AS_NODE) ----------
let buf = '';
function forwardLines(d) {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).replace(/\r$/, '');
    buf = buf.slice(i + 1);
    if (!line) continue;
    if (line.startsWith('QRDATA:')) {
      win?.webContents.send('bot:qr', line.slice(7));
    } else {
      win?.webContents.send('bot:log', line);
    }
  }
}

function startBot() {
  if (bot) return { ok: true, already: true };
  if (!fs.existsSync(CONFIG_PATH)) {
    // config par défaut copiée depuis l'exemple (l'assistant setup.js reste dispo en CLI)
    try { fs.copyFileSync(path.join(ROOT, 'config.example.json'), CONFIG_PATH); } catch {}
  }
  bot = fork(path.join(ROOT, 'index.js'), [], {
    cwd: DATA_DIR,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  bot.stdout.on('data', forwardLines);
  bot.stderr.on('data', forwardLines);
  bot.on('exit', (code) => {
    bot = null;
    win?.webContents.send('bot:status', { running: false, code });
    win?.webContents.send('bot:log', `[superviseur] bot arrêté (code ${code})`);
  });
  win?.webContents.send('bot:status', { running: true });
  return { ok: true };
}

function stopBot() {
  if (!bot) return { ok: true };
  try { bot.kill('SIGTERM'); } catch {}
  bot = null;
  win?.webContents.send('bot:status', { running: false });
  return { ok: true };
}

// ---------- doctor ----------
function runDoctor() {
  return new Promise((resolve) => {
    if (pendingDoctor) return resolve({ ok: false, message: 'doctor déjà en cours' });
    let out = '';
    const child = fork(path.join(ROOT, 'doctor.js'), [], {
      cwd: DATA_DIR,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    pendingDoctor = child;
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { out += d.toString('utf8'); });
    const timer = setTimeout(() => { try { child.kill(); } catch {} resolve({ ok: true, output: out + '\n(timeout 90s)' }); }, 90000);
    child.on('exit', () => {
      clearTimeout(timer);
      pendingDoctor = null;
      resolve({ ok: true, output: out });
    });
  });
}

// ---------- mises à jour : remplace l'ancienne version à l'installation ----------
function setupUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  try {
    if (process.env.MULTIBOT_UPDATE_URL) {
      // serveur de mises à jour perso (fichiers latest.yml / *.AppImage / *.exe / *.dmg + blocs)
      autoUpdater.setFeedURL({ provider: 'generic', url: process.env.MULTIBOT_UPDATE_URL });
    }
    // sinon : provider GitHub défini dans package.json > build.publish (owner/repo à remplacer)
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => win?.webContents.send('update:status', { state: 'available', version: i.version }));
    autoUpdater.on('download-progress', (p) => win?.webContents.send('update:status', { state: 'progress', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => win?.webContents.send('update:status', { state: 'downloaded', version: i.version }));
    autoUpdater.on('error', (e) => win?.webContents.send('update:status', { state: 'error', message: e.message }));
    autoUpdater.checkForUpdates().catch(() => {});
  } catch {}
}

// Supprime les anciennes versions : dossiers d'anciennes releases à côté de l'exécutable
// + résidus de téléchargement de l'updater. L'installation de la nouvelle version
// (NSIS oneClick / Sparkle / AppImage) remplace ensuite l'ancien binaire.
function removeOldVersions() {
  try {
    const execDir = path.dirname(process.execPath);
    const current = `app-${app.getVersion()}`;
    for (const entry of fs.readdirSync(execDir)) {
      if (/^app-\d+\.\d+\.\d+$/.test(entry) && entry !== current) {
        fs.rmSync(path.join(execDir, entry), { recursive: true, force: true });
      }
    }
  } catch {}
  try {
    const upd = path.join(app.getPath('userData'), 'updates');
    if (fs.existsSync(upd)) fs.rmSync(upd, { recursive: true, force: true });
  } catch {}
  try {
    const pending = path.join(app.getPath('temp'), 'multi-bot-pending');
    if (fs.existsSync(pending)) fs.rmSync(pending, { recursive: true, force: true });
  } catch {}
}

// ---------- fenêtre ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1150,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'MultiBot',
    backgroundColor: '#0f1420',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// ---------- IPC ----------
ipcMain.handle('config:load', () => loadConfig() || JSON.parse(fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8')));
ipcMain.handle('config:save', (_e, cfg) => {
  saveConfig(cfg);
  const wasRunning = !!bot;
  stopBot();
  if (wasRunning) startBot();
  return { ok: true };
});
ipcMain.handle('bot:start', () => startBot());
ipcMain.handle('bot:stop', () => stopBot());
ipcMain.handle('bot:status', () => ({ running: !!bot }));
ipcMain.handle('doctor:run', () => runDoctor());
ipcMain.handle('updates:check', async () => {
  if (!autoUpdater || !app.isPackaged) return { ok: false, message: 'mises à jour disponibles seulement en version packagée' };
  try { const r = await autoUpdater.checkForUpdates(); return { ok: true, version: r?.updateInfo?.version }; }
  catch (e) { return { ok: false, message: e.message }; }
});
ipcMain.handle('updates:install', () => {
  if (autoUpdater) autoUpdater.quitAndInstall();
  return { ok: true };
});

app.whenReady().then(() => {
  removeOldVersions();
  createWindow();
  setupUpdater();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => {
  stopBot();
});
