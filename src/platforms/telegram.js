const { logger } = require('../logger');

// Plateforme Telegram via l'API Bot officielle (gratuite, sans carte).
// Token à obtenir avec @BotFather sur Telegram : /newbot
const api = (token, method) => `https://api.telegram.org/bot${token}/${method}`;

async function apiCall(token, method, body) {
  const res = await fetch(api(token, method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const d = await res.json();
  if (!d.ok) throw new Error(`Telegram ${method}: ${JSON.stringify(d).slice(0, 200)}`);
  return d.result;
}

function createTelegramPlatform(cfg, router) {
  const token = cfg.token;
  if (!token) throw new Error('telegram.token manquant dans config.json (crée un bot avec @BotFather : /newbot)');
  const allowedChatIds = (cfg.allowedChatIds || []).map(Number);
  let stopped = false;
  let offset = 0;

  async function poll() {
    while (!stopped) {
      try {
        const updates = await apiCall(token, 'getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        for (const u of updates) {
          offset = u.update_id + 1;
          const m = u.message;
          if (!m || !m.text || !m.chat) continue;
          if (m.from?.is_bot) continue;
          if (allowedChatIds.length && !allowedChatIds.includes(m.chat.id)) continue;
          const reply = await router.onMessage({
            platform: 'telegram',
            chatId: String(m.chat.id),
            fromId: String(m.from?.id || ''),
            text: m.text
          });
          if (reply) await send(String(m.chat.id), reply);
        }
      } catch (e) {
        if (!stopped) {
          logger.warn('Telegram poll: ' + e.message);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    }
  }

  async function start() {
    const me = await apiCall(token, 'getMe');
    logger.info(`Telegram connecté en tant que @${me.username}`);
    poll();
  }

  async function send(chatId, text) {
    await apiCall(token, 'sendMessage', { chat_id: chatId, text });
  }

  async function stop() {
    stopped = true;
  }

  return { name: 'telegram', start, send, stop };
}

module.exports = { createTelegramPlatform };
