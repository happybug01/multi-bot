const { App } = require('@slack/bolt');
const { logger } = require('../logger');

// Plateforme Slack via @slack/bolt en Socket Mode (pas besoin d'URL publique).
// Sur https://api.slack.com/apps : crée une app, active Socket Mode, copie
// - le Bot Token (xoxb-...) -> slack.token
// - l'App-Level Token (xapp-...) avec le scope connections:write -> slack.appToken
// Ajoute le bot dans tes salons ( /invite @bot ).
function createSlackPlatform(cfg, router) {
  if (!cfg.token) throw new Error('slack.token (xoxb-...) manquant dans config.json');
  if (!cfg.appToken) throw new Error('slack.appToken (xapp-...) manquant — active Socket Mode sur api.slack.com');

  const app = new App({ token: cfg.token, appToken: cfg.appToken, socketMode: true });
  const allowedChannels = cfg.allowedChannelIds || [];
  const allowedUsers = cfg.allowedUserIds || [];

  async function start() {
    app.message(async ({ message, say }) => {
      try {
        if (message.subtype || message.bot_id || !message.text) return;
        if (allowedChannels.length && message.channel && !allowedChannels.includes(message.channel)) return;
        if (allowedUsers.length && message.user && !allowedUsers.includes(message.user)) return;
        const reply = await router.onMessage({
          platform: 'slack',
          chatId: message.channel,
          fromId: message.user || '',
          text: message.text
        });
        if (reply) await say(reply);
      } catch (e) {
        logger.error('Slack message: ' + e.message);
      }
    });
    await app.start();
    logger.info('Slack connecté (Socket Mode).');
  }

  async function send(channelId, text) {
    await app.client.chat.postMessage({ channel: channelId, text });
  }

  async function stop() {
    await app.stop();
  }

  return { name: 'slack', start, send, stop };
}

module.exports = { createSlackPlatform };
