// Assistant de configuration interactif.
// Lance-le avec : node setup.js   — ou simplement `node index.js` sans config.json,
// il se déclenche tout seul. Il pose des questions et écrit config.json (chmod 600).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const CONFIG_PATH = path.join(process.cwd(), 'config.json');

const LLM_PRESETS = {
  groq: {
    type: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    keyHint: 'https://console.groq.com → Keys (gratuit, sans carte)'
  },
  gemini: {
    type: 'gemini',
    model: 'gemini-2.0-flash',
    keyHint: 'https://aistudio.google.com → "Get API key" (gratuit, sans carte)'
  },
  openrouter: {
    type: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keyHint: 'https://openrouter.ai → Keys, modèles "…:free" (gratuit)'
  }
};

function ask(rl, q, def = '') {
  return new Promise((resolve) => {
    rl.question(q + (def ? ` [${def}]` : '') + ' : ', (a) => resolve((a || '').trim() || def));
  });
}

async function askYesNo(rl, q, def = true) {
  const a = await ask(rl, q + (def ? ' [O/n]' : ' [o/N]'), def ? 'o' : 'n');
  return ['o', 'oui', 'y', 'yes', '1'].includes(a.toLowerCase());
}

async function askProvider(rl, existing) {
  console.log('\n-- Provider LLM --');
  const name = await ask(rl, 'Nom (groq, gemini, openrouter, ou un nom perso)', existing?.name || 'groq');
  const preset = LLM_PRESETS[name] || {};
  const type = await ask(rl, 'Type', existing?.type || preset.type || 'openai-compatible');
  const apiKey = await ask(rl, `Clé API — où la trouver : ${preset.keyHint || 'console du provider'}`, existing?.apiKey || '');
  let baseUrl = existing?.baseUrl || preset.baseUrl || '';
  if (type === 'openai-compatible') {
    baseUrl = await ask(rl, 'baseUrl', baseUrl || 'https://api.groq.com/openai/v1/chat/completions');
  }
  const model = await ask(rl, 'Modèle', existing?.model || preset.model || 'llama-3.3-70b-versatile');
  const p = { name, type, apiKey, model };
  if (baseUrl) p.baseUrl = baseUrl;
  return p;
}

