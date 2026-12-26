#!/usr/bin/env bash
# La sesión del MCP de Figma dentro del sandbox de una corrida. Lo sube y lo ejecuta scripts/cloud-runs/cloud-runs.js
# (lib/figma.js); no está pensado para lanzarlo a mano. Nunca imprime el código ni los tokens.
#
#   bash figma-session.sh add <url> <puerto>   registra el servidor en Claude Code (sin autorizar)
#   bash figma-session.sh login                empieza el login y escribe authorizeUrl=<url>
#   bash figma-session.sh answer               lee de stdin la URL de vuelta, la canjea y escribe login=ok|failed
#   bash figma-session.sh check                escribe mcp=connected|needs-auth|failed|missing
#   bash figma-session.sh logout               revoca y borra la sesión; escribe session=closed|open
set -uo pipefail

SERVER=figma
PANE=figma-login

# Un sandbox reanudado (y a veces uno nuevo) no tiene /etc/hosts y no resuelve localhost.
getent hosts localhost >/dev/null || printf '127.0.0.1 localhost\n::1 localhost\n' | sudo tee /etc/hosts >/dev/null

screen() { tmux capture-pane -p -J -t "$PANE" 2>/dev/null; }
status() {
  local out
  out="$(timeout 60 claude mcp get "$SERVER" 2>&1)"
  case "$out" in
    *"Needs authentication"*) echo needs-auth ;;
    *Connected*) echo connected ;;
    *"No MCP server"*) echo missing ;;
    *) echo failed ;;
  esac
}

case "${1:-}" in
  add)
    claude mcp remove "$SERVER" -s user >/dev/null 2>&1
    claude mcp add --scope user --transport http --callback-port "${3:?falta el puerto}" "$SERVER" "${2:?falta la URL}" >/dev/null || exit 1
    echo "mcp=$(status)"
    ;;
  login)
    # En tmux: `claude mcp login` exige una terminal para pegar la respuesta y tiene que seguir vivo entre dos `exec`.
    # Tan ancha, la URL no se parte en líneas.
    tmux kill-session -t "$PANE" 2>/dev/null
    tmux new-session -d -s "$PANE" -x 4000 -y 50 "claude mcp login $SERVER --no-browser; echo LOGIN_EXIT=\$?; sleep 600"
    for _ in $(seq 1 30); do
      sleep 1
      if screen | grep -q 'Or paste the redirect'; then
        echo "authorizeUrl=$(screen | grep -oE 'https?://[^ ]*[?&]state=[^ ]*' | head -1)"
        exit 0
      fi
      screen | grep -q 'LOGIN_EXIT=' && break
    done
    echo "login=failed"
    screen | grep -m1 "Couldn't complete" | sed 's/^/error=/'
    tmux kill-session -t "$PANE" 2>/dev/null
    ;;
  answer)
    if ! tmux has-session -t "$PANE" 2>/dev/null; then echo "login=failed"; echo "error=el login ya no espera respuesta"; exit 0; fi
    tr -d '\r\n' | tmux load-buffer -b answer -
    tmux paste-buffer -d -b answer -t "$PANE"
    tmux send-keys -t "$PANE" Enter
    result=failed
    for _ in $(seq 1 60); do
      sleep 0.5
      if screen | grep -q 'LOGIN_EXIT='; then
        screen | grep -q 'LOGIN_EXIT=0' && result=ok
        break
      fi
    done
    echo "login=$result"
    [ "$result" = ok ] || screen | grep -m1 "Couldn't complete" | sed 's/^/error=/'
    # Con la sesión de tmux se va también el código que quedó en pantalla.
    tmux kill-session -t "$PANE" 2>/dev/null
    ;;
  check)
    echo "mcp=$(status)"
    ;;
  logout)
    tmux kill-session -t "$PANE" 2>/dev/null
    timeout 60 claude mcp logout "$SERVER" >/dev/null 2>&1
    after="$(status)"
    [ "$after" = needs-auth ] || [ "$after" = missing ] && echo "session=closed" || echo "session=open"
    ;;
  *) echo "uso: figma-session.sh add|login|answer|check|logout" >&2; exit 2 ;;
esac
