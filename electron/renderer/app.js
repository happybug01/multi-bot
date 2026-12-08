// Interface de contrôle de MultiBot (renderer). Zéro framework, 100 % dynamique.
/* global api */

const PLATFORMS = [
  { key: 'whatsapp', icon: '🟢', label: 'WhatsApp', fields: [
    { k: 'allowedNumbers', label: 'Numéros autorisés (33…)', type: 'text', join: true },
    { k: 'respondToGroups', label: 'Répondre aux groupes', type: 'bool' }
  ]},
  { key: 'discord', icon: '💬', label: 'Discord', fields: [
    { k: 'token', label: 'Token (MT…)', type: 'text' }
  ]},
  { key: 'telegram', icon: '✈️', label: 'Telegram', fields: [
    { k: 'token', label: 'Token @BotFather', type: 'text' }
  ]},
  { key: 'matrix', icon: '🔮', label: 'Matrix', fields: [
    { k: 'homeserverUrl', label: 'Homeserver', type: 'text' },
    { k: 'accessToken', label: 'Access token (syt…)', type: 'text' }
  ]},
  { key: 'irc', icon: '🌐', label: 'IRC', fields: [
    { k: 'server', label: 'Serveur', type: 'text' },
    { k: 'port', label: 'Port', type: 'number' },
    { k: 'nick', label: 'Nick', type: 'text' },
    { k: 'channels', label: 'Salons (#a,#b)', type: 'text', join: true }
  ]},
  { key: 'slack', icon: '🟥', label: 'Slack', fields: [
    { k: 'token', label: 'Bot token (xoxb…)', type: 'text' },
    { k: 'appToken', label: 'App token (xapp…)', type: 'text' }
  ]}
];

const PROVIDER_TYPES = ['openai-compatible', 'gemini'];

let config = null;
const $ = (id) => document.getElementById(id);

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.add('hidden'), 3500);
}

function appendLog(line) {
  const logs = $('logs');
  logs.textContent += line + '\n';
  logs.scrollTop = logs.scrollHeight;
}

// ---------- rendu dynamique ----------
function render() {
  $('prefix').value = config.prefix || '!';
  $('systemPrompt').value = config.systemPrompt || '';
  renderProviders();
  renderPlatforms();
}

