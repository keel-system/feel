import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import {
  applyMaterialize,
  buildAppModel,
  designSnapshot,
  diffDesign,
  gateDesign,
  planMaterialize,
  readGeneratedManifest,
  readStackConfig,
  resolveStack
} from '@feel-system/feel-core/gen';
import { loadDesignFrames, writePlan } from '@feel-system/feel-core';
import { GENERATOR, SKILL, SUPPORTED_DSL, packageVersion, projectDirFor } from '../lib/assets.js';
import { EVOLUTION_FILE, evolutionEntry, evolutionHeader } from '../lib/evolution.js';
import { projectPlan } from '../lib/plan.js';
import { STACK_QUESTIONS } from '../lib/stack.js';
import { UI_MODES, VENDOR_DIR, assertCompiled, locateUi, uiDependency, vendorUi } from '../lib/ui-source.js';
import { scaffoldApp } from '../scaffold/index.js';

const rel = (from, to) => path.relative(from, to).split(path.sep).join('/') || '.';

function printList(title, items, color) {
  if (items.length === 0) return;
  console.log(color(`${title} (${items.length})`));
  for (const item of items) console.log(`  ${item}`);
}

/**
 * `feel-react build specs/<app>`: puerta del diseño → stack → archivos → disco.
 * `check` no escribe nada: dice si el diseño es generable y qué cambiaría.
 */
export async function build(inputPath, { check = false, refresh = false, prune = false, force = false, defaults = false, acceptUnready = false, acceptUnapproved = false, ui = null } = {}) {
  const workspace = process.cwd();
  if (prune && !refresh) throw new Error('--prune solo se admite junto a --refresh.');
  if (ui && !UI_MODES.includes(ui)) throw new Error(`--ui ${ui}: usa ${UI_MODES.join(', ')}.`);

  const gate = gateDesign({ inputPath, workspace, generator: { name: GENERATOR, supportedDsl: SUPPORTED_DSL }, acceptUnready, acceptUnapproved });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }
  for (const notice of gate.notices) console.log(pc.yellow(`! ${notice}`));

  const model = buildAppModel({ root: workspace, appDir: gate.appDir });
  // Los frames de Figma para la puerta de fidelidad: con token, de Figma (check no sale a la red); si no, lo guardado.
  model.designFrames = await loadDesignFrames(model, { online: !check });
  for (const warning of model.designFrames.warnings) console.log(pc.yellow(`! ${warning}`));
  const projectDir = projectDirFor(workspace, model.name);
  const exists = fs.existsSync(projectDir) && fs.readdirSync(projectDir).length > 0;
  if (exists && !refresh && !check && !force) {
    throw new Error(`${rel(workspace, projectDir)} ya existe. Usa --refresh para actualizarlo desde el diseño.`);
  }

  // --ui manda sobre lo guardado y queda en feel-stack.json: un --refresh posterior lo recuerda.
  const existing = { ...(readStackConfig(projectDir) ?? {}), ...(ui ? { ui } : {}) };
  const { stack, asked } = await resolveStack({ questions: STACK_QUESTIONS, existing, defaults: defaults || check });
  const uiLib = locateUi();
  if (stack.ui === 'vendor' && !check) assertCompiled(uiLib);
  const files = await scaffoldApp(model, { stack, uiDependency: uiDependency(stack.ui, uiLib, projectDir) });
  const plan = planMaterialize(files, projectDir, { force });
  const snapshot = designSnapshot(model);
  const evolution = exists
    ? evolutionEntry({ diff: diffDesign(readGeneratedManifest(projectDir)?.snapshot, snapshot), plan, version: packageVersion() })
    : null;

  if (check) {
    console.log(pc.green(`✔ ${model.name} es generable con ${GENERATOR}${gate.accepted ? pc.yellow(' (sin --ready: necesitará --accept-unready)') : ''}.`));
    if (stack.ui === 'vendor') console.log(pc.dim(`  @feel-system/ui: se empaquetaría en ${VENDOR_DIR}/${uiLib.tgz}`));
    if (exists) {
      printList('Se crearían', plan.create, pc.green);
      printList('Se actualizarían', plan.update, pc.cyan);
      printList('Conflictos: tocados a mano, no se pisarían sin --force', plan.conflicts, pc.yellow);
      printList('Huérfanos que --prune borraría', plan.prune, pc.dim);
      printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
      if (evolution) console.log(`\nEntrada que se añadiría a ${EVOLUTION_FILE}:\n\n${evolution}`);
    }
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
  const vendored = stack.ui === 'vendor' ? vendorUi(uiLib, projectDir) : null;
  // El plan de lo que se acaba de escribir: `feel preview` enseña el proyecto que hay, no el de un plan anterior.
  writePlan(gate.appDir, projectPlan(model, files, { workspace, stack }));
  if (evolution) {
    const file = path.join(projectDir, EVOLUTION_FILE);
    const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : evolutionHeader(model.name);
    fs.writeFileSync(file, `${previous.trimEnd()}\n\n${evolution}`);
  }

  const where = rel(workspace, projectDir);
  console.log(pc.green(`✔ ${where}: ${result.written.length} archivos escritos, ${plan.unchanged.length} sin cambios.`));
  if (asked.length > 0) console.log(pc.dim(`  stack: ${asked.map((k) => `${k}=${stack[k]}`).join(', ')} (feel-stack.json)`));
  if (vendored) {
    const removed = vendored.removed.length ? ` (retirado: ${vendored.removed.join(', ')})` : '';
    console.log(pc.dim(`  @feel-system/ui ${uiLib.version} empaquetado en ${vendored.file}${removed}: versiónalo con el proyecto.`));
  }
  if (stack.ui === 'link') console.log(pc.dim(`  @feel-system/ui enlazado a ${uiLib.dir}: ruta de esta máquina, no la compartas.`));
  printList('Conflictos: tocados a mano, no se han pisado (--force para reescribirlos)', plan.conflicts, pc.yellow);
  printList('Borrados por --prune', result.removed, pc.dim);
  if (!prune) printList('Huérfanos del generador (feel-react build --refresh --prune los borra)', plan.prune, pc.dim);
  printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
  printList('Vistas del agente cuya semilla cambió (a reconciliar)', plan.reseeded, pc.cyan);
  if (evolution) console.log(pc.cyan(`  ${EVOLUTION_FILE}: qué cambió en el diseño y qué archivos del agente revisar.`));
  if (gate.accepted) console.log(pc.yellow('  Generado con un diseño NO listo (--accept-unready): queda estampado en feel-generated.json.'));
  if (!refresh) {
    console.log(`\nSiguiente:\n  cd ${where}\n  npm install\n  npm run dev\n  /${SKILL}`);
    if (stack.ui === 'registry') {
      console.log(pc.dim('\n  Si @feel-system/ui aún no está publicado en npm, `npm install` fallará (E404): repite con --ui vendor.'));
    }
  }
}
