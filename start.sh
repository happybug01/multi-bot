#!/usr/bin/env bash
# Superviseur : redémarre le bot automatiquement s'il plante.
# Lancer en arrière-plan : nohup ./start.sh > bot.log 2>&1 &
cd "$(dirname "$0")"
mkdir -p data
while true; do
  node index.js
  echo "$(date -Iseconds) bot arrêté (code $?), redémarrage dans 5 s" >> data/supervisor.log
  sleep 5
done
