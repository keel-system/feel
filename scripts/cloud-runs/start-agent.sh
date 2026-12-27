#!/usr/bin/env bash
# Lanza el agente de UNA corrida ya preparada por provision-run.sh. Va aparte porque, entre preparar y lanzar, el usuario
# autoriza Figma. Lo sube y lo ejecuta scripts/cloud-runs/cloud-runs.js; no está pensado para lanzarlo a mano.
#
#   bash start-agent.sh <app> --generator <react|angular|astro> --model <id>
#
# Deja en ~/workspace:
#   agent.jsonl / .err        lo que hace el agente (stream-json de `claude -p`)
#   agent.start / .end        inicio y fin en UTC; agent.exit, su código de salida
#   resources.log             una muestra por minuto: memoria usada (MB) y carga
set -euo pipefail

APP="${1:?falta la app}"
shift
GENERATOR=""
MODEL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --generator) GENERATOR="$2"; shift 2 ;;
    *) echo "argumento desconocido: $1" >&2; exit 2 ;;
  esac
done
: "${GENERATOR:?falta --generator}" "${MODEL:?falta --model}"

WORKSPACE="$HOME/workspace"
exec > >(tee -a "$WORKSPACE/run.log") 2>&1
step() { echo; echo "== $(date -u +%H:%M:%S) $*"; }
export TMPDIR="$WORKSPACE/tmp"
cd "$WORKSPACE/design/apps/$APP-$GENERATOR"
if pgrep -f "claude -p" > /dev/null; then echo "ya hay un agente en marcha" >&2; exit 1; fi
# Sin /etc/hosts no se resuelve localhost y no arrancan los servidores de la aceptación (judge-run.sh).
getent hosts localhost >/dev/null || printf '127.0.0.1 localhost\n::1 localhost\n' | sudo tee /etc/hosts >/dev/null

step "muestreo de recursos (cada 60 s en resources.log)"
setsid nohup bash -c 'while true; do
  echo "$(date -u +%FT%TZ) $(free -m | awk "/^Mem:/{print \$3}") $(cut -d" " -f1 /proc/loadavg)"
  sleep 60
done' > "$WORKSPACE/resources.log" 2>/dev/null < /dev/null & disown

step "agente: /feel-generate-$GENERATOR ($MODEL)"
date -u +%FT%TZ > "$WORKSPACE/agent.start"
# En un archivo, no en la línea de órdenes: el agente para sus servidores con `pgrep -f "astro.*dev"`, y ese patrón encontraba
# aquí «…-astro … < /dev/null» y mataba este envoltorio, sin código de salida ni hora de fin (tienda, 2026-12-26).
# CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0: si el orquestador cierra su turno con un subagente aún en marcha, `claude -p`
# espera a que termine (keel-system, 2026-12-09).
# ENABLE_CLAUDEAI_MCP_SERVERS=false: sin los conectores de claude.ai de la cuenta (correo, Drive…), que el agente podría usar
# sin pedir permiso; el MCP de Figma está registrado aparte y sigue.
cat > "$WORKSPACE/run-agent.sh" <<EOF
cd '$PWD'
export TMPDIR='$TMPDIR' CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 ENABLE_CLAUDEAI_MCP_SERVERS=false
claude -p '/feel-generate-$GENERATOR' --dangerously-skip-permissions --model '$MODEL' --output-format stream-json --verbose \
  < /dev/null > '$WORKSPACE/agent.jsonl' 2> '$WORKSPACE/agent.err'
echo \$? > '$WORKSPACE/agent.exit'
date -u +%FT%TZ > '$WORKSPACE/agent.end'
EOF
# setsid + nohup: el agente sobrevive al cierre de la sesión de `sbx exec`. El envoltorio trabaja fuera del proyecto.
(cd "$WORKSPACE" && setsid nohup bash -l run-agent.sh > /dev/null 2>&1 < /dev/null & disown)
sleep 5
if pgrep -f "claude -p" > /dev/null; then
  echo "agente en marcha"
else
  echo "el agente no arrancó" >&2; cat "$WORKSPACE/agent.err" >&2; exit 1
fi
