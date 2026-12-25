import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import {
  applyMaterialize,
  buildAppModel,
  designSnapshot,
  gateDesign,
  planMaterialize,
  diffDesign,
  readGeneratedManifest,
  readStackConfig,
  resolveStack
} from '@feel-system/feel-core/gen';
import { EVOLUTION_FILE, evolutionEntry, evolutionHeader } from '@feel-system/feel-react/shared';
import { GENERATOR, SKILL, SUPPORTED_DSL, packageVersion, projectDirFor } from '../lib/assets.js';
import { SDK } from '../lib/stack-catalog.js';
import { STACK_QUESTIONS, appIdOf } from '../lib/stack.js';
import { EVOLUTION_TARGET } from '../scaffold/evolution.js';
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
export async function build(inputPath, { check = false, refresh = false, prune = false, force = false, defaults = false, acceptUnready = false, acceptUnapproved = false, appId = null } = {}) {
  const workspace = process.cwd();
  if (prune && !refresh) throw new Error('--prune solo se admite junto a --refresh.');

  const gate = gateDesign({ inputPath, workspace, generator: { name: GENERATOR, supportedDsl: SUPPORTED_DSL }, acceptUnready, acceptUnapproved });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }
  for (const notice of gate.notices) console.log(pc.yellow(`! ${notice}`));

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
  const snapshot = designSnapshot(model);
  const evolution = exists
    ? evolutionEntry({ diff: diffDesign(readGeneratedManifest(projectDir)?.snapshot, snapshot), plan, version: packageVersion(), target: EVOLUTION_TARGET })
    : null;
  const warning = nodeWarning();

  if (check) {
    console.log(pc.green(`✔ ${model.name} es generable con ${GENERATOR}${gate.accepted ? pc.yellow(' (sin --ready: necesitará --accept-unready)') : ''}.`));
    if (exists) {
      printList('Se crearían', plan.create, pc.green);
      printList('Se actualizarían', plan.update, pc.cyan);
      printList('Conflictos: tocados a mano, no se pisarían sin --force', plan.conflicts, pc.yellow);
      printList('Huérfanos intactos: se borrarían los del generador; las semillas del agente, con --prune', plan.prune, pc.dim);
      if (evolution) console.log(`
Entrada que se añadiría a ${EVOLUTION_FILE}:

${evolution}`);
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
      design: { ready: gate.ready, acceptedUnready: gate.accepted, approval: gate.approval.state },
      snapshot
    }
  });
  if (evolution) {
    const file = path.join(projectDir, EVOLUTION_FILE);
    const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : evolutionHeader(model.name, EVOLUTION_TARGET);
    fs.writeFileSync(file, `${previous.trimEnd()}

${evolution}`);
  }

  const where = rel(workspace, projectDir);
  console.log(pc.green(`✔ ${where}: ${result.written.length} archivos escritos, ${plan.unchanged.length} sin cambios.`));
  if (asked.length > 0) console.log(pc.dim(`  stack: ${asked.map((k) => `${k}=${stack[k]}`).join(', ')} (feel-stack.json)`));
  if (id.placeholder) {
    console.log(pc.yellow(`  appId provisional ${id.appId}: antes del primer build de tienda fija el definitivo con --app-id (no se puede cambiar tras publicar).`));
  }
  printList('Conflictos: tocados a mano, no se han pisado (--force para reescribirlos)', plan.conflicts, pc.yellow);
  printList('Borrados: el diseño ya no los produce y nadie los tocó', result.removed, pc.dim);
  printList('Semillas del agente sin tocar que el diseño ya no produce (feel-expo build --refresh --prune las borra)', plan.prune.filter((file) => !result.removed.includes(file)), pc.dim);
  printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
  printList('Vistas del agente cuya semilla cambió (a reconciliar)', plan.reseeded, pc.cyan);
  if (evolution) console.log(pc.cyan(`  ${EVOLUTION_FILE}: qué cambió en el diseño y qué archivos del agente revisar (/${SKILL} lo resuelve).`));
  if (gate.accepted) console.log(pc.yellow('  Generado con un diseño NO listo (--accept-unready): queda estampado en feel-generated.json.'));
  if (warning) console.log(pc.yellow(`  ${warning}`));
  if (!refresh) {
    console.log(`\nSiguiente (docs/expo/ explica cada paso):\n  cd ${where}\n  npm install\n  npm run check     # typecheck, lint, tests y web, en local\n  npm run web       # la app en el navegador, contra los mocks
  npm run agent:setup   # una vez por clon: skills oficiales de Expo para Claude Code (opcional)
  /${SKILL}  # con el agente: compone las pantallas fieles a Figma`);
    console.log(pc.dim('  En el móvil: EAS CLI global (npm install -g eas-cli) y un development build de EAS, en la nube (docs/expo/02-development-build.md).'));
  }
}