async function runSetup() {
  console.log('=== Configuration de multi-bot ===');
  console.log('Réponds aux questions (Entrée = valeur proposée).\n');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  let cfg = {};
  try {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    console.log('(config.json existante rechargée — tes réponses écrasent les champs demandés)\n');
  } catch {}

  // --- LLM ---
  const providers = [];
  const first = await askProvider(rl, cfg.llm?.providers?.find((p) => p.name === cfg.llm?.active) || cfg.llm?.providers?.[0]);
  if (first.apiKey) providers.push(first);
  else console.log('  (clé vide : aucun provider pour l\'instant)');
  while (await askYesNo(rl, 'Ajouter un provider LLM de fallback ?', false)) {
    const p = await askProvider(rl, null);
    if (!p.apiKey) { console.log('  (clé vide, ignoré)'); continue; }
    if (providers.find((x) => x.name === p.name)) { console.log('  (nom déjà pris, ignoré)'); continue; }
    providers.push(p);
  }
  cfg.prefix = await ask(rl, '\nPréfixe des commandes', cfg.prefix || '!');
  cfg.systemPrompt = await ask(
    rl,
    "Personnalité de l'IA (system prompt)",
    cfg.systemPrompt || "Tu es l'assistant personnel de Victor. Réponses courtes, utiles, en français."
  );
  cfg.llm = {
    active: providers[0]?.name || cfg.llm?.active || 'groq',
    providers: providers.length ? providers : cfg.llm?.providers || []
  };

  // --- WhatsApp ---
  cfg.whatsapp = cfg.whatsapp || {};
  cfg.whatsapp.enabled = await askYesNo(rl, '\nActiver WhatsApp (ton compte pro) ?', cfg.whatsapp.enabled ?? true);
  if (cfg.whatsapp.enabled) {
    const nums = await ask(
      rl,
      "Numéros autorisés (format 33612345678, séparés par des virgules — le bot ne répond qu'à ceux-là)",
      (cfg.whatsapp.allowedNumbers || []).join(',')
    );
    cfg.whatsapp.allowedNumbers = nums ? nums.split(',').map((s) => s.trim()).filter(Boolean) : [];
    cfg.whatsapp.respondToGroups = await askYesNo(rl, 'Répondre aussi dans les groupes WhatsApp ?', cfg.whatsapp.respondToGroups ?? false);
  }

  // --- Discord ---
  cfg.discord = cfg.discord || {};
  cfg.discord.enabled = await askYesNo(rl, '\nActiver Discord ? (token sur https://discord.com/developers/applications)', cfg.discord.enabled ?? false);
  if (cfg.discord.enabled) cfg.discord.token = await ask(rl, 'Token du bot (MT...)', cfg.discord.token || '');

  // --- Telegram ---
  cfg.telegram = cfg.telegram || {};
  cfg.telegram.enabled = await askYesNo(rl, '\nActiver Telegram ? (token via @BotFather → /newbot)', cfg.telegram.enabled ?? false);
  if (cfg.telegram.enabled) cfg.telegram.token = await ask(rl, 'Token Telegram (123456:ABC...)', cfg.telegram.token || '');

  // --- Matrix ---
  cfg.matrix = cfg.matrix || {};
  cfg.matrix.enabled = await askYesNo(rl, '\nActiver Matrix/Element ? (access token : Element → Paramètres → Aide & à propos)', cfg.matrix.enabled ?? false);
  if (cfg.matrix.enabled) {
    cfg.matrix.homeserverUrl = await ask(rl, 'Homeserver', cfg.matrix.homeserverUrl || 'https://matrix.org');
    cfg.matrix.accessToken = await ask(rl, 'Access token (syt_...)', cfg.matrix.accessToken || '');
  }

  // --- IRC ---
  cfg.irc = cfg.irc || {};
  cfg.irc.enabled = await askYesNo(rl, '\nActiver IRC ? (ex. irc.libera.chat)', cfg.irc.enabled ?? false);
  if (cfg.irc.enabled) {
    cfg.irc.server = await ask(rl, 'Serveur IRC', cfg.irc.server || 'irc.libera.chat');
    cfg.irc.port = Number(await ask(rl, 'Port (6697 = TLS)', String(cfg.irc.port || 6697)));
    cfg.irc.nick = await ask(rl, 'Nick', cfg.irc.nick || 'vicbot');
    const chans = await ask(rl, 'Salons (séparés par des virgules)', (cfg.irc.channels || ['#test']).join(','));
    cfg.irc.channels = chans.split(',').map((s) => s.trim()).filter(Boolean).map((c) => (c.startsWith('#') ? c : '#' + c));
  }

  // --- Slack ---
  cfg.slack = cfg.slack || {};
  cfg.slack.enabled = await askYesNo(rl, '\nActiver Slack ? (https://api.slack.com/apps, Socket Mode activé)', cfg.slack.enabled ?? false);
  if (cfg.slack.enabled) {
    cfg.slack.token = await ask(rl, 'Bot token (xoxb-...)', cfg.slack.token || '');
    cfg.slack.appToken = await ask(rl, 'App-level token (xapp-...)', cfg.slack.appToken || '');
  }

  // --- Dashboard : local par défaut, Internet en option via tunnel (cloudflared/ngrok) ---
  cfg.dashboard = cfg.dashboard || {};
  cfg.dashboard.expose = await askYesNo(
    rl,
    '\nExposer le tableau de bord sur INTERNET (via ./tunnel.sh, tunnel Cloudflare gratuit) ?',
    cfg.dashboard.expose ?? false
  );
  if (!cfg.dashboard.token) cfg.dashboard.token = crypto.randomUUID();
  cfg.dashboard.token = await ask(
    rl,
    "Token d'accès du dashboard (laisser vide = en générer un aléatoirement — requis si exposé sur Internet)",
    cfg.dashboard.token
  );
  if (!cfg.dashboard.token) cfg.dashboard.token = crypto.randomUUID();
  if (cfg.dashboard.expose) {
    console.log("  → après le lancement du bot, exécute ./tunnel.sh, puis ouvre depuis n'importe où :");
    console.log('    https://<url-tunnel>/?token=' + cfg.dashboard.token);
  }

  cfg.memory = cfg.memory || { file: 'data/memory.json', maxHistory: 20 };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  try { fs.chmodSync(CONFIG_PATH, 0o600); } catch {}
  rl.close();
  console.log('\n✅ config.json écrite (chmod 600).');
  console.log('   Vérifie toutes les connexions d\'un coup :  node doctor.js');
  console.log('   Puis lance le bot :                          node index.js');
  return cfg;
}

module.exports = { runSetup };
if (require.main === module) {
  runSetup().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
