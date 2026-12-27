#!/usr/bin/env bash
# Prepara UNA corrida de /feel-generate-<generador> dentro de un sandbox de la nube. Lo sube y lo ejecuta
# scripts/cloud-runs/cloud-runs.js; no está pensado para lanzarlo a mano. Antes, provision-sandbox.sh deja Node y las
# librerías de Chromium. Sin --setup-only, acaba lanzando el agente con start-agent.sh.
#
#   bash provision-run.sh <app> [--generator react|angular|astro] [--model <id>] [--setup-only] [--accept-unapproved]
#
# Espera en ~/workspace, subidos por cloud-runs.js:
#   feel-system.tgz   el árbol de feel-system del host
#   design.tgz        el workspace de diseño (schema/, specs/, contracts/…; sin apps/ ni .env)
#
# Deja en ~/workspace:
#   design/apps/<app>-<generador>   el proyecto generado, donde trabaja el agente
#   run.log                   la salida de este script
set -euo pipefail

APP="${1:?falta la app}"
shift
# Sonnet 5.5 por defecto, como las corridas de keel-system: sin --model, `claude -p` usaría el de la cuenta.
MODEL="claude-sonnet-5-5"
SETUP_ONLY=0
GENERATOR="react"
ACCEPT=()
while [ $# -gt 0 ]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --generator) GENERATOR="$2"; shift 2 ;;
    --setup-only) SETUP_ONLY=1; shift ;;
    --accept-unapproved) ACCEPT=(--accept-unapproved); shift ;; # el diseño cambió después de feel approve, a sabiendas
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
"feel-$GENERATOR" build "$APP" --ui vendor --defaults "${ACCEPT[@]}"
cd "apps/$APP-$GENERATOR"
npm install --no-audit --no-fund >/dev/null
npx playwright install chromium >/dev/null
git init -q && git add -A && git commit -qm "feel-$GENERATOR build" # la huella del agente: git diff desde aquí

if [ "$SETUP_ONLY" = 1 ]; then
  step "solo preparación: el agente lo lanza start-agent.sh"
  exit 0
fi

bash "$WORKSPACE/start-agent.sh" "$APP" --generator "$GENERATOR" --model "$MODEL"
