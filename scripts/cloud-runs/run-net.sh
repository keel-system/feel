#!/usr/bin/env bash
# Lanza UNA red de feel-system dentro de un sandbox de la nube. Lo sube y lo ejecuta scripts/cloud-runs/nets.js; no está
# pensado para lanzarlo a mano.
#
#   bash run-net.sh <orden en base64>
#
# Espera en ~/workspace feel-system.tgz, el árbol de trabajo del host (también lo no commiteado).
#
# Deja en ~/workspace:
#   net.log                 la salida de la red
#   net.start / net.end     inicio y fin en UTC; net.exit, su código de salida
#   resources.log           una muestra por minuto: memoria usada (MB) y carga
#   setup.log               la salida de este script
set -euo pipefail

COMMAND="$(echo "${1:?falta la orden en base64}" | base64 -d)"
WORKSPACE="$HOME/workspace"
cd "$WORKSPACE"
exec > >(tee -a "$WORKSPACE/setup.log") 2>&1
step() { echo; echo "== $(date -u +%H:%M:%S) $*"; }

step "árbol de feel-system"
rm -rf feel-system && mkdir feel-system && tar -xzf feel-system.tgz -C feel-system
cd feel-system
step "dependencias (npm ci)"
npm ci --no-audit --no-fund >/dev/null
# En el sandbox /tmp es un tmpfs de la mitad de la RAM: los proyectos que generan las redes (os.tmpdir()) lo llenaban
# en keel-system. En el disco del sandbox, no.
export TMPDIR="$WORKSPACE/tmp"
mkdir -p "$TMPDIR"

step "muestreo de recursos (cada 60 s en resources.log)"
setsid nohup bash -c 'while true; do
  echo "$(date -u +%FT%TZ) $(free -m | awk "/^Mem:/{print \$3}") $(cut -d" " -f1 /proc/loadavg)"
  sleep 60
done' > "$WORKSPACE/resources.log" 2>/dev/null < /dev/null & disown

step "red: $COMMAND"
date -u +%FT%TZ > "$WORKSPACE/net.start"
printf '%s\n' "$COMMAND" > "$WORKSPACE/net.command"
# setsid + nohup: la red sobrevive al cierre de la sesión de `sbx exec` que la lanzó. La orden se lee de net.command
# para no reinterpretar sus comillas.
setsid nohup bash -lc "cd '$WORKSPACE/feel-system' && export TMPDIR='$TMPDIR' CI=1 && bash '$WORKSPACE/net.command' \
    > '$WORKSPACE/net.log' 2>&1; echo \$? > '$WORKSPACE/net.exit'; date -u +%FT%TZ > '$WORKSPACE/net.end'" \
  > /dev/null 2>&1 < /dev/null & disown
sleep 2
echo "red en marcha"
