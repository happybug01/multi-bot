# multi-bot — ton bot perso multi-plateformes, self-hosted et gratuit

> Dépôt privé : **https://github.com/happybug01/multi-bot** — l'APK Android est dans les **Releases** (téléchargement direct). Mises à jour auto de l'appli desktop via ce dépôt (GitHub Releases).
>
> **CI/CD** : `.github/workflows/release.yml` construit automatiquement à chaque push sur `main` : macOS (dmg+zip), Windows (exe NSIS), Linux (AppImage+deb) via electron-builder, et l'APK Android via Gradle — le tout publié dans la **Release vX.Y.Z**. Suivi des builds : onglet **Actions** du dépôt.

## 🌍 Page de téléchargement
**https://happybug01.github.io/multi-bot/** — liste automatiquement toutes les releases (APK Android, dmg macOS, exe Windows, AppImage/deb Linux) avec boutons de téléchargement direct. Déployée automatiquement par `.github/workflows/pages.yml` (GitHub Pages, dossier `docs/`).

## 📥 Étapes rapides (Android)
0. **Android 9 (API 28) minimum** requis — l'APK est compilé avec `minSdk 28` (vérifié dans le manifeste de l'APK : `sdkVersion:'28'`).
1. Va sur la page des releases : https://github.com/happybug01/multi-bot/releases → release **v1.0.3**.
2. **⬇️ Lien direct de l'APK** : https://github.com/happybug01/multi-bot/releases/download/v1.0.3/MultiBot-v1.0.3.apk → télécharge `MultiBot-v1.0.3.apk` sur ton téléphone et installe-le (autorise « installer des applis inconnues » une fois).
3. Installe **Termux** (obligatoire, le bot a besoin de Node.js) : F-Droid → https://f-droid.org/packages/com.termux/ ou GitHub officiel → https://github.com/termux/termux-app/releases (la version Play Store est cassée).
4. Ouvre **MultiBot** → étape ② « ⚙️ Installer & démarrer automatiquement » → étape ③ configure dans le tableau de bord (clé API IA gratuite Groq/Gemini, plateformes, QR WhatsApp, 💾 Enregistrer). Aucune ligne de commande à taper.

**Installeurs desktop** (même release v1.0.3) : `MultiBot-1.0.3-arm64.dmg` (macOS), `MultiBot-Setup-1.0.1.exe` (Windows), `MultiBot-1.0.3.AppImage` / `.deb` (Linux) — même page Releases.

Une petite appli Node.js sur un vieil appareil branché 24/7, qui relie **6 plateformes** à un LLM gratuit :
WhatsApp, Discord, Telegram, Matrix (Element), IRC, Slack. Chacune s'active indépendamment.

## Plateformes et comment obtenir les identifiants (tous gratuits, sans carte)

| Plateforme | Fichier | Identifiants | Comment les obtenir |
|---|---|---|---|
| **WhatsApp** (compte pro) | `platforms/whatsapp.js` | aucun token | QR au 1er lancement (WhatsApp > Appareils liés), session persistée ensuite |
| **Discord** | `platforms/discord.js` | `token` | discord.com/developers/applications → Bot → token ; activer l'intent **Message Content** |
| **Telegram** | `platforms/telegram.js` | `token` | @BotFather sur Telegram → `/newbot` |
| **Matrix/Element** | `platforms/matrix.js` | `accessToken` | Element (app.element.io) → Paramètres → Aide & à propos → Access Token |
| **IRC** | `platforms/irc.js` | aucun (nick + salons) | ex. irc.libera.chat:6697, salon `#test` |
| **Slack** | `platforms/slack.js` | `token` (xoxb) + `appToken` (xapp) | api.slack.com/apps → Socket Mode activé, scope `connections:write` |

Telegram, Matrix et IRC n'ajoutent **aucune dépendance** (HTTP/TCP natifs) ; Slack ajoute `@slack/bolt` (le plus lourd en RAM — désactive-le si l'appareil est très faible).

## Arborescence
```
multi-bot/
  index.js                  # démarre les plateformes avec enabled: true
  start.sh                  # superviseur : redémarre le bot s'il plante
  config.example.json → config.json   # TA config (secrets, chmod 600, gitignoré)
  src/
    config.js / logger.js
    llm.js                  # multi-providers LLM + fallback automatique
    memory.js               # mémoire de conversation persistante (data/memory.json)
    router.js               # commandes internes
    platforms/              # whatsapp.js, discord.js, telegram.js, matrix.js, irc.js, slack.js
  data/                     # sessions WhatsApp + mémoire (auto)
```

