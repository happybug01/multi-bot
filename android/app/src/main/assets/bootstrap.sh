#!/data/data/com.termux/files/usr/bin/bash
# Lancé AUTOMATIQUEMENT par l'appli MultiBot via Termux RUN_COMMAND.
# Aucune saisie manuelle requise : installe Node, copie le bot, démarre.
set -e
export PREFIX=/data/data/com.termux/files/usr

pkg update -y >/dev/null 2>&1 || true
pkg install -y nodejs >/dev/null 2>&1 || true

mkdir -p ~/multi-bot
if [ -n "$BOT_ASSETS" ] && [ -d "$BOT_ASSETS" ]; then
  cp -r "$BOT_ASSETS"/. ~/multi-bot/
fi
cd ~/multi-bot

if [ ! -d node_modules ]; then
  # --omit=dev : n'installe PAS Electron/electron-builder (inutiles et lourds sur Android)
  npm install --omit=dev --no-audit --no-fund
fi
if [ ! -f config.json ]; then
  cp config.example.json config.json
fi
chmod 600 config.json 2>/dev/null || true

nohup ./start.sh > bot.log 2>&1 &
echo BOOTSTRAP_OK
