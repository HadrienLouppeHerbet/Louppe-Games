#!/usr/bin/env bash
# Installation (une seule fois) du serveur en direct de Dog Shepherd sur le VPS :
#   1. service systemd `ds-live` (port 3001, même utilisateur et mêmes variables que le site) ;
#   2. Caddy : /ds-live/* envoyé sur ce service, le reste toujours sur Next.js (port 3000).
# À lancer APRÈS une mise en ligne qui contient le serveur compilé (.ds-live/), depuis le PC :
#   ssh louppe-vps 'sudo bash -s' < scripts/setup-ds-live.sh
# Sans danger si on le relance : ce qui est déjà fait est laissé tel quel.
set -euo pipefail

ROOT=/srv/louppe-games
SITE_UNIT=/etc/systemd/system/louppe-games.service
UNIT=/etc/systemd/system/ds-live.service
CADDY=/etc/caddy/Caddyfile
JS=.ds-live/lib/dogshepherd/live/server.js

[ -f "$ROOT/current/$JS" ] || { echo "Pas de $ROOT/current/$JS : mets d'abord le site en ligne (deploy-vps.sh)."; exit 1; }
NODE=$(command -v node)

# --- 1. service ---
if [ ! -f "$UNIT" ]; then
  {
    echo "[Unit]"
    echo "Description=Dog Shepherd en direct (ds-live)"
    echo "After=network.target redis-server.service"
    echo
    echo "[Service]"
    echo "User=louppe"
    echo "WorkingDirectory=$ROOT/current"
    echo "ExecStart=$NODE $JS"
    echo "Restart=always"
    echo "RestartSec=2"
    echo "Environment=DS_LIVE_PORT=3001"
    # mêmes variables que le site (secret des sessions, NODE_ENV…)
    grep -E '^(Environment|EnvironmentFile)=' "$SITE_UNIT" || true
    echo
    echo "[Install]"
    echo "WantedBy=multi-user.target"
  } > "$UNIT"
  systemctl daemon-reload
  systemctl enable --now ds-live
  echo "Service ds-live créé."
else
  systemctl restart ds-live
  echo "Service ds-live déjà là : redémarré."
fi
sleep 1
echo "ds-live : $(curl -s http://127.0.0.1:3001/ds-live/health || echo 'ne répond pas')"

# --- 2. Caddy ---
if grep -q "ds-live" "$CADDY"; then
  echo "Caddy : déjà configuré."
else
  grep -q "reverse_proxy localhost:3000" "$CADDY" || { echo "Caddyfile inattendu (pas de « reverse_proxy localhost:3000 ») : rien changé."; exit 1; }
  cp "$CADDY" "$CADDY.avant-ds-live"
  sed -i 's|^\(\s*\)reverse_proxy localhost:3000|\1handle /ds-live/* {\n\1\treverse_proxy localhost:3001\n\1}\n\1handle {\n\1\treverse_proxy localhost:3000\n\1}|' "$CADDY"
  if ! grep -q "ds-live" "$CADDY"; then
    cp "$CADDY.avant-ds-live" "$CADDY"
    echo "Caddyfile inattendu (« reverse_proxy localhost:3000 » pas seul sur sa ligne) : rien changé. Contenu :"
    cat "$CADDY"
    exit 1
  fi
  if caddy validate --config "$CADDY" --adapter caddyfile >/dev/null 2>&1; then
    systemctl reload caddy
    echo "Caddy : /ds-live/* → port 3001 (ancienne config : $CADDY.avant-ds-live)."
  else
    cp "$CADDY.avant-ds-live" "$CADDY"
    echo "Caddy : configuration refusée par « caddy validate », ancienne remise. Rien changé."
    exit 1
  fi
fi
sleep 1
echo "Depuis Internet : $(curl -s https://louppe-games.com/ds-live/health || echo 'ne répond pas')"
