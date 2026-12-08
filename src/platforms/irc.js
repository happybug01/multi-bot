const net = require('net');
const tls = require('tls');
const { logger } = require('../logger');

// Plateforme IRC (zéro dépendance, TLS par défaut).
// Exemple : irc.libera.chat:6697, salons #test. Nick éventuellement enregistré via NickServ.
function createIrcPlatform(cfg, router) {
  const host = cfg.server || 'irc.libera.chat';
  const port = cfg.port || 6697;
  const useTls = cfg.tls !== false;
  const nick = cfg.nick || 'vicbot';
  const channels = cfg.channels || [];
  const allowedNicks = (cfg.allowedNicks || []).map((s) => s.toLowerCase());

  let sock = null;
  let stopped = false;
  let joined = false;

  function sendRaw(line) {
    if (sock && !sock.destroyed) sock.write(line + '\r\n');
  }

  function joinChannels() {
    if (joined) return;
    joined = true;
    for (const c of channels) sendRaw(`JOIN ${c}`);
    logger.info(`IRC: rejoint ${channels.join(', ')}`);
  }

  function handleLine(line) {
    if (line.startsWith('PING')) {
      sendRaw('PONG ' + line.slice(5).trim());
      return;
    }
    // 001 = bienvenue enregistrée -> on rejoint les salons
    if (/ 001 /.test(line)) {
      joinChannels();
      return;
    }
    const m = line.match(/^:([^!]+)![^ ]+ PRIVMSG ([^ ]+) :(.*)$/);
    if (!m) return;
    const [, fromNick, target, text] = m;
    if (fromNick.toLowerCase() === nick.toLowerCase()) return;
    if (allowedNicks.length && !allowedNicks.includes(fromNick.toLowerCase())) return;

    const isQuery = target.toLowerCase() === nick.toLowerCase();
    const chatId = isQuery ? fromNick : target;
    router
      .onMessage({ platform: 'irc', chatId, fromId: fromNick, text })
      .then(async (reply) => {
        if (!reply) return;
        await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200)); // délai humain
        const dest = isQuery ? fromNick : target;
        const out = isQuery ? reply : `${fromNick}: ${reply}`;
        for (const chunk of out.match(/.{1,400}/gs) || []) sendRaw(`PRIVMSG ${dest} :${chunk}`);
      })
      .catch((e) => logger.error('IRC router: ' + e.message));
  }

  async function start() {
    if (!channels.length) throw new Error('irc.channels manquant dans config.json');
    const mod = useTls ? tls : net;
    sock = mod.connect({ host, port }, () => {
      sendRaw(`NICK ${nick}`);
      sendRaw(`USER ${nick} 0 * :${nick}`);
    });
    let buf = '';
    sock.on('data', (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, '');
        buf = buf.slice(i + 1);
        if (line) handleLine(line);
      }
    });
    sock.on('close', () => {
      if (!stopped) {
        joined = false;
        logger.warn('IRC déconnecté, reconnexion dans 10 s...');
        setTimeout(() => { if (!stopped) start(); }, 10000);
      }
    });
    sock.on('error', (e) => logger.warn('IRC erreur: ' + e.message));
    logger.info(`IRC: connexion à ${host}:${port} en tant que ${nick}...`);
  }

  async function send(chatId, text) {
    sendRaw(`PRIVMSG ${chatId} :${text}`);
  }

  async function stop() {
    stopped = true;
    try { sock?.end(); } catch {}
  }

  return { name: 'irc', start, send, stop };
}

module.exports = { createIrcPlatform };
