// Dashboard web (zéro dépendance) + API JSON.
// - Local par défaut : http://127.0.0.1:8787 (aucun token requis en local).
// - Internet : config "dashboard": { "expose": true, "token": "..." } + ./tunnel.sh
//   → écoute 0.0.0.0 et EXIGE le token (header Authorization: Bearer OU ?token=...).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { logger } = require('./logger');

function maskSecret(s) {
  s = String(s || '');
  if (!s) return '';
  return s.length > 8 ? s.slice(0, 4) + '***' + s.slice(-4) : '***';
}

function maskedConfig(cfg) {
  const c = JSON.parse(JSON.stringify(cfg));
  for (const p of c.llm?.providers || []) p.apiKey = maskSecret(p.apiKey);
  for (const k of ['discord', 'telegram', 'slack']) if (c[k]?.token) c[k].token = maskSecret(c[k].token);
  if (c.slack?.appToken) c.slack.appToken = maskSecret(c.slack.appToken);
  if (c.matrix?.accessToken) c.matrix.accessToken = maskSecret(c.matrix.accessToken);
  return c;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', (d) => { b += d; if (b.length > 1e6) reject(new Error('body trop gros')); });
    req.on('end', () => resolve(b));
    req.on('error', reject);
  });
}

function startDashboard({ config, platforms, llm, saveConfig }) {
  const dcfg = config.dashboard || {};
  const port = Number(dcfg.port || 8787);
  const token = dcfg.token || '';
  let host = dcfg.host || '127.0.0.1';
  if (dcfg.expose) {
    if (token) host = '0.0.0.0';
    else logger.warn('dashboard.expose=true sans token : écoute maintenue sur 127.0.0.1 (sécurité). Mets un token dans la config.');
  }
  const uiPath = path.join(__dirname, 'dashboard.html');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (code, obj, type = 'application/json') => {
      const body = type === 'text/html' ? obj : JSON.stringify(obj);
      res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' });
      res.end(body);
    };
    try {
      // --- auth : token requis si configuré (obligatoire si exposé sur Internet) ---
      if (token) {
        const h = req.headers.authorization || '';
        const q = url.searchParams.get('token') || '';
        if (h !== 'Bearer ' + token && q !== token) return send(401, { error: 'unauthorized — token requis' });
      }

      if (req.method === 'GET' && url.pathname === '/') {
        return send(200, fs.readFileSync(uiPath, 'utf8'), 'text/html');
      }
      if (req.method === 'GET' && url.pathname === '/api/status') {
        return send(200, {
          running: true,
          platforms: platforms.map((p) => p.name),
          llm: llm.list(),
          uptime: Math.round(process.uptime())
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/logs') {
        return send(200, { lines: logger.buffer() });
      }
      if (req.method === 'GET' && url.pathname === '/api/qr') {
        const lines = logger.buffer();
        for (let i = lines.length - 1; i >= 0; i--) {
          if (lines[i].includes('QRDATA:')) return send(200, { qr: lines[i].split('QRDATA:')[1] });
        }
        return send(200, { qr: null });
      }
      if (req.method === 'GET' && url.pathname === '/api/config') {
        return send(200, maskedConfig(config));
      }
      if (req.method === 'POST' && url.pathname === '/api/config') {
        const cfg = JSON.parse(await readBody(req));
        saveConfig(cfg);
        logger.info('Config enregistrée via dashboard — redémarrage (le superviseur start.sh relance le bot).');
        send(200, { ok: true, message: 'enregistrée — redémarrage en cours (auto si lancé via start.sh)' });
        setTimeout(() => process.exit(0), 500);
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/doctor') {
        let out = '';
        const child = fork(path.join(__dirname, '..', 'doctor.js'), [], {
          cwd: process.cwd(),
          env: { ...process.env, ELECTRON_RUN_AS_NODE: process.env.ELECTRON_RUN_AS_NODE || '' },
          stdio: ['ignore', 'pipe', 'pipe']
        });
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { out += d; });
        const timer = setTimeout(() => { try { child.kill(); } catch {} send(200, { output: out + '\n(timeout)' }); }, 90000);
        child.on('exit', () => { clearTimeout(timer); send(200, { output: out }); });
        return;
      }
      send(404, { error: 'not found' });
    } catch (e) {
      send(500, { error: e.message });
    }
  });

  server.listen(port, host, () => {
    logger.info(`Dashboard ouvert sur http://${host}:${port}${token ? ' (token requis : ?token=… ou Authorization: Bearer …)' : ' (local, sans token)'}`);
    if (dcfg.expose && token) logger.info('Exposé sur Internet : utilise ./tunnel.sh puis ouvre https://<url-tunnel>/?token=' + token + ' depuis n\'importporte où.');
  });
  return server;
}

module.exports = { startDashboard };
