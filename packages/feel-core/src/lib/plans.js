// El plan de un proyecto: lo que un generador escribirá para una app (archivos, dueños, dónde queda cada página y
// lo que no puede resolver solo). Lo deja cada generador en specs/<app>/.preview/plan/<generador>.json y lo pinta
// `feel preview`. Lleva la huella del diseño del que salió: si el diseño cambió después, el visor lo dice.
//
//   { version, generator, generatorVersion, app, design, project, stack,
//     files:   [{ path, owner }],                              todo lo que se escribe
//     modules: { <módulo>: carpeta },                          dónde queda cada módulo
//     pages:   { <id>: { view, logic, route?, sections: { <where>: { hook?, file?, component? } } } },   (file: una
//              sección custom, que dibuja el agente; component: el archivo de la vista de una sección, si va aparte)
//     layouts: { <scope>/<layout>: archivo }, state: { <scope|módulo>/<estado>: archivo },
//     units:   [{ id, pieces }],                               en qué orden se compone la interfaz
//     todos:   [{ file, line, kind, text }] }                  lo que el generador deja sin resolver

import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from '../gen/materialize.js';

export const PLAN_VERSION = 1;
const planDir = (appDir) => path.join(appDir, '.preview', 'plan');

function yamlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? yamlFiles(file) : /\.ya?ml$/.test(entry.name) ? [file] : [];
  });
}

/** La carpeta de cada módulo del diseño que tiene archivos entre los que se escriben. */
export const moduleDirs = (model, files, dirOf = (name) => `src/modules/${name}`) =>
  Object.fromEntries(model.modules.map((m) => [m.name, dirOf(m.name)]).filter(([, dir]) => files.some((f) => f.path.startsWith(`${dir}/`))));

/** Huella de lo que decide el proyecto: los YAML de la app (también traducciones) y los contratos que registra. */
export function designFingerprint({ root, appDir, services = [] }) {
  const contracts = services.map((s) => path.join(root, 'contracts', s, 'openapi.yaml')).filter((f) => fs.existsSync(f));
  const files = [...yamlFiles(appDir), ...contracts].map((file) => [path.relative(root, file).split(path.sep).join('/'), file]);
  files.sort(([a], [b]) => (a < b ? -1 : 1));
  // Sin \r: el mismo diseño da la misma huella con cualquier fin de línea.
  return sha256(files.map(([name, file]) => `${name}\n${fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')}`).join('\0')).slice(0, 16);
}

export function writePlan(appDir, plan) {
  const file = path.join(planDir(appDir), `${plan.generator}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // .preview/ es un derivado: no se versiona.
  fs.writeFileSync(path.join(appDir, '.preview', '.gitignore'), '*\n');
  fs.writeFileSync(file, `${JSON.stringify({ version: PLAN_VERSION, ...plan }, null, 2)}\n`);
  return file;
}

/** Los planes guardados de una app; `stale` si el diseño ha cambiado desde entonces. Lo ilegible o de otra versión no cuenta. */
export function readPlans(appDir, fingerprint) {
  const dir = planDir(appDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      try {
        const plan = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
        return plan.version === PLAN_VERSION ? [{ ...plan, stale: plan.design !== fingerprint }] : [];
      } catch {
        return [];
      }
    });
}
