// Los generadores que admite una corrida del agente (cloud-runs.js, local-run.js): los paquetes `feel-<id>` que siembran su
// orquestador `/feel-generate-<id>` y las mismas puertas finales. feel-expo no está: sus puertas son otras (expo-check).
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './sandbox.js';

export const RUN_GENERATORS = ['react', 'angular', 'astro'];

/** Puertas finales propias, tras las comunes. judge-run.sh, que corre en el sandbox sin este módulo, lleva las mismas. */
const OWN_GATES = { astro: ['js:budget'] };

/** Lo que cambia de una corrida según el generador; sin `id`, react (el de las corridas anteriores a la opción). */
export function runGenerator(id = 'react', root = REPO_ROOT) {
  if (!RUN_GENERATORS.includes(id)) throw new Error(`--generator ${id}: usa ${RUN_GENERATORS.join(', ')}`);
  const cli = path.join(root, 'packages', `feel-${id}`, 'src', 'cli.js');
  if (!fs.existsSync(cli)) throw new Error(`--generator ${id}: packages/feel-${id} aún no existe`);
  return { id, name: `feel-${id}`, cli, command: `/feel-generate-${id}`, project: (app) => `${app}-${id}`, gates: OWN_GATES[id] ?? [] };
}
