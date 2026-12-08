const fs = require('fs');
const path = require('path');

// Charge config.json (secrets, non versionné). Accepte config.example.json comme repli.
// Overrides par variables d'environnement : LLM_KEY, DISCORD_TOKEN.
function loadConfig() {
  const root = process.cwd();
  const cfgPath = path.join(root, 'config.json');
  const examplePath = path.join(root, 'config.example.json');

  let cfg;
  if (fs.existsSync(cfgPath)) {
    cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  } else if (fs.existsSync(examplePath)) {
    cfg = JSON.parse(fs.readFileSync(examplePath, 'utf8'));
    console.warn('[config] config.json absent : utilisation de config.example.json (pense à renseigner tes vraies clés).');
  } else {
    throw new Error('config.json introuvable. Copie config.example.json en config.json et remplis-le.');
  }

  if (process.env.LLM_KEY) {
    cfg.llm = cfg.llm || {};
    const active = cfg.llm.active || cfg.llm.providers?.[0]?.name;
    const p = (cfg.llm.providers || []).find((x) => x.name === active);
    if (p) p.apiKey = process.env.LLM_KEY;
  }
  if (process.env.DISCORD_TOKEN) {
    cfg.discord = cfg.discord || {};
    cfg.discord.token = process.env.DISCORD_TOKEN;
  }

  return cfg;
}

module.exports = { loadConfig };
