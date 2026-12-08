// Route un message entrant vers les commandes internes ou le LLM,
// et conserve l'historique de la conversation.
const COMMANDS = ['ping', 'reset', 'models', 'model', 'platforms', 'status', 'help'];

class Router {
  constructor({ config, llm, memory }) {
    this.config = config;
    this.llm = llm;
    this.memory = memory;
    this.prefix = config.prefix || '!';
    this.platforms = [];
  }

  setPlatforms(names) {
    this.platforms = names;
  }

  async onMessage({ platform, chatId, fromId, text }) {
    const key = `${platform}:${chatId}`;
    if (!text) return null;

    if (text.startsWith(this.prefix)) {
      const first = text.slice(this.prefix.length).trim().split(/\s+/)[0]?.toLowerCase();
      if (COMMANDS.includes(first)) return this.command(key, text.slice(this.prefix.length).trim());
      // sinon : on laisse le message (avec le préfixe) passer au LLM
    }

    const history = this.memory.get(key);
    const messages = [
      { role: 'system', content: this.config.systemPrompt || 'Assistant personnel.' },
      ...history,
      { role: 'user', content: text }
    ];
    const reply = await this.llm.chat(messages);
    this.memory.push(key, { role: 'user', content: text }, { role: 'assistant', content: reply });
    this.memory.save();
    return reply;
  }

  command(key, line) {
    const [cmd, ...rest] = line.split(/\s+/);
    switch (cmd.toLowerCase()) {
      case 'ping':
        return 'pong';
      case 'platforms':
        return 'Plateformes actives : ' + (this.platforms.join(', ') || 'aucune');
      case 'status':
        return (
          `Plateformes: ${this.platforms.join(', ') || 'aucune'} | LLM: ` +
          this.llm.list().map((m) => `${m.name}${m.active ? '*' : ''}`).join(', ') +
          ` | préfixe: ${this.prefix}`
        );
      case 'reset':
        this.memory.reset(key);
        this.memory.save();
        return 'Mémoire de cette conversation effacée.';
      case 'models':
        return 'Providers LLM : ' + this.llm.list().map((m) => `${m.name}${m.active ? ' (actif)' : ''} — ${m.model}`).join(' | ');
      case 'model': {
        const name = rest[0];
        if (!name) return `Usage: ${this.prefix}model <nom> (voir ${this.prefix}models)`;
        try {
          this.llm.setActive(name);
          return `Provider actif : ${name}`;
        } catch (e) {
          return e.message;
        }
      }
      case 'help':
        return [
          'Commandes :',
          `${this.prefix}ping`,
          `${this.prefix}status`,
          `${this.prefix}platforms`,
          `${this.prefix}models`,
          `${this.prefix}model <nom>`,
          `${this.prefix}reset`
        ].join(' ');
      default:
        return null;
    }
  }
}

module.exports = { Router };