function renderProviders() {
  const box = $('providers');
  box.innerHTML = '';
  config.llm = config.llm || { active: '', providers: [] };
  config.llm.providers.forEach((p, idx) => {
    const div = document.createElement('div');
    div.className = 'provider';
    div.innerHTML = `
      <label>Actif <input type="radio" name="activeProvider" ${config.llm.active === p.name ? 'checked' : ''} data-idx="${idx}" /></label>
      <label>Nom <input type="text" data-f="name" value="${esc(p.name)}" data-idx="${idx}" /></label>
      <label>Type <select data-f="type" data-idx="${idx}">${PROVIDER_TYPES.map(t => `<option ${p.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Clé API <input type="text" data-f="apiKey" value="${esc(p.apiKey)}" data-idx="${idx}" placeholder="${esc(p.type === 'gemini' ? 'AIza…' : 'gsk… / sk-or…')}" /></label>
      <label>Modèle <input type="text" data-f="model" value="${esc(p.model)}" data-idx="${idx}" /></label>
      ${p.type === 'openai-compatible' || !p.type ? `<label>baseUrl <input type="text" data-f="baseUrl" value="${esc(p.baseUrl || '')}" data-idx="${idx}" /></label>` : ''}
      <button class="small danger" data-del="${idx}">✕</button>`;
    box.appendChild(div);
  });
  box.querySelectorAll('input[data-f]').forEach((el) => {
    el.addEventListener('input', () => {
      const p = config.llm.providers[+el.dataset.idx];
      p[el.dataset.f] = el.value;
    });
  });
  box.querySelectorAll('select[data-f]').forEach((el) => {
    el.addEventListener('change', () => {
      const p = config.llm.providers[+el.dataset.idx];
      p[el.dataset.f] = el.value;
      renderProviders();
    });
  });
  box.querySelectorAll('input[name="activeProvider"]').forEach((el) => {
    el.addEventListener('change', () => {
      config.llm.active = config.llm.providers[+el.dataset.idx].name;
    });
  });
  box.querySelectorAll('[data-del]').forEach((el) => {
    el.addEventListener('click', () => {
      config.llm.providers.splice(+el.dataset.del, 1);
      renderProviders();
    });
  });
}

function renderPlatforms() {
  const box = $('platforms');
  box.innerHTML = '';
  for (const p of PLATFORMS) {
    const cfg = (config[p.key] = config[p.key] || {});
    const div = document.createElement('div');
    div.className = 'plat';
    const fieldsHtml = p.fields.map((f) => {
      const v = Array.isArray(cfg[f.k]) ? cfg[f.k].join(',') : cfg[f.k] ?? '';
      if (f.type === 'bool') {
        return `<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-p="${p.key}" data-f="${f.k}" ${cfg[f.k] ? 'checked' : ''} /> ${f.label}</label>`;
      }
      return `<label>${f.label}<input type="${f.type || 'text'}" data-p="${p.key}" data-f="${f.k}" data-join="${f.join ? 1 : 0}" value="${esc(String(v))}" /></label>`;
    }).join('');
    div.innerHTML = `
      <div class="plat-head">
        <span class="icon">${p.icon}</span><b>${p.label}</b>
        <label class="switch" title="Activer ${p.label}">
          <input type="checkbox" data-p="${p.key}" data-f="enabled" ${cfg.enabled ? 'checked' : ''} />
          <span class="slider"></span>
        </label>
      </div>
      <div class="fields">${fieldsHtml}</div>`;
    box.appendChild(div);
  }
  box.querySelectorAll('input[data-p]').forEach((el) => {
    el.addEventListener('change', () => {
      const target = config[el.dataset.p];
      if (el.type === 'checkbox') target[el.dataset.f] = el.checked;
      else if (el.dataset.join) target[el.dataset.f] = el.value.split(',').map((s) => s.trim()).filter(Boolean);
      else if (el.type === 'number') target[el.dataset.f] = Number(el.value);
      else target[el.dataset.f] = el.value;
    });
  });
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------- statut / événements ----------
function setStatus(s) {
  const b = $('botStatus');
  if (s.running) {
    b.textContent = 'Bot en cours ▶';
    b.className = 'badge badge-on';
    $('btnToggleBot').textContent = '⏹ Arrêter';
  } else {
    b.textContent = 'Bot arrêté';
    b.className = 'badge badge-off';
    $('btnToggleBot').textContent = '▶ Démarrer';
  }
}

function handleUpdate(u) {
  const banner = $('updateBanner');
  const txt = $('updateText');
  const btn = $('btnInstallUpdate');
  if (u.state === 'available') {
    banner.classList.remove('hidden');
    txt.textContent = `⬇️ Mise à jour v${u.version} disponible — téléchargement…`;
    btn.classList.add('hidden');
  } else if (u.state === 'progress') {
    txt.textContent = `⬇️ Téléchargement v${u.version} : ${u.percent}%`;
  } else if (u.state === 'downloaded') {
    txt.textContent = `✅ v${u.version} téléchargée.`;
    btn.classList.remove('hidden');
  } else if (u.state === 'error') {
    banner.classList.remove('hidden');
    txt.textContent = 'MàJ : ' + u.message;
    btn.classList.add('hidden');
  }
}

// ---------- init ----------
async function init() {
  config = await api.loadConfig();
  render();
  setStatus(await api.getStatus());

  // premier lancement : invite à renseigner une vraie clé API dans l'UI
  const hasKey = (config.llm?.providers || []).some(
    (p) => p.apiKey && !/^(gsk_\.\.\.|AIza\.\.\.)$/.test(p.apiKey)
  );
  if (!hasKey) toast('👇 Premier lancement : colle ta clé API LLM gratuite (Groq / Gemini) dans la section 🧠, puis Enregistrer');

  api.onLog(appendLog);
  api.onStatus(setStatus);
  api.onUpdate(handleUpdate);
  api.onQr((dataUrl) => {
    $('qrImg').src = dataUrl;
    $('qrModal').classList.remove('hidden');
  });

  $('prefix').addEventListener('input', (e) => { config.prefix = e.target.value; });
  $('systemPrompt').addEventListener('input', (e) => { config.systemPrompt = e.target.value; });

  $('btnAddProvider').addEventListener('click', () => {
    config.llm.providers.push({ name: 'provider' + (config.llm.providers.length + 1), type: 'openai-compatible', apiKey: '', baseUrl: 'https://api.groq.com/openai/v1/chat/completions', model: 'llama-3.3-70b-versatile' });
    renderProviders();
  });

  $('btnSave').addEventListener('click', async () => {
    const r = await api.saveConfig(config);
    toast(r.ok ? '✅ Config enregistrée (bot redémarré si en cours)' : '❌ Erreur: ' + r.message);
  });

  $('btnToggleBot').addEventListener('click', async () => {
    const s = await api.getStatus();
    if (s.running) { await api.stopBot(); toast('Bot arrêté'); }
    else { await api.startBot(); toast('Bot démarré'); }
  });

  $('btnDoctor').addEventListener('click', async () => {
    appendLog('--- 🩺 doctor ---');
    const r = await api.runDoctor();
    (r.output || r.message || '').split('\n').forEach(appendLog);
  });

  $('btnUpdate').addEventListener('click', async () => {
    const r = await api.checkUpdates();
    toast(r.ok ? `Vérification MàJ : v${r.version ?? 'à jour'}` : r.message);
  });

  $('btnInstallUpdate').addEventListener('click', () => api.installUpdate());
  $('btnCloseQr').addEventListener('click', () => $('qrModal').classList.add('hidden'));
  $('btnClearLogs').addEventListener('click', () => { $('logs').textContent = ''; });
}

init();
