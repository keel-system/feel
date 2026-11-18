// Stack de un proyecto generado: las elecciones que no son diseño (router, formularios, cliente
// HTTP…) se preguntan al generar y se guardan en el PROYECTO (`feel-stack.json`), nunca en specs/.
// Cada generador declara sus preguntas; este módulo solo lee, escribe y pregunta.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';

export const STACK_FILE = 'feel-stack.json';

export function readStackConfig(projectDir) {
  const file = path.join(projectDir, STACK_FILE);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function stackFileContent(stack) {
  return `${JSON.stringify(stack, null, 2)}\n`;
}

/**
 * Resuelve el stack: lo persistido manda; lo que falte se pregunta (o toma su default con
 * `defaults`, o si no hay terminal). `questions`: `[{ key, label, options: [{ value, label }], default }]`.
 * Devuelve `{ stack, asked }`, con `asked` las claves que se decidieron ahora.
 */
export async function resolveStack({ questions, existing = null, defaults = false, input = process.stdin, output = process.stdout }) {
  const stack = { ...(existing ?? {}) };
  const asked = [];
  const interactive = !defaults && input.isTTY;
  const rl = interactive ? readline.createInterface({ input, output }) : null;
  try {
    for (const q of questions) {
      if (stack[q.key] !== undefined && q.options.some((o) => o.value === stack[q.key])) continue;
      asked.push(q.key);
      if (!rl || q.options.length === 1) {
        stack[q.key] = q.default;
        continue;
      }
      const lines = q.options.map((o, i) => `  ${i + 1}) ${o.label}${o.value === q.default ? ' (por defecto)' : ''}`);
      const answer = (await rl.question(`${q.label}\n${lines.join('\n')}\n> `)).trim();
      const index = Number.parseInt(answer, 10) - 1;
      stack[q.key] = q.options[index]?.value ?? q.default;
    }
  } finally {
    rl?.close();
  }
  return { stack, asked };
}