## 🚀 Démarrage — AUCUN terminal requis

**Windows / macOS / Linux** : installe l'appli (`dist/MultiBot-Setup.exe`, `.dmg`, `.AppImage`), double-clique, remplis les champs dans la fenêtre (clé API de l'IA, plateformes), clic sur **▶ Démarrer**. Le QR WhatsApp s'affiche dans l'appli. C'est tout.

**Android** — guide en 3 étapes affiché dans l'appli elle-même :
1. **Installe Termux** (obligatoire : le bot a besoin de Node.js, que Termux fournit sans root). ⚠️ la version Play Store est cassée : prends-la sur **F-Droid** (https://f-droid.org/packages/com.termux/) **ou** les **releases GitHub officiels** (https://github.com/termux/termux-app/releases) — les deux liens sont dans l'appli.
2. Appuie sur **« ⚙️ Installer & démarrer automatiquement »** : l'appli copie le bot embarqué dans l'APK, installe Node + les dépendances et lance le bot en arrière-plan. Rien à taper (une seule permission Android à valider).
3. Configure dans le tableau de bord qui s'ouvre : clé API IA gratuite (Groq/Gemini), plateformes à cocher + identifiants, QR WhatsApp, puis 💾 Enregistrer. Un guide rapide est aussi intégré en haut du tableau de bord.

---

## Installation manuelle (mode CLI, optionnel)
1. Copie le dossier sur le vieil appareil (USB, git, Syncthing).
2. Node.js 18+ : smartphone Android → Termux (F-Droid) `pkg install nodejs` ; vieux PC → Lubuntu + binaire Node 20.
3. `npm install`
4. **Une seule commande de config** : `node setup.js` (ou juste `node index.js` directement — sans config.json, l'assistant se lance tout seul). Il te pose des questions (Entrée = valeur proposée) : clés LLM, plateformes à activer, tokens… et écrit `config.json` (chmod 600 automatique). Relance-le pour modifier.
5. **Vérification en une commande** : `node doctor.js` → teste chaque clé LLM (vraie requête "OK") et chaque plateforme (Telegram getMe, Matrix whoami, Discord login, Slack auth.test, IRC 001, session WhatsApp) et affiche ✅/❌.
6. `node index.js` pour lancer (ou `nohup ./start.sh > bot.log 2>&1 &` pour le laisser tourner tout seul, avec redémarrage auto).

Aucun édition de JSON à la main n'est nécessaire. `config.example.json` reste là comme référence si tu préfères éditer à la main.

## 🌐 Accès par Internet (sans ouvrir de port sur ta box)
Le tableau de bord tourne en local (`127.0.0.1:8787`), mais tu peux le rendre accessible de n'importe où grâce à un **tunnel gratuit Cloudflare** (aucun besoin de toucher à ta box / pas de redémarrage de routeur) :

1. `node setup.js` → réponds **oui** à « Exposer le tableau de bord sur Internet » → un **token** est généré automatiquement (`config.json > dashboard.token`).
2. Lance le bot (`node index.js` ou `./start.sh`), puis dans un autre terminal : **`./tunnel.sh`** → il affiche une URL publique du type `https://xxxx.trycloudflare.com`.
3. Depuis n'importe quel appareil (téléphone, PC...), ouvre : **`https://xxxx.trycloudflare.com/?token=TON_TOKEN`** — c'est le tableau de bord complet (config, logs, QR WhatsApp, doctor).
4. Dans l'**appli Android**, colle cette URL (avec `?token=…`) dans le champ « 🌐 Accès par Internet » de l'étape ③ → l'appli pilote le bot à distance.

🔒 **Sécurité** : si `dashboard.expose` est activé, le bot **refuse** d'écouter sur autre chose que 127.0.0.1 sans token. Le token = accès total au bot : ne le partage pas, renouvelle-le en le changeant dans `config.json`. Le tunnel Cloudflare chiffre tout en HTTPS. Pour une URL fixe (au lieu du `trycloudflare.com` aléatoire), ajoute gratuitement ton propre domaine sur Cloudflare.

## Fermer / rouvrir
La session WhatsApp est persistée dans `data/wa-auth` : **aucun QR après le 1er lancement**, fermer/rouvrir l'appli ou redémarrer l'appareil ne change rien (tant que `data/` est conservé). `start.sh` relance même le processus automatiquement en cas de crash.

## Commandes (disponibles sur toutes les plateformes)
| Commande | Effet |
|---|---|
| `!ping` | le bot répond |
| `!status` | plateformes actives + LLM actif + préfixe |
| `!platforms` | liste les plateformes actives |
| `!models` / `!model groq` | liste / change de provider LLM à chaud |
| `!reset` | efface la mémoire de la conversation en cours |

## Ajouter une 7e plateforme
Un fichier dans `src/platforms/` qui exporte `createXxxPlatform(cfg, router)` retournant
`{ name, start(), send(chatId, text), stop() }` : à chaque message reçu, appelle
`router.onMessage({ platform, chatId, fromId, text })` et envoie la réponse avec `send`.
 Branche-le dans le dictionnaire `builders` de `index.js` et ajoute une section dans la config.

## 📱 Android

Deux façons, du plus léger au plus « appli » :

**A) Mode Termux (recommandé sur vieux téléphone)** — le plus léger :
1. Installe **Termux depuis F-Droid** (pas le Play Store).
2. Copie le dossier `multi-bot` dans `~/multi-bot` (Syncthing, USB, git…).
3. `pkg update && pkg install nodejs`, `npm install`, `node setup.js` (ou `node index.js` direct).
4. `nohup ./start.sh > bot.log 2>&1 &` + `termux-wake-lock` + téléphone branché 24/7.
5. Le bot ouvre un **dashboard web local** : `http://127.0.0.1:8787` (ouvre-le dans Chrome Android) — toggles, tokens, logs, QR WhatsApp, bouton Doctor.

**B) Vraie appli APK** (projet complet dans `android/`) :
- Ouvre `android/` dans **Android Studio** (ou `./gradlew assembleRelease` avec le SDK installé) → génère `MultiBot-v1.0.3.apk`.
- L'appli fait 3 choses : **WebView sur le dashboard** `127.0.0.1:8787`, **service de premier plan** qui garde le CPU et le WiFi allumés 24/7 (wakelock + WiFi lock, relancé au boot), et un bouton **"▶ Démarrer le bot dans Termux"** (intent `RUN_COMMAND`).
- Le bot Node tourne dans Termux (option A), l'APK sert de panneau de contrôle + maintien éveillé.

