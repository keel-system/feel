#!/usr/bin/env bash
# Juzga una corrida terminada dentro de su sandbox: repite las puertas finales del proyecto SIN el agente (el juez de una
# corrida no es su informe) y deja el resultado en ~/workspace/gates.txt (`<puerta>=<código de salida>`, una por línea) y
# la salida de cada una en gates/<puerta>.log. Lo lanza cloud-runs.js; no está pensado para lanzarlo a mano.
#
#   bash judge-run.sh <app> [react|angular|astro]
set -uo pipefail

APP="${1:?falta la app}"
GENERATOR="${2:-react}"
WORKSPACE="$HOME/workspace"
PROJECT="$WORKSPACE/design/apps/$APP-$GENERATOR"
export TMPDIR="$WORKSPACE/tmp" CI=1
mkdir -p "$WORKSPACE/gates"
: > "$WORKSPACE/gates.txt"
# Un sandbox reanudado tras detenerse pierde /etc/hosts y no resuelve localhost (EAI_AGAIN: los servidores de la
# aceptación no arrancan; medido el 2026-12-17).
getent hosts localhost >/dev/null || printf '127.0.0.1 localhost\n::1 localhost\n' | sudo tee /etc/hosts >/dev/null
# El agente puede dejar vivos servidores de sus pruebas (vite preview, el servidor de mocks): con los puertos 4317 y 4318
# ocupados, la aceptación y la puerta no arrancan (offering, 2026-12-17). El juez empieza limpio.
pkill -f 'vite preview|vite.js preview|ng serve|dist/server/entry|mock-server|playwright' 2>/dev/null || true
sleep 2
cd "$PROJECT"
# Las propias de un generador (lib/generators.js, OWN_GATES).
own=()
[ "$GENERATOR" = astro ] && own=(js:budget)
for gate in typecheck lint feel:check test build accept design:fidelity ${own[@]+"${own[@]}"}; do
  log="$WORKSPACE/gates/${gate//:/-}.log"
  # La app terminada: sin secciones custom por dibujar.
  extra=()
  [ "$gate" = feel:check ] && extra=(-- --complete)
  npm run "$gate" ${extra[@]+"${extra[@]}"} > "$log" 2>&1
  echo "$gate=$?" >> "$WORKSPACE/gates.txt"
done
# La huella del agente: qué tocó desde el build (git, iniciado por provision-run.sh).
git add -A >/dev/null 2>&1
git diff --cached --name-status HEAD > "$WORKSPACE/footprint.txt" 2>/dev/null
echo "juicio terminado"
