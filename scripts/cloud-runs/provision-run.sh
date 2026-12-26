#!/usr/bin/env bash
# Prepara y lanza UNA corrida de /feel-generate-<generador> dentro de un sandbox de la nube. Lo sube y lo ejecuta
# scripts/cloud-runs/cloud-runs.js; no está pensado para lanzarlo a mano. Antes, provision-sandbox.sh deja Node y las
# librerías de Chromium.
#
#   bash provision-run.sh <app> [--generator react|angular|astro] [--model <id>] [--setup-only]
#
# Espera en ~/workspace, subidos por cloud-runs.js:
#   feel-system.tgz   el árbol de feel-system del host
#   design.tgz        el workspace de diseño (schema/, specs/, contracts/…; sin apps/ ni .env)
#
# Deja en ~/workspace:
#   design/apps/<app>-<generador>   el proyecto generado, donde trabaja el agente
#   agent.jsonl / .err        lo que hace el agente (stream-json de `claude -p`)
#   agent.start / .end        inicio y fin en UTC; agent.exit, su código de salida
#   resources.log             una muestra por minuto: memoria usada (MB) y carga
#   run.log                   la salida de este script
set -euo pipefail

APP="${1:?falta la app}"
shift
# Sonnet 5.5 por defecto, como las corridas de keel-system: sin --model, `claude -p` usaría el de la cuenta.
MODEL="claude-sonnet-5-5"
SETUP_ONLY=0
GENERATOR="react"
while [ $# -gt 0 ]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --generator) GENERATOR="$2"; shift 2 ;;
    --setup-only) SETUP_ONLY=1; shift ;;
    *) echo "argumento desconocido: $1" >&2; exit 2 ;;
  esac
done

WORKSPACE="$HOME/workspace"
cd "$WORKSPACE"
exec > >(tee -a "$WORKSPACE/run.log") 2>&1
step() { echo; echo "== $(date -u +%H:%M:%S) $*"; }
export TMPDIR="$WORKSPACE/tmp"
mkdir -p "$TMPDIR"

step "feel-system (npm ci y @feel-system/ui compilada)"
rm -rf feel-system && mkdir feel-system && tar -xzf feel-system.tgz -C feel-system
(cd feel-system && npm ci --no-audit --no-fund >/dev/null && npm run build >/dev/null)
# Las CLIs, como las tendría un desarrollador: el agente usa `feel-<generador> figma export` y `feel-<generador> build --refresh`.
for cli in feel:feel-core "feel-$GENERATOR:feel-$GENERATOR"; do
  name="${cli%%:*}"; pkg="${cli##*:}"
  printf '#!/usr/bin/env bash\nexec node %s/feel-system/packages/%s/src/cli.js "$@"\n' "$WORKSPACE" "$pkg" | sudo tee "/usr/local/bin/$name" >/dev/null
  sudo chmod +x "/usr/local/bin/$name"
done

step "workspace de diseño y proyecto ($APP)"
rm -rf design && mkdir design && tar -xzf design.tgz -C design
cd design
feel validate "$APP" --ready
"feel-$GENERATOR" build "$APP" --ui vendor --defaults
cd "apps/$APP-$GENERATOR"
npm install --no-audit --no-fund >/dev/null
npx playwright install chromium >/dev/null
git init -q && git add -A && git commit -qm "feel-$GENERATOR build" # la huella del agente: git diff desde aquí

if [ "$SETUP_ONLY" = 1 ]; then
  step "solo preparación: el agente no se lanza"
  exit 0
fi

step "muestreo de recursos (cada 60 s en resources.log)"
setsid nohup bash -c 'while true; do
  echo "$(date -u +%FT%TZ) $(free -m | awk "/^Mem:/{print \$3}") $(cut -d" " -f1 /proc/loadavg)"
  sleep 60
done' > "$WORKSPACE/resources.log" 2>/dev/null < /dev/null & disown

step "agente: /feel-generate-$GENERATOR ($MODEL)"
date -u +%FT%TZ > "$WORKSPACE/agent.start"
# setsid + nohup: el agente sobrevive al cierre de la sesión de `sbx exec`. CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0: si el
# orquestador cierra su turno con un subagente aún en marcha, `claude -p` espera a que termine (keel-system, 2026-12-09).
setsid nohup bash -lc "cd '$PWD' && export TMPDIR='$TMPDIR' CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 && \
  claude -p '/feel-generate-$GENERATOR' --dangerously-skip-permissions --model '$MODEL' --output-format stream-json --verbose \
    < /dev/null > '$WORKSPACE/agent.jsonl' 2> '$WORKSPACE/agent.err'; \
  echo \$? > '$WORKSPACE/agent.exit'; date -u +%FT%TZ > '$WORKSPACE/agent.end'" > /dev/null 2>&1 < /dev/null & disown
sleep 5
if pgrep -f "claude -p" > /dev/null; then
  echo "agente en marcha"
else
  echo "el agente no arrancó" >&2; cat "$WORKSPACE/agent.err" >&2; exit 1
fi
