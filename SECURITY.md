# Sécurité — MultiBot

## Ce qui ne doit JAMAIS être commité
- `config.json` (clés API LLM, tokens Discord/Telegram/Slack/Matrix, token du dashboard) — **gitignoré**, créé localement par `node setup.js` avec `chmod 600`
- `android/debug.keystore` — gitignoré (clé de signature debug régénérée en CI)
- `data/` (session WhatsApp `wa-auth`, mémoire) — gitignoré
- tout fichier `*.apk`, `*.log`, `dist/`

## Si le dépôt passe en public
- Aucun secret n'y est présent : `config.example.json` ne contient que des placeholders (`gsk_...`, `xoxb-...`, etc.)
- Les vraies clés restent uniquement sur l'appareil qui héberge le bot
- Le dashboard exposé sur Internet exige un token (`dashboard.token` dans `config.json`) : renouvelle-le si tu penses qu'il a fuité

## Signaler une fuite
Ouvre une issue privée / révoque immédiatement la clé concernée chez le provider (Groq, Google AI Studio, Discord, Telegram, Slack, Matrix) et régénère-la.
