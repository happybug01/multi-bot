// Point d'entrée : charge la config et démarre les plateformes activées.
const { loadConfig } = require('./src/config');
const { logger } = require('./src/logger');
const { LLM } = require('./src/llm');
const { Memory } = require('./src/memory');
const { Router } = require('./src/router');

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (e) {
    if (String(e.message).includes('config.json introuvable')) {
      // Premier lancement sans config : l'assistant interactif se déclenche tout seul.
      console.log("Pas de config.json trouvée : lancement de l'assistant de configuration...\n");
      await require('./setup').runSetup();
      config = loadConfig();
    } else {
      throw e;
    }
  }
  const memory = new Memory(config.memory?.file || 'data/memory.json', config.memory?.maxHistory || 20);
  const llm = new LLM(config.llm || {});
  const router = new Router({ config, llm, memory });

  const platforms = [];
  const builders = {
    whatsapp: () => require('./src/platforms/whatsapp').createWhatsAppPlatform(config.whatsapp, router),
    discord: () => require('./src/platforms/discord').createDiscordPlatform(config.discord, router),
    telegram: () => require('./src/platforms/telegram').createTelegramPlatform(config.telegram, router),
    matrix: () => require('./src/platforms/matrix').createMatrixPlatform(config.matrix, router),
    irc: () => require('./src/platforms/irc').createIrcPlatform(config.irc, router),
    slack: () => require('./src/platforms/slack').createSlackPlatform(config.slack, router)
  };

  for (const [name, build] of Object.entries(builders)) {
    if (config[name]?.enabled) {
      platforms.push(build());
    }
  }

  if (!platforms.length) {
    logger.error('Aucune plateforme activée dans config.json (passe "enabled": true sur au moins une plateforme).');
    process.exit(1);
  }

  router.setPlatforms(platforms.map((p) => p.name));
  for (const p of platforms) {
    await p.start();
    logger.info(`Plateforme "${p.name}" démarrée.`);
  }
  const fallbacks = llm.providers.map((p) => p.name).filter((n) => n !== llm.active).join(', ') || 'aucun';
  logger.info(`Prêt — plateformes: ${platforms.map((p) => p.name).join(', ')} | LLM actif: ${llm.active} (fallbacks: ${fallbacks})`);

  // Dashboard web local (utilisé par l'appli Android / le navigateur : http://127.0.0.1:8787)
  try {
    const fs = require('fs');
    const path = require('path');
    require('./src/dashboard').startDashboard({
      config,
      platforms,
      llm,
      saveConfig: (cfg) => {
        const p = path.join(process.cwd(), 'config.json');
        fs.writeFileSync(p, JSON.stringify(cfg, null, 2));
        try { fs.chmodSync(p, 0o600); } catch {}
      }
    });
  } catch (e) {
    logger.warn('Dashboard non démarré: ' + e.message);
  }

  // Sauvegarde propre à la fermeture : fermer/rouvrir l'appli repart direct,
  // la session WhatsApp est persistée dans data/wa-auth (pas de QR au 2e lancement).
  const shutdown = async () => {
    logger.info('Arrêt en cours...');
    memory.save();
    for (const p of platforms) {
      try { await p.stop?.(); } catch {}
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  logger.error('Erreur fatale: ' + (e.stack || e.message));
  process.exit(1);
});
