const { logger } = require('../logger');

// Plateforme Matrix (Element) via l'API client, zéro dépendance.
// accessToken : dans Element > Paramètres > Aide & à propos > Access Token (bouton copier).
// Compte gratuit sur https://app.element.io (homeserver matrix.org par défaut).
function createMatrixPlatform(cfg, router) {
  const hs = (cfg.homeserverUrl || 'https://matrix.org').replace(/\/$/, '');
  const token = cfg.accessToken;
  if (!token) throw new Error('matrix.accessToken manquant dans config.json (Element > Paramètres > Aide & à propos > Access Token)');

  let userId = cfg.userId || null;
  let since = null;
  let stopped = false;

  async function req(method, path, body) {
    const res = await fetch(hs + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Matrix ${method} ${path}: HTTP ${res.status} ${text.slice(0, 150)}`);
    return text ? JSON.parse(text) : {};
  }

  async function syncLoop() {
    while (!stopped) {
      try {
        const params = new URLSearchParams({ timeout: '30000' });
        if (since) params.set('since', since);
        const d = await req('GET', '/_matrix/client/v3/sync?' + params.toString());
        since = d.next_batch;
        const rooms = d.rooms?.join || {};
        for (const [roomId, room] of Object.entries(rooms)) {
          for (const ev of room.timeline?.events || []) {
            if (ev.type !== 'm.room.message') continue;
            const c = ev.content || {};
            if (c.msgtype !== 'm.text' || typeof c.body !== 'string') continue;
            if (ev.sender === userId) continue;
            const reply = await router.onMessage({ platform: 'matrix', chatId: roomId, fromId: ev.sender, text: c.body });
            if (reply) await send(roomId, reply);
          }
        }
      } catch (e) {
        if (!stopped) {
          logger.warn('Matrix sync: ' + e.message);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    }
  }

  async function start() {
    const me = await req('GET', '/_matrix/client/v3/account/whoami');
    userId = me.user_id;
    logger.info(`Matrix connecté en tant que ${userId}`);
    syncLoop();
  }

  async function send(roomId, text) {
    const txn = Date.now() + '' + Math.floor(Math.random() * 1e6);
    await req('PUT', `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${txn}`, {
      msgtype: 'm.text',
      body: text
    });
  }

  async function stop() {
    stopped = true;
  }

  return { name: 'matrix', start, send, stop };
}

module.exports = { createMatrixPlatform };
