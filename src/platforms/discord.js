const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { logger } = require('../logger');

// Plateforme Discord via discord.js.
// Crée un bot sur https://discord.com/developers/applications (gratuit, sans carte),
// active l'intent privilégié "Message Content" dans l'onglet Bot, puis invite le bot sur ton serveur.
function createDiscordPlatform(cfg, router) {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.DirectMessages
    ],
    partials: [Partials.Channel] // pour recevoir les DM
  });

  const allowedChannels = cfg.allowedChannelIds || [];
  const allowedUsers = cfg.allowedUserIds || [];

  async function start() {
    client.once('ready', () => logger.info(`Discord connecté en tant que ${client.user.tag}`));

    client.on('messageCreate', async (msg) => {
      try {
        if (msg.author.bot) return;
        if (allowedChannels.length && msg.channelId && !allowedChannels.includes(msg.channelId)) return;
        if (allowedUsers.length && !allowedUsers.includes(msg.author.id)) return;
        const text = msg.content;
        if (!text) return;

        const reply = await router.onMessage({
          platform: 'discord',
          chatId: msg.channelId,
          fromId: msg.author.id,
          text
        });
        if (reply) await send(msg.channelId, reply);
      } catch (e) {
        logger.error('Erreur message Discord: ' + e.message);
      }
    });

    if (!cfg.token) throw new Error('discord.token manquant dans config.json');
    await client.login(cfg.token);
  }

  async function send(channelId, text) {
    const ch = await client.channels.fetch(channelId);
    if (ch && ch.isTextBased()) await ch.send(text);
  }

  async function stop() {
    client.destroy();
  }

  return { name: 'discord', start, send, stop };
}

module.exports = { createDiscordPlatform };
