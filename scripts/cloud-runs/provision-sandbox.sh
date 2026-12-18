#!/usr/bin/env bash
# Prepara un sandbox de la nube para las redes de feel-system: Node y las dependencias de sistema de Chromium para
# Playwright (la aceptación y las capturas de react-check y expo-check). Lo sube y lo ejecuta scripts/cloud-runs/nets.js;
# no está pensado para lanzarlo a mano.
#
#   bash provision-sandbox.sh <versión de @playwright/test>
#
# Lo ya instalado no se reinstala.
set -euo pipefail

PLAYWRIGHT_VERSION="${1:?falta la versión de @playwright/test}"
WORKSPACE="$HOME/workspace"
cd "$WORKSPACE"
exec > >(tee -a "$WORKSPACE/provision.log") 2>&1
step() { echo; echo "== $(date -u +%H:%M:%S) $*"; }

# La versión de Node de las redes: nets.js la lee de aquí para nombrar la plantilla.
NODE_VERSION=v24.23.0

step "localhost"
# Algunos sandboxes nacen (o se reanudan) sin /etc/hosts y localhost no resuelve (EAI_AGAIN): los servidores de la
# aceptación no arrancan. Medido el 2026-12-17, también en sandboxes nuevos.
getent hosts localhost >/dev/null || printf '127.0.0.1 localhost\n::1 localhost\n' | sudo tee /etc/hosts >/dev/null
getent hosts localhost

step "git"
git config --global user.name feel
git config --global user.email feel@sandbox.local
git config --global init.defaultBranch main

step "Node $NODE_VERSION"
if ! node -v 2>/dev/null | grep -q "^${NODE_VERSION%%.*}"; then
  # .tar.gz y no .tar.xz: la imagen no trae xz.
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-x64.tar.gz" -o /tmp/node.tgz
  sudo tar -xzf /tmp/node.tgz -C /usr/local --strip-components=1
  rm -f /tmp/node.tgz
fi
node -v

step "dependencias de sistema de Chromium (Playwright $PLAYWRIGHT_VERSION)"
# El navegador lo baja cada proyecto con su `preaccept`; las librerías del sistema que necesita, solo con apt.
if [ ! -f "$HOME/.feel-playwright-deps" ]; then
  sudo env "PATH=$PATH" npx -y "playwright@$PLAYWRIGHT_VERSION" install-deps chromium
  touch "$HOME/.feel-playwright-deps"
fi
if [ "${2:-}" = "--eas" ]; then
  step "EAS CLI global (requisito de los proyectos de feel-expo)"
  command -v eas >/dev/null || sudo env "PATH=$PATH" npm install -g eas-cli --no-audit --no-fund >/dev/null
  eas --version
fi
echo "listo"
