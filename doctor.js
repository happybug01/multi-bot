// Diagnostic en une commande : node doctor.js
// Teste chaque provider LLM et chaque plateforme activée, affiche ✅/❌.
const fs = require('fs');
const path = require('path');

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout ${ms} ms`)), ms))]);

async function main() {
  let config;
  try {
    config = require('./src/config').loadConfig();
  } catch (e) {
    console.error("❌ config.json manquante ou invalide — lance d'abord : node setup.js");
    process.exit(1);
  }

  const results = [];
  const check = async (name, fn) => {
    try {
      const info = await fn();
      results.push(`✅ ${name}${info ? ' — ' + info : ''}`);
    } catch (e) {
      results.push(`❌ ${name} — ${e.message}`);
    }
  };

  // --- LLM : chaque provider avec une vraie mini-requête ---
  const { LLM } = require('./src/llm');
  for (const p of config.llm?.providers || []) {
    if (!p.apiKey) {
      results.push(`⚠️  LLM "${p.name}" — clé vide (renseigne-la dans config.json ou node setup.js)`);
      continue;
    }
    await check(`LLM "${p.name}" (${p.model})`, async () => {
      const llm = new LLM({ active: p.name, providers: [p] });
      const out = await withTimeout(llm.chat([{ role: 'user', content: 'Réponds exactement : OK' }]), 20000);
      return `répond "${String(out).slice(0, 40)}"`;
    });
  }

  // --- WhatsApp : la session est-elle déjà enregistrée ? ---
  const authDir = config.whatsapp?.authDir || 'data/wa-auth';
  if (config.whatsapp?.enabled) {
    const hasSession = fs.existsSync(path.join(process.cwd(), authDir, 'creds.json'));
    results.push(
      hasSession
        ? '✅ WhatsApp — session enregistrée, aucun QR au prochain lancement'
        : 'ℹ️  WhatsApp — pas encore de session : un QR sera affiché au 1er lancement (Appareils liés)'
    );
  }

  // --- Telegram ---
  if (config.telegram?.enabled) {
    await check('Telegram', async () => {
      const r = await withTimeout(
        fetch(`https://api.telegram.org/bot${config.telegram.token}/getMe`).then((r) => r.json()),
        10000
      );
      if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 120));
      return '@' + r.result.username;
    });
  }

  // --- Matrix ---
  if (config.matrix?.enabled) {
    await check('Matrix', async () => {
      const hs = (config.matrix.homeserverUrl || 'https://matrix.org').replace(/\/$/, '');
      const r = await withTimeout(
        fetch(hs + '/_matrix/client/v3/account/whoami', {
          headers: { Authorization: 'Bearer ' + config.matrix.accessToken }
        }).then((r) => r.json()),
        10000
      );
      if (!r.user_id) throw new Error(JSON.stringify(r).slice(0, 120));
      return r.user_id;
    });
  }

  // --- Discord ---
  if (config.discord?.enabled) {
    await check('Discord', async () => {
      const { Client, GatewayIntentBits } = require('discord.js');
      const client = new Client({ intents: [GatewayIntentBits.Guilds] });
      const ready = new Promise((res, rej) => {
        client.once('ready', () => res(client.user.tag));
        client.once('error', rej);
      });
      await client.login(config.discord.token);
      const tag = await withTimeout(ready, 10000);
      client.destroy();
      return tag;
    });
  }

  // --- Slack ---
  if (config.slack?.enabled) {
    await check('Slack', async () => {
      const r = await withTimeout(
        fetch('https://slack.com/api/auth.test', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + config.slack.token }
        }).then((r) => r.json()),
        10000
      );
      if (!r.ok) throw new Error(r.error || JSON.stringify(r).slice(0, 120));
      return `${r.team} / @${r.user}`;
    });
  }

  // --- IRC ---
  if (config.irc?.enabled) {
    await check('IRC', async () => {
      const net = require('net');
      const tls = require('tls');
      const cfg = config.irc;
      const nick = cfg.nick || 'vicbot';
      await withTimeout(
        new Promise((res, rej) => {
          const sock = (cfg.tls === false ? net : tls).connect(
            { host: cfg.server || 'irc.libera.chat', port: cfg.port || 6697 },
            () => sock.write(`NICK ${nick}\r\nUSER ${nick} 0 * :doctor\r\n`)
          );
          let buf = '';
          sock.on('data', (d) => {
            buf += d.toString();
            if (/ 001 /.test(buf)) {
              sock.write('QUIT\r\n');
              sock.end();
              res();
            }
          });
          sock.on('error', rej);
        }),
        10000
      );
      return `${cfg.server}:${cfg.port} en tant que ${nick}`;
    });
  }

  console.log('=== Diagnostic multi-bot ===');
  for (const r of results) console.log(' ' + r);
  const ok = results.filter((r) => r.startsWith('✅')).length;
  console.log(`\n${ok}/${results.length} OK — lance le bot avec : node index.js`);
}

main().catch((e) => {
  console.error('Erreur:', e);
  process.exit(1);
});
