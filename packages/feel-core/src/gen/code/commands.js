// Los comandos `build`, `check` y `plan` de un generador de proyectos web. Un generador se describe a sí mismo:
//
//   { name, version, supportedDsl, skill,     quién es y qué entiende
//     stackQuestions, locateUi,               su pila y la librería de interfaz que empaqueta
//     projectDirFor(workspace, app),          dónde escribe
//     scaffoldApp(model, { stack, uiDependency }), projectPlan(model, files, { workspace, stack }),
//     evolutionTarget }                       cómo nombra EVOLUTION.md sus archivos

import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { applyMaterialize, buildAppModel, designSnapshot, diffDesign, gateDesign, planMaterialize, readGeneratedManifest, readStackConfig, resolveStack } from '../index.js';
import { loadDesignFrames, preview, writePlan } from '../../index.js';
import { EVOLUTION_FILE, evolutionEntry, evolutionHeader } from './evolution.js';
import { UI_MODES, VENDOR_DIR, assertCompiled, uiDependency, vendorUi } from './ui-source.js';

const rel = (from, to) => path.relative(from, to).split(path.sep).join('/') || '.';

function printList(title, items, color) {
  if (items.length === 0) return;
  console.log(color(`${title} (${items.length})`));
  for (const item of items) console.log(`  ${item}`);
}

/**
 * `<generador> build specs/<app>`: puerta del diseño → stack → archivos → disco.
 * `check` no escribe nada: dice si el diseño es generable y qué cambiaría.
 */
export async function buildProject(generator, inputPath, { check = false, refresh = false, prune = false, force = false, defaults = false, acceptUnready = false, acceptUnapproved = false, ui = null } = {}) {
  const { name, version, supportedDsl, skill, stackQuestions, locateUi, projectDirFor, scaffoldApp, projectPlan, evolutionTarget } = generator;
  const workspace = process.cwd();
  if (prune && !refresh) throw new Error('--prune solo se admite junto a --refresh.');
  if (ui && !UI_MODES.includes(ui)) throw new Error(`--ui ${ui}: usa ${UI_MODES.join(', ')}.`);

  const gate = gateDesign({ inputPath, workspace, generator: { name, supportedDsl }, acceptUnready, acceptUnapproved });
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
  const { stack, asked } = await resolveStack({ questions: stackQuestions, existing, defaults: defaults || check });
  const uiLib = locateUi();
  if (stack.ui === 'vendor' && !check) assertCompiled(uiLib);
  const files = await scaffoldApp(model, { stack, uiDependency: uiDependency(stack.ui, uiLib, projectDir) });
  const plan = planMaterialize(files, projectDir, { force });
  const snapshot = designSnapshot(model);
  const evolution = exists
    ? evolutionEntry({ diff: diffDesign(readGeneratedManifest(projectDir)?.snapshot, snapshot), plan, version, target: evolutionTarget })
    : null;

  if (check) {
    console.log(pc.green(`✔ ${model.name} es generable con ${name}${gate.accepted ? pc.yellow(' (sin --ready: necesitará --accept-unready)') : ''}.`));
    if (stack.ui === 'vendor') console.log(pc.dim(`  @feel-system/ui: se empaquetaría en ${VENDOR_DIR}/${uiLib.tgz}`));
    if (exists) {
      printList('Se crearían', plan.create, pc.green);
      printList('Se actualizarían', plan.update, pc.cyan);
      printList('Conflictos: tocados a mano, no se pisarían sin --force', plan.conflicts, pc.yellow);
      printList('Huérfanos intactos: se borrarían los del generador; las semillas del agente, con --prune', plan.prune, pc.dim);
      printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
      if (evolution) console.log(`\nEntrada que se añadiría a ${EVOLUTION_FILE}:\n\n${evolution}`);
    }
    if (plan.conflicts.length > 0) process.exitCode = 1;
    return;
  }

  const result = applyMaterialize(plan, files, projectDir, {
    prune,
    stamp: {
      generator: name,
      version,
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
    const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : evolutionHeader(model.name, evolutionTarget);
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
  printList('Borrados: el diseño ya no los produce y nadie los tocó', result.removed, pc.dim);
  printList(`Semillas del agente sin tocar que el diseño ya no produce (${name} build --refresh --prune las borra)`, plan.prune.filter((file) => !result.removed.includes(file)), pc.dim);
  printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
  printList('Vistas del agente cuya semilla cambió (a reconciliar)', plan.reseeded, pc.cyan);
  if (evolution) console.log(pc.cyan(`  ${EVOLUTION_FILE}: qué cambió en el diseño y qué archivos del agente revisar.`));
  if (gate.accepted) console.log(pc.yellow('  Generado con un diseño NO listo (--accept-unready): queda estampado en feel-generated.json.'));
  if (!refresh) {
    console.log(`\nSiguiente:\n  cd ${where}\n  npm install\n  npm run dev\n  /${skill}`);
    if (stack.ui === 'registry') {
      console.log(pc.dim('\n  Si @feel-system/ui aún no está publicado en npm, `npm install` fallará (E404): repite con --ui vendor.'));
    }
  }
}

/**
 * `<generador> plan specs/<app>`: calcula lo que escribiría `build`, sin tocar apps/, lo deja junto al visor y lo
 * repinta. Vale también con el diseño a medias (sin --ready): sirve para decidir antes de cerrarlo.
 */
export async function planProject(generator, inputPath, { figma = false, open = false } = {}) {
  const workspace = process.cwd();
  const gate = gateDesign({ inputPath, workspace, generator: { name: generator.name, supportedDsl: generator.supportedDsl }, acceptUnready: true, acceptUnapproved: true });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }
  const model = buildAppModel({ root: workspace, appDir: gate.appDir });
  // Con --figma el plan baja los renders que medirá la puerta: así dice de verdad qué se medirá. Sin él, lo guardado.
  model.designFrames = await loadDesignFrames(model, { online: figma });
  for (const warning of figma ? model.designFrames.warnings : []) console.log(pc.yellow(`! ${warning}`));
  const projectDir = generator.projectDirFor(workspace, model.name);
  const { stack } = await resolveStack({ questions: generator.stackQuestions, existing: readStackConfig(projectDir) ?? {}, defaults: true });
  const files = await generator.scaffoldApp(model, { stack, uiDependency: uiDependency(stack.ui, generator.locateUi(), projectDir) });
  const result = generator.projectPlan(model, files, { workspace, stack });
  writePlan(gate.appDir, result);

  const agent = result.files.filter((f) => f.owner === 'agent').length;
  console.log(pc.green(`✔ Plan de ${result.project}: ${result.files.length} archivos (${agent} del agente), ${result.todos.length} sin resolver.`));
  if (!gate.ready) console.log(pc.yellow('! El diseño aún no pasa feel validate --ready: el plan puede cambiar.'));
  await preview(path.basename(gate.appDir), { figma, open });
}
