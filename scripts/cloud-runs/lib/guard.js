#!/usr/bin/env node
// Hook PreToolUse de las corridas locales (local-run.js): el agente trabaja sin pedir permiso en el equipo del usuario, así que no
// puede cerrar procesos por su nombre. En la corrida de tienda en Angular, tres revisores ejecutaron `taskkill /F /IM node.exe`, que
// cierra todos los Node del equipo y no solo los suyos. Salir con 2 bloquea la orden, y el agente lee el motivo.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BY_NAME = [
  /\btaskkill(?:\.exe)?\b[^;&|\n]*\s\/{1,2}(?:im|fi)\b/i,
  /\b(?:pkill|killall)\b/i,
  /\b(?:stop-process|spps)\b[^;|\n]*\s-(?:name|processname|n)\b/i,
  /\bget-process\b(?![^|;\n]*\s-id\b)[^|;\n]*\|[^;\n]*\b(?:stop-process|spps|kill)\b/i,
  /\bwmic\b[^;\n]*\bprocess\b[^;\n]*\b(?:delete|terminate)\b/i
];

/** El motivo por el que una orden no se ejecuta, o null. */
export const blocked = (command) =>
  BY_NAME.some((pattern) => pattern.test(command ?? ''))
    ? "Blocked: closing processes by name also closes what the person has open on this computer. Stop only your own server, by the PID that listens on its port (netstat -ano, then taskkill //PID <pid> //F)."
    : null;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const reason = blocked(JSON.parse(input || '{}').tool_input?.command);
  if (reason) {
    console.error(reason);
    process.exit(2);
  }
}
