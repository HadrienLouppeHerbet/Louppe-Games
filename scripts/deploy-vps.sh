#!/usr/bin/env bash
# Mise à jour du site sur le VPS, sans casser le site en ligne pendant la construction.
#
# Lancement depuis le PC (le script est envoyé au serveur, pas besoin qu'il y soit déjà) :
#   ssh louppe-vps 'sudo bash -s' < scripts/deploy-vps.sh
# Retour à la version précédente (déjà construite, instantané) :
#   ssh louppe-vps 'sudo bash -s -- --retour' < scripts/deploy-vps.sh
#
# Deux dossiers complets qui alternent, /srv/louppe-games/app et /srv/louppe-games/build, et un raccourci
# /srv/louppe-games/current vers celui qui est en ligne (le service démarre dans current).
# 1. La nouvelle version (origin/main) est construite dans l'AUTRE dossier : le site en ligne n'est pas touché,
#    et si la construction échoue il continue de tourner tel quel.
# 2. Construction réussie : current pointe vers le nouveau dossier, redémarrage (coupure de quelques secondes).
#    L'ancien dossier reste tel quel pour revenir en arrière.
# On ne copie pas la construction d'un dossier à l'autre : Next.js y écrit des chemins absolus.
#
# Pourquoi (09/12/2026) : construire dans le dossier du site pendant qu'il tourne mélange l'ancienne et la
# nouvelle version. L'ancien serveur a rempli le cache de pages (.next/server/route-cache) avec des pages qui
# demandaient des fichiers JavaScript disparus : classement et salles ne chargeaient plus.
set -euo pipefail

ROOT=/srv/louppe-games
SERVICE=louppe-games
UNIT=/etc/systemd/system/$SERVICE.service
as_louppe() { sudo -u louppe -H "$@"; }
# Depuis l'ancien VPS (OVH Canada), GitHub refusait la connexion au hasard environ une fois sur deux (constaté le
# 18/12/2026, pas le pare-feu du VPS) : on relance l'accès à GitHub jusqu'à 8 fois avant d'abandonner.
retry_github() {
  local n
  for n in 1 2 3 4 5 6 7 8; do
    "$@" && return 0
    echo "GitHub injoignable (essai $n/8), nouvel essai dans $((n * 2)) s…"
    sleep $((n * 2))
  done
  echo "GitHub reste injoignable : le site en ligne n'a pas été touché, relancer plus tard."
  return 1
}
cd /tmp

# --- installation, une seule fois : le service démarre dans current ---
if [ ! -L "$ROOT/current" ]; then
  ln -sfn "$ROOT/app" "$ROOT/current"
  chown -h louppe:louppe "$ROOT/current"
fi
if ! grep -q "^WorkingDirectory=$ROOT/current$" "$UNIT"; then
  sed -i "s|^WorkingDirectory=.*|WorkingDirectory=$ROOT/current|" "$UNIT"
  systemctl daemon-reload
fi

LIVE=$(readlink -f "$ROOT/current")
if [ "$LIVE" = "$ROOT/app" ]; then OTHER=$ROOT/build; else OTHER=$ROOT/app; fi

switch_to() {
  ln -sfn "$1" "$ROOT/current.tmp" && chown -h louppe:louppe "$ROOT/current.tmp" && mv -T "$ROOT/current.tmp" "$ROOT/current"
  systemctl restart "$SERVICE"
  # serveur en direct de Dog Shepherd (installé par scripts/setup-ds-live.sh) : les parties en cours sont coupées
  if systemctl is-enabled --quiet ds-live 2>/dev/null; then
    systemctl restart ds-live
    sleep 1
    echo "ds-live : $(curl -s http://127.0.0.1:3001/ds-live/health || echo 'ne répond pas')"
  fi
  local code=000
  for i in $(seq 1 15); do
    sleep 1
    code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ || true)
    [ "$code" = "200" ] && break
  done
  echo "En ligne depuis $1 : $(as_louppe git -C "$1" log --oneline -1) (accueil : HTTP $code)"
}

if [ "${1:-}" = "--retour" ]; then
  [ -d "$OTHER/.next" ] || { echo "Pas de version précédente construite dans $OTHER"; exit 1; }
  switch_to "$OTHER"
  exit 0
fi

# --- 1. construction dans l'autre dossier ---
if [ ! -d "$OTHER/.git" ]; then
  retry_github as_louppe git clone -q "$(as_louppe git -C "$LIVE" remote get-url origin)" "$OTHER"
fi
retry_github as_louppe git -C "$OTHER" fetch -q origin main
as_louppe git -C "$OTHER" reset -q --hard origin/main
echo "Construction dans $OTHER de : $(as_louppe git -C "$OTHER" log --oneline -1)"
LOG=$(mktemp /tmp/louppe-build.XXXXXX.log)
as_louppe bash -c "cd '$OTHER' && npm ci --silent && rm -rf .next/server/route-cache && npm run build" > "$LOG" 2>&1 || {
  echo "ÉCHEC de la construction : le site en ligne n'a pas été touché. Fin du journal ($LOG) :"
  tail -30 "$LOG"
  exit 1
}

# --- 2. bascule ---
switch_to "$OTHER"
