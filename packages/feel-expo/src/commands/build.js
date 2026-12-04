import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import {
  applyMaterialize,
  buildAppModel,
  designSnapshot,
  gateDesign,
  planMaterialize,
  readStackConfig,
  resolveStack
} from '@feel-system/feel-core/gen';
import { GENERATOR, SUPPORTED_DSL, packageVersion, projectDirFor } from '../lib/assets.js';
import { SDK } from '../lib/stack-catalog.js';
import { STACK_QUESTIONS, appIdOf } from '../lib/stack.js';
import { scaffoldApp } from '../scaffold/index.js';

const rel = (from, to) => path.relative(from, to).split(path.sep).join('/') || '.';

function printList(title, items, color) {
  if (items.length === 0) return;
  console.log(color(`${title} (${items.length})`));
  for (const item of items) console.log(`  ${item}`);
}

/** El SDK de Expo exige un Node mínimo; se avisa (no se impide: generar no ejecuta Expo). */
function nodeWarning() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  const [needMajor, needMinor] = SDK.node.split('.').map(Number);
  if (major > needMajor || (major === needMajor && minor >= needMinor)) return null;
  return `Node ${process.versions.node}: el SDK ${SDK.expo} de Expo necesita Node >= ${SDK.node} (usa la LTS 22 o posterior).`;
}

/**
 * `feel-expo build specs/<app>`: puerta del diseño → stack → archivos → disco.
 * `check` no escribe nada: dice si el diseño es generable y qué cambiaría.
 */
export async function build(inputPath, { check = false, refresh = false, prune = false, force = false, defaults = false, acceptUnready = false, appId = null } = {}) {
  const workspace = process.cwd();
  if (prune && !refresh) throw new Error('--prune solo se admite junto a --refresh.');

  const gate = gateDesign({ inputPath, workspace, generator: { name: GENERATOR, supportedDsl: SUPPORTED_DSL }, acceptUnready });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }

  const model = buildAppModel({ root: workspace, appDir: gate.appDir });
  const projectDir = projectDirFor(workspace, model.name);
  const exists = fs.existsSync(projectDir) && fs.readdirSync(projectDir).length > 0;
  if (exists && !refresh && !check && !force) {
    throw new Error(`${rel(workspace, projectDir)} ya existe. Usa --refresh para actualizarlo desde el diseño.`);
  }

  const saved = readStackConfig(projectDir) ?? {};
  const id = appIdOf({ option: appId, saved: saved.appId ?? null, app: model.name });
  const { stack, asked } = await resolveStack({ questions: STACK_QUESTIONS, existing: { ...saved, appId: id.appId }, defaults: defaults || check });
  const files = await scaffoldApp(model, { stack });
  const plan = planMaterialize(files, projectDir, { force });
  const warning = nodeWarning();

  if (check) {
    console.log(pc.green(`✔ ${model.name} es generable con ${GENERATOR}${gate.accepted ? pc.yellow(' (sin --ready: necesitará --accept-unready)') : ''}.`));
    if (exists) {
      printList('Se crearían', plan.create, pc.green);
      printList('Se actualizarían', plan.update, pc.cyan);
      printList('Conflictos: tocados a mano, no se pisarían sin --force', plan.conflicts, pc.yellow);
      printList('Huérfanos que --prune borraría', plan.prune, pc.dim);
    }
    if (warning) console.log(pc.yellow(`  ${warning}`));
    if (plan.conflicts.length > 0) process.exitCode = 1;
    return;
  }

  const result = applyMaterialize(plan, files, projectDir, {
    prune,
    stamp: {
      generator: GENERATOR,
      version: packageVersion(),
      dsl: model.dsl,
      app: model.name,
      design: { ready: gate.ready, acceptedUnready: gate.accepted },
      snapshot: designSnapshot(model)
    }
  });

  const where = rel(workspace, projectDir);
  console.log(pc.green(`✔ ${where}: ${result.written.length} archivos escritos, ${plan.unchanged.length} sin cambios.`));
  if (asked.length > 0) console.log(pc.dim(`  stack: ${asked.map((k) => `${k}=${stack[k]}`).join(', ')} (feel-stack.json)`));
  if (id.placeholder) {
    console.log(pc.yellow(`  appId provisional ${id.appId}: antes del primer build de tienda fija el definitivo con --app-id (no se puede cambiar tras publicar).`));
  }
  printList('Conflictos: tocados a mano, no se han pisado (--force para reescribirlos)', plan.conflicts, pc.yellow);
  printList('Borrados por --prune', result.removed, pc.dim);
  if (!prune) printList('Huérfanos del generador (feel-expo build --refresh --prune los borra)', plan.prune, pc.dim);
  printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
  printList('Vistas del agente cuya semilla cambió (a reconciliar)', plan.reseeded, pc.cyan);
  if (gate.accepted) console.log(pc.yellow('  Generado con un diseño NO listo (--accept-unready): queda estampado en feel-generated.json.'));
  if (warning) console.log(pc.yellow(`  ${warning}`));
  if (!refresh) {
    console.log(`\nSiguiente (docs/expo/ explica cada paso):\n  cd ${where}\n  npm install\n  npm run check     # typecheck, lint, tests y web, en local\n  npm run web       # la app en el navegador, contra los mocks`);
    console.log(pc.dim('  En el móvil: un development build de EAS, en la nube (docs/expo/02-development-build.md).'));
  }
}
