const { logger } = require('./logger');

// Provider "openai-compatible" : Groq, OpenRouter, Mistral, Cerebras, etc.
async function callOpenAICompatible(p, messages) {
  const res = await fetch(p.baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + p.apiKey
    },
    body: JSON.stringify({ model: p.model, messages })
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${p.name} HTTP ${res.status}: ${body.slice(0, 200)}`);
  const d = JSON.parse(body);
  const out = d.choices?.[0]?.message?.content;
  if (!out) throw new Error(`${p.name}: réponse vide`);
  return out;
}

// Provider Google Gemini (API AI Studio, gratuite).
async function callGemini(p, messages) {
  const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent?key=${p.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents, ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}) })
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${p.name} HTTP ${res.status}: ${body.slice(0, 200)}`);
  const d = JSON.parse(body);
  const out = d.candidates?.[0]?.content?.parts?.map((x) => x.text).join('');
  if (!out) throw new Error(`${p.name}: réponse vide`);
  return out;
}

class LLM {
  // cfg.providers : [{ name, type: 'openai-compatible'|'gemini', apiKey, baseUrl?, model }]
  // cfg.active : nom du provider utilisé en priorité. Les autres servent de fallback.
  constructor(cfg = {}) {
    this.providers = cfg.providers || [];
    if (!this.providers.length) throw new Error('Aucun provider LLM dans config.json (llm.providers).');
    this.active = cfg.active || this.providers[0].name;
    if (process.env.LLM_KEY) {
      const a = this.providers.find((p) => p.name === this.active);
      if (a) a.apiKey = process.env.LLM_KEY;
    }
  }

  list() {
    return this.providers.map((p) => ({ name: p.name, model: p.model, active: p.name === this.active }));
  }

  setActive(name) {
    if (!this.providers.find((p) => p.name === name)) throw new Error('Provider inconnu: ' + name);
    this.active = name;
  }

  async chat(messages) {
    const order = [this.active, ...this.providers.map((p) => p.name).filter((n) => n !== this.active)];
    let lastErr = null;
    for (const name of order) {
      const p = this.providers.find((x) => x.name === name);
      if (!p || !p.apiKey || p.apiKey.startsWith('gsk_...') || p.apiKey.startsWith('AIza...')) continue;
      try {
        return p.type === 'gemini' ? await callGemini(p, messages) : await callOpenAICompatible(p, messages);
      } catch (e) {
        lastErr = e;
        logger.warn(`LLM "${name}" a échoué (${e.message}) — fallback sur le suivant.`);
      }
    }
    throw lastErr || new Error('Aucun provider LLM disponible (vérifie tes clés API).');
  }
}

module.exports = { LLM };
