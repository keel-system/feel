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
import { GENERATOR, SKILL, SUPPORTED_DSL, packageVersion, projectDirFor } from '../lib/assets.js';
import { EVOLUTION_FILE, evolutionEntry, evolutionHeader } from '../lib/evolution.js';
import { STACK_QUESTIONS } from '../lib/stack.js';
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
export async function build(inputPath, { check = false, refresh = false, prune = false, force = false, defaults = false, acceptUnready = false } = {}) {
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

  const { stack, asked } = await resolveStack({ questions: STACK_QUESTIONS, existing: readStackConfig(projectDir), defaults: defaults || check });
  const files = await scaffoldApp(model, { stack });
  const plan = planMaterialize(files, projectDir, { force });
  const snapshot = designSnapshot(model);
  const evolution = exists
    ? evolutionEntry({ diff: diffDesign(readGeneratedManifest(projectDir)?.snapshot, snapshot), plan, version: packageVersion() })
    : null;

  if (check) {
    console.log(pc.green(`✔ ${model.name} es generable con ${GENERATOR}${gate.accepted ? pc.yellow(' (sin --ready: necesitará --accept-unready)') : ''}.`));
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
      design: { ready: gate.ready, acceptedUnready: gate.accepted },
      snapshot
    }
  });
  if (evolution) {
    const file = path.join(projectDir, EVOLUTION_FILE);
    const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : evolutionHeader(model.name);
    fs.writeFileSync(file, `${previous.trimEnd()}\n\n${evolution}`);
  }

  const where = rel(workspace, projectDir);
  console.log(pc.green(`✔ ${where}: ${result.written.length} archivos escritos, ${plan.unchanged.length} sin cambios.`));
  if (asked.length > 0) console.log(pc.dim(`  stack: ${asked.map((k) => `${k}=${stack[k]}`).join(', ')} (feel-stack.json)`));
  printList('Conflictos: tocados a mano, no se han pisado (--force para reescribirlos)', plan.conflicts, pc.yellow);
  printList('Borrados por --prune', result.removed, pc.dim);
  if (!prune) printList('Huérfanos del generador (feel-react build --refresh --prune los borra)', plan.prune, pc.dim);
  printList('Huérfanos tocados a mano (no se borran)', plan.modifiedOrphans, pc.yellow);
  printList('Vistas del agente cuya semilla cambió (a reconciliar)', plan.reseeded, pc.cyan);
  if (evolution) console.log(pc.cyan(`  ${EVOLUTION_FILE}: qué cambió en el diseño y qué archivos del agente revisar.`));
  if (gate.accepted) console.log(pc.yellow('  Generado con un diseño NO listo (--accept-unready): queda estampado en feel-generated.json.'));
  if (!refresh) {
    console.log(`\nSiguiente:\n  cd ${where}\n  npm install\n  npm run dev\n  /${SKILL}`);
  }
}