## 🖥️ Application desktop (Windows / macOS / Linux)

Le projet embarque une **vraie appli graphique** (Electron) en plus du mode CLI :
- **Interface simple et dynamique** : toggles pour activer chaque plateforme, champs pour les tokens/clés, ajout/suppression de providers LLM, bouton Enregistrer, Démarrer/Arrêter, Doctor, logs en direct, **QR WhatsApp affiché dans l'appli** (plus besoin du terminal), bannière de mise à jour.
- Le bot tourne en processus fils dans l'appli ; la config vit dans le dossier userData de l'app (`config.json`, chmod 600).
- Sur un **vieil appareil trop faible pour Electron**, garde le mode CLI (`./start.sh`) — plus léger.

### Lancer en développement
```bash
npm install
npm run app          # ouvre la fenêtre
```

### Compiler les installeurs par OS
```bash
npm run dist
```
Génère dans `dist/` :
- **Windows** : `MultiBot-Setup-x.y.z.exe` (NSIS oneClick)
- **macOS** : `MultiBot-x.y.z.dmg` (+ zip pour Sparkle)
- **Linux** : `MultiBot-x.y.z.AppImage` + `.deb`

### Système de mise à jour (supprime l'ancienne version)
- `electron-updater` vérifie les mises à jour au lancement (GitHub Releases — remplace `owner`/`repo` dans `package.json > build.publish`, ou mets `MULTIBOT_UPDATE_URL=https://ton-serveur/maj` pour un serveur perso avec `latest.yml`/`latest-mac.yml`/`latest-linux.yml`).
- L'appli télécharge la MàJ en arrière-plan, affiche une bannière, et au clic sur **"Redémarrer & installer"** : l'installeur remplace l'ancienne version (NSIS oneClick / Sparkle / AppImage) **et le code supprime les anciennes versions** (dossiers `app-x.y.z` voisins de l'exécutable + résidus `updates/`).
- Publier une nouvelle version : bump `version` dans `package.json`, `npm run publish` (pousse la release GitHub + les installeurs).

## Sécurité & anti-ban
- `config.json` = secrets : `chmod 600`, jamais commité (`.gitignore` OK).
- WhatsApp non officiel (Baileys) : risque de ban du numéro ; garde `allowedNumbers` sur toi seul, laisse le délai aléatoire (`replyDelayMs`), groupes désactivés par défaut.
- Tes conversations ne transitent que par l'API du LLM que tu as choisie.
