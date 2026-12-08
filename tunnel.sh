#!/usr/bin/env bash
# Tunnel Internet GRATUIT vers le dashboard local (Cloudflare quick tunnel).
# Aucun besoin d'ouvrir de port sur ta box : cloudflared crée une URL publique HTTPS.
# Usage : ./tunnel.sh [port]     (port par défaut : 8787)
# Puis ouvre depuis n'importe où :  https://<url-affichée>.trycloudflare.com/?token=TON_TOKEN
set -e
cd "$(dirname "$0")"
PORT="${1:-8787}"

OS="$(uname -s)"; ARCH="$(uname -m)"
case "$OS" in
  Darwin) CF_OS=darwin ;;
  Linux)  CF_OS=linux ;;
  *) echo "OS non supporté par ce script : $OS (voir https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)"; exit 1 ;;
esac
case "$ARCH" in
  arm64|aarch64) CF_ARCH=arm64 ;;
  *) CF_ARCH=amd64 ;;
esac

if command -v cloudflared >/dev/null 2>&1; then
  CF=cloudflared
else
  echo "Téléchargement de cloudflared (${CF_OS}-${CF_ARCH})..."
  curl -sL -o /tmp/cloudflared "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-${CF_OS}-${CF_ARCH}"
  chmod +x /tmp/cloudflared
  CF=/tmp/cloudflared
fi

echo "=============================================================="
echo " Tunnel vers http://127.0.0.1:${PORT}"
echo " → copie l'URL https://....trycloudflare.com affichée ci-dessous"
echo " → ouvre-la depuis n'importe quel appareil avec :  ?token=TON_TOKEN_DASHBOARD"
echo "   (le token est dans config.json > dashboard.token, créé par node setup.js)"
echo " URL fixe possible gratuitement en ajoutant ton propre domaine sur Cloudflare."
echo "=============================================================="
exec "$CF" tunnel --url "http://127.0.0.1:${PORT}"
