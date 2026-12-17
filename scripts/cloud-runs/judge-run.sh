#!/usr/bin/env bash
# Juzga una corrida terminada dentro de su sandbox: repite las puertas finales del proyecto SIN el agente (el juez de una
# corrida no es su informe) y deja el resultado en ~/workspace/gates.txt (`<puerta>=<código de salida>`, una por línea) y
# la salida de cada una en gates/<puerta>.log. Lo lanza cloud-runs.js; no está pensado para lanzarlo a mano.
#
#   bash judge-run.sh <app>
set -uo pipefail

APP="${1:?falta la app}"
WORKSPACE="$HOME/workspace"
PROJECT="$WORKSPACE/design/apps/$APP-react"
export TMPDIR="$WORKSPACE/tmp" CI=1
mkdir -p "$WORKSPACE/gates"
: > "$WORKSPACE/gates.txt"
cd "$PROJECT"
for gate in typecheck lint feel:check test build accept design:fidelity; do
  log="$WORKSPACE/gates/${gate//:/-}.log"
  npm run "$gate" > "$log" 2>&1
  echo "$gate=$?" >> "$WORKSPACE/gates.txt"
done
# La huella del agente: qué tocó desde el build (git, iniciado por provision-run.sh).
git add -A >/dev/null 2>&1
git diff --cached --name-status HEAD > "$WORKSPACE/footprint.txt" 2>/dev/null
echo "juicio terminado"
