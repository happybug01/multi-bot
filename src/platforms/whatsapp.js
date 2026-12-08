const fs = require('fs');
const path = require('path');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const QRCode = require('qrcode');
const { logger } = require('../logger');

// Plateforme WhatsApp via Baileys.
// La session est persistée dans authDir (data/wa-auth) : au 2e lancement et suivants,
// aucun QR n'est demandé, fermer/rouvrir l'appli suffit.
function createWhatsAppPlatform(cfg, router) {
  const authDir = cfg.authDir || 'data/wa-auth';
  fs.mkdirSync(authDir, { recursive: true });

  const allowed = (cfg.allowedNumbers || []).map(String);
  const allowGroups = !!cfg.respondToGroups;
  const [dMin, dMax] = cfg.replyDelayMs || [1200, 3700];

  let sock = null;

  function extractText(m) {
    return (
      m.message.conversation ||
      m.message.extendedTextMessage?.text ||
      m.message.imageMessage?.caption ||
      m.message.videoMessage?.caption ||
      null
    );
  }

  async function handleMessage(m) {
    if (!m.message || m.key.fromMe) return;
    const from = m.key.remoteJid || '';
    const isGroup = from.endsWith('@g.us');
    if (isGroup && !allowGroups) return;
    if (!isGroup && allowed.length && !allowed.includes(from.replace('@s.whatsapp.net', ''))) return;

    const text = extractText(m);
    if (!text) return;

    // délai aléatoire façon humaine (réduit le risque de ban)
    await new Promise((r) => setTimeout(r, dMin + Math.random() * (dMax - dMin)));

    const reply = await router.onMessage({
      platform: 'whatsapp',
      chatId: from,
      fromId: isGroup ? m.key.participant || from : from,
      text
    });
    if (reply) await send(from, reply);
  }

  async function start() {
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch {}

    sock = makeWASocket({
      auth: state,
      version,
      printQRInTerminal: false,
      logger: pino({ level: 'silent' })
    });

    sock.ev.on('creds.update', saveCreds); // persiste la session -> pas de QR au prochain lancement

    sock.ev.on('connection.update', ({ qr, connection, lastDisconnect }) => {
      if (qr) {
        logger.info('Premier lancement : scanne ce QR dans WhatsApp > ⋮ > Appareils liés > Lier un appareil :');
        qrcode.generate(qr, { small: true });
        // QR en data URL pour l'interface desktop (ligne spéciale QRDATA:)
        QRCode.toDataURL(qr).then((u) => logger.info('QRDATA:' + u)).catch(() => {});
      }
      if (connection === 'open') logger.info('WhatsApp connecté (session persistante, aucun QR requis ensuite).');
      if (connection === 'close') {
        const status = lastDisconnect?.error?.output?.statusCode;
        if (status === DisconnectReason.loggedOut) {
          logger.error('Session WhatsApp invalidée (délogué) : supprime data/wa-auth et rescanne le QR.');
        } else {
          logger.warn('Connexion WhatsApp perdue, reconnexion automatique...');
          start();
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const m of messages) {
        try {
          await handleMessage(m);
        } catch (e) {
          logger.error('Erreur traitement message: ' + e.message);
        }
      }
    });
  }

  async function send(chatId, text) {
    if (!sock) return;
    await sock.sendMessage(chatId, { text });
  }

  async function stop() {
    try { sock?.end(undefined); } catch {}
  }

  return { name: 'whatsapp', start, send, stop };
}

module.exports = { createWhatsAppPlatform };
