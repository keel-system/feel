#!/usr/bin/env node
// Las corridas de /feel-generate-<generador> en un sandbox de la nube (PLAN-FEEL-REACT.md, R4): `feel-<generador> build`
// sobre un workspace de diseño real y el agente que compone las vistas, en un sandbox propio, sin ocupar tu equipo. Al terminar,
// las puertas finales se repiten SIN el agente (judge-run.sh) y lo traído se mide en un scorecard. Una corrida gasta
// la cuota de la suscripción: se lanza con el visto bueno del usuario. Guía: CORRIDAS-EN-LA-NUBE.md.
//
//   node scripts/cloud-runs/cloud-runs.js launch --workspace <dir> --app <app> [--generator react|angular|astro]
//        [--model <id>] [--size medium] [--ttl 8h] [--setup-only] [--figma] [--dir <carpeta de corridas>] [--verbose] [--replace] [--accept-unapproved]
//   node scripts/cloud-runs/cloud-runs.js authorize <corrida> [--minutes 10]   con --figma: enseña la URL de Figma, canjea la vuelta y comprueba el MCP
//   node scripts/cloud-runs/cloud-runs.js start  <corrida> [--detach]        lanza el agente de una corrida preparada
//   node scripts/cloud-runs/cloud-runs.js status <corrida>
//   node scripts/cloud-runs/cloud-runs.js watch  <corrida> [--every <min>]   espera al agente, juzga, trae, mide y detiene el sandbox (con --figma: cierra la sesión y lo BORRA)
//   node scripts/cloud-runs/cloud-runs.js fetch  <corrida>                   trae lo que haya (también a medias)
//   node scripts/cloud-runs/cloud-runs.js score  <corrida>                   rehace scorecard.json y scorecard.md con lo traído
//   node scripts/cloud-runs/cloud-runs.js remove <corrida>                   cierra la sesión de Figma, si la hay, y borra el sandbox
//
// Con el MCP de Figma: launch --figma → authorize (el usuario, en su navegador) → start. Entre launch y start no hay agente ni gasto.
//
// Una CORRIDA es una carpeta (<dir>/<app>-<generador>-<AAAAMMDD-HHMM>/) con run.json, lo que se sube y, al final, lo traído:
// agent.jsonl, los logs, gates.txt y gates/, footprint.txt, project/ y el scorecard.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CLOUD_RUNS_DIR, PREFIX, PROVISION_SCRIPT, REMOTE_WORKSPACE, REPO_ROOT, RESOURCE_STATUS_LINES, TAR, createBatchDir,
  createSandbox, downloadPacked, execInSandbox, lastLine, minutesBetween, packWorkingTree, parseArgs, parseKeyValues,
  readJson, resolveBatchDir, sbxCloud, sizeOf, stampedName, timestamp, uploadFiles, writeJson
} from './lib/sandbox.js';
import { playwrightVersion } from './nets.js';
import {
  FIGMA_SCRIPT, REDACT_SCRIPT, addFigma, authorizeFigma, checkFigma, checkNetwork, closeFigma, parsePolicy, runNetwork
} from './lib/figma.js';
import { runGenerator } from './lib/generators.js';
import { scorecard, scorecardMarkdown } from './lib/scorecard.js';

const RUN_FILE = 'run.json';
const RUN_SCRIPT = 'provision-run.sh';
const START_SCRIPT = 'start-agent.sh';
const JUDGE_SCRIPT = 'judge-run.sh';
const REMOTE_FILES = [PROVISION_SCRIPT, RUN_SCRIPT, START_SCRIPT, JUDGE_SCRIPT, FIGMA_SCRIPT, REDACT_SCRIPT];
const DEFAULT_RUNS_DIR = path.join(fs.existsSync('D:/') ? 'D:/feel-eval' : path.join(process.env.HOME ?? process.env.USERPROFILE, 'feel-eval'), 'cloud-runs');
// Lo que no viaja del workspace de diseño: lo generado, lo instalado y los secretos (FIGMA_TOKEN va como secreto de la
// nube, nunca en un archivo).
const NOT_UPLOADED = new Set(['apps', 'node_modules', '.git', '.env']);

export const STATE = {
  setup: 'setup',
  ready: 'ready', // --setup-only: preparado, sin agente
  awaitingFigma: 'awaiting-figma', // --figma: preparado, falta que el usuario autorice
  figmaReady: 'figma-ready', // autorizado y con el MCP conectado, sin agente
  running: 'running',
  judging: 'judging',
  done: 'done',
  quotaExhausted: 'quota-exhausted',
  setupFailed: 'setup-failed',
  unreachable: 'unreachable'
};

/** El paso que toca en cada estado de una corrida, y los estados desde los que se puede dar. */
const STEPS = {
  authorize: [STATE.awaitingFigma, STATE.figmaReady],
  start: [STATE.ready, STATE.figmaReady],
  watch: [STATE.running, STATE.judging]
};

export function nextStep(run) {
  if (run.state === STATE.awaitingFigma) return 'authorize';
  return Object.keys(STEPS).find((step) => step !== 'authorize' && STEPS[step].includes(run.state)) ?? null;
}

export function assertStep(run, step) {
  if (STEPS[step].includes(run.state)) return;
  const next = nextStep(run);
  throw new Error(`${step} no toca con la corrida en «${run.state}»${next ? `: el siguiente paso es ${next}` : ''}`);
}

/**
 * Lo que se hace tras el juicio, en orden. Con Figma, el sandbox guarda una sesión del usuario: se cierra y se borra, siempre
 * después de traer (la sesión hace falta para tapar sus tokens en lo que se trae).
 */
export const finishSteps = (run) => (run.figma ? ['fetch', 'score', 'close-figma', 'delete'] : ['fetch', 'score', 'stop']);

export const runSandboxName = (app, generator, stamp) => stampedName(`${PREFIX}-run`, `${app}-${generator}`, stamp);

/** Las entradas de primer nivel de un workspace de diseño que se suben. */
export function designEntries(workspace) {
  return fs.readdirSync(workspace).filter((name) => !NOT_UPLOADED.has(name)).sort();
}

const resolveRun = (ref, dir = DEFAULT_RUNS_DIR) => resolveBatchDir(ref, dir, RUN_FILE);
const readRun = (dir) => readJson(path.join(dir, RUN_FILE));
const writeRun = (dir, run) => writeJson(path.join(dir, RUN_FILE), run);
const git = (args) => execFileSync('git', ['-C', REPO_ROOT, ...args], { encoding: 'utf8' }).trim();

async function launch(options) {
  const workspace = path.resolve(options.workspace ?? '');
  const app = options.app;
  const generator = runGenerator(options.generator);
  if (!app || !fs.existsSync(path.join(workspace, 'specs', app, 'app.feel.yaml'))) {
    throw new Error(`falta --workspace <dir> --app <app> con specs/<app>/app.feel.yaml (${workspace})`);
  }
  const live = (await sbxCloud(['ls'], { quiet: true, allowFailure: true })).output.split('\n')
    .map((line) => line.trim().split(/\s+/)[0] ?? '')
    .filter((name) => new RegExp(`^(?:[a-z]+/)?${PREFIX}-run-${app}-${generator.id}-\\d{4}$`).test(name));
  if (live.length && !options.replace) throw new Error(`ya hay una corrida de ${app} con ${generator.name} viva: ${live.join(', ')} (--replace la borra)`);
  for (const name of live) {
    await closeFigma(name);
    await sbxCloud(['rm', '--force', name], { quiet: true, allowFailure: true });
  }

  const stamp = timestamp();
  const runDir = createBatchDir(options.dir ?? DEFAULT_RUNS_DIR, `${app}-${generator.id}-${stamp}`);
  console.log(`corrida: ${runDir}`);
  const tree = packWorkingTree(path.join(runDir, 'feel-system.tgz'));
  if (tree.dirty) console.log('AVISO: feel-system tiene cambios sin commitear; viajan, pero la corrida no mide un commit');
  execFileSync(TAR, ['-czf', path.join(runDir, 'design.tgz'), '-C', workspace, ...designEntries(workspace)]);
  for (const file of REMOTE_FILES) fs.copyFileSync(path.join(CLOUD_RUNS_DIR, file), path.join(runDir, file));

  const run = {
    app,
    generator: generator.id,
    workspace,
    commit: tree.commit,
    commitFull: git(['rev-parse', 'HEAD']),
    dirty: tree.dirty,
    model: options.model ?? 'claude-sonnet-5-5',
    size: sizeOf(options.size ?? 'medium').name,
    ttl: options.ttl ?? '8h',
    sandbox: runSandboxName(app, generator.id, stamp),
    // Con Figma se para siempre antes del agente: falta la autorización.
    setupOnly: Boolean(options['setup-only'] || options.figma),
    acceptUnapproved: Boolean(options['accept-unapproved']), // el diseño cambió después de feel approve, a sabiendas
    figma: Boolean(options.figma),
    createdAt: new Date().toISOString(),
    state: STATE.setup
  };
  writeRun(runDir, run);
  const prefix = `[${app} ${generator.id}] `;
  try {
    // on-timeout stop: si vence el TTL, el sandbox se detiene y no se pierde el trabajo.
    const allowNetwork = run.figma ? runNetwork(parsePolicy((await sbxCloud(['policy', 'ls'], { quiet: true })).output).allow) : [];
    await createSandbox(run.sandbox, { size: sizeOf(run.size), ttl: run.ttl, onTimeout: 'stop', allowNetwork });
    // Antes de los minutos de preparación: la red no se puede cambiar después.
    if (run.figma) await checkNetwork(run.sandbox, allowNetwork);
    await uploadFiles(run.sandbox, runDir, ['feel-system.tgz', 'design.tgz', ...REMOTE_FILES].map((file) => [file, file]));
    await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${PROVISION_SCRIPT} ${playwrightVersion()}`, { prefix, quiet: !options.verbose });
    const flags = [`--model ${run.model}`, run.setupOnly ? '--setup-only' : '', run.acceptUnapproved ? '--accept-unapproved' : ''].filter(Boolean).join(' ');
    await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${RUN_SCRIPT} ${app} --generator ${generator.id} ${flags}`, { prefix, quiet: !options.verbose });
    if (run.figma) {
      const { mcp } = await addFigma(run.sandbox);
      if (mcp !== 'needs-auth') throw new Error(`el MCP de Figma no pide autorización, está en «${mcp ?? 'sin respuesta'}»`);
    }
    run.state = run.figma ? STATE.awaitingFigma : run.setupOnly ? STATE.ready : STATE.running;
    console.log(`${prefix}${run.setupOnly ? 'preparado (sin agente)' : 'agente en marcha'} en ${run.sandbox}`);
  } catch (err) {
    run.state = STATE.setupFailed;
    run.error = lastLine(err.message);
    console.log(`${prefix}FALLO al preparar: ${run.error}`);
    await fetchRun(runDir, run).catch(() => {});
  }
  writeRun(runDir, run);
  if (run.state === STATE.running && !options.detach) await watchRun(runDir, options);
  else printNext(runDir, run);
}

function printNext(runDir, run) {
  const step = nextStep(run);
  if (step) console.log(`\nSiguiente: node scripts/cloud-runs/cloud-runs.js ${step} ${path.basename(runDir)}`);
}

async function authorize(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const run = readRun(runDir);
  assertStep(run, 'authorize');
  await authorizeFigma(run.sandbox, { timeoutMs: Number(options.minutes ?? 10) * 60_000 });
  run.state = STATE.figmaReady;
  run.figmaSession = 'open';
  writeRun(runDir, run);
  console.log('Figma autorizado y el MCP conectado');
  printNext(runDir, run);
}

async function start(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const run = readRun(runDir);
  assertStep(run, 'start');
  if (run.figma) {
    const mcp = await checkFigma(run.sandbox);
    if (mcp !== 'connected') {
      run.state = STATE.awaitingFigma;
      writeRun(runDir, run);
      throw new Error(`el MCP de Figma no está conectado (${mcp}): repite authorize`);
    }
  }
  await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${START_SCRIPT} ${run.app} --generator ${runGenerator(run.generator).id} --model ${run.model}`, { quiet: !options.verbose });
  run.state = STATE.running;
  writeRun(runDir, run);
  console.log(`agente en marcha en ${run.sandbox}`);
  if (options.detach) printNext(runDir, run);
  else await watchRun(runDir, options);
}

const STATUS_SCRIPT = `W=${REMOTE_WORKSPACE}
echo "alive=$(pgrep -f '[c]laude -p' >/dev/null && echo yes || echo no)"
echo "startedAt=$(cat $W/agent.start 2>/dev/null)"
echo "endedAt=$(cat $W/agent.end 2>/dev/null || { pgrep -f '[c]laude -p' >/dev/null || date -u -r $W/agent.jsonl +%FT%TZ 2>/dev/null; })"
echo "exitCode=$(cat $W/agent.exit 2>/dev/null)"
echo "judged=$(grep -q 'juicio terminado' $W/judge.log 2>/dev/null && echo yes || echo no)"
echo "judging=$(pgrep -f '[j]udge-run.sh' >/dev/null && echo yes || echo no)"
echo "quota=$(tail -c 20000 $W/agent.jsonl 2>/dev/null | grep -ciE 'usage limit|limit reached|hit your [^ ]* ?limit|out of (extra )?usage')"
echo "events=$(wc -l < $W/agent.jsonl 2>/dev/null)"
${RESOURCE_STATUS_LINES}`;

async function queryRun(run) {
  const result = await execInSandbox(run.sandbox, STATUS_SCRIPT, { quiet: true, allowFailure: true });
  if (result.code !== 0) return { error: lastLine(result.output) };
  return parseKeyValues(result.output);
}

function printRun(run, info = {}) {
  if (info.error) return console.log(`[${run.app} ${run.generator ?? 'react'}] ${run.state} (no responde: ${info.error})`);
  const minutes = minutesBetween(info.startedAt, info.endedAt || new Date().toISOString());
  console.log(`[${run.app} ${run.generator ?? 'react'}] ${run.state}${minutes != null ? `, ${minutes} min` : ''}${info.events ? `, ${info.events} eventos` : ''}${info.peakMemoryMb ? `, pico ${info.peakMemoryMb} MB` : ''}`);
}

async function status(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const run = readRun(runDir);
  printRun(run, [STATE.running, STATE.judging].includes(run.state) ? await queryRun(run) : {});
}

/**
 * El script que empaqueta lo que se trae: una lista cerrada de archivos y el proyecto, nunca ~/.claude. Pasa por una copia
 * en la que se tapan los tokens que el agente haya podido copiar; si taparlos falla, no se trae nada.
 */
export function packResults(folder) {
  const project = `design/apps/${folder}`;
  return `set -e
cd ${REMOTE_WORKSPACE}
OUT=${REMOTE_WORKSPACE}/results && rm -rf "$OUT" /tmp/results.tgz && mkdir "$OUT"
for f in agent.jsonl agent.err agent.start agent.end agent.exit run.log provision.log resources.log judge.log gates.txt gates footprint.txt; do
  if [ -e "$f" ]; then cp -r "$f" "$OUT/"; fi
done
if [ -d ${project} ]; then
  mkdir "$OUT/project"
  tar -cf - -C ${project} --exclude=node_modules --exclude=dist --exclude=dist-accept --exclude=vendor --exclude=test-results --exclude=.git --exclude=.angular --exclude=.astro . | tar -xf - -C "$OUT/project"
fi
python3 ${REDACT_SCRIPT} "$OUT"
tar -czf /tmp/results.tgz -C "$OUT" .
rm -rf "$OUT"`;
}

async function fetchRun(runDir, run) {
  const folder = runGenerator(run.generator).project(run.app);
  await downloadPacked(run.sandbox, packResults(folder), runDir);
}

function score(runDir) {
  const run = readRun(runDir);
  const generator = runGenerator(run.generator);
  const card = { app: run.app, generator: generator.id, commit: run.commit, dirty: run.dirty, model: run.model, state: run.state, ...scorecard(runDir, { generator: generator.name }) };
  card.agent.minutes = run.agentMinutes ?? null;
  if (card.agent.quota && run.state !== STATE.quotaExhausted) card.state = STATE.quotaExhausted;
  writeJson(path.join(runDir, 'scorecard.json'), card);
  fs.writeFileSync(path.join(runDir, 'scorecard.md'), scorecardMarkdown(card, `Corrida ${path.basename(runDir)} (${run.app}, ${generator.name}, feel-system ${run.commit}${run.dirty ? ' + cambios' : ''}, ${run.model})`));
  console.log(`scorecard: ${path.join(runDir, 'scorecard.md')}`);
  return card;
}

// Si traer falla, lanza antes de cerrar o borrar nada: la corrida sigue en «judging» y watch lo repite.
async function finishRun(runDir, run) {
  let card;
  const actions = {
    fetch: async () => {
      await fetchRun(runDir, run);
      if (!fs.existsSync(path.join(runDir, 'gates.txt')) || !fs.existsSync(path.join(runDir, 'project'))) throw new Error('lo traído está incompleto (gates.txt, project/): el sandbox se conserva');
      run.state = STATE.done;
      writeRun(runDir, run);
    },
    score: () => {
      card = score(runDir);
    },
    'close-figma': () => closeRunFigma(run),
    delete: () => deleteSandbox(run),
    stop: async () => {
      await sbxCloud(['stop', run.sandbox], { quiet: true, allowFailure: true });
      console.log('sandbox detenido (remove para borrarlo)');
    }
  };
  for (const step of finishSteps(run)) {
    await actions[step]();
    writeRun(runDir, run);
  }
  console.log(`[${run.app} ${run.generator ?? 'react'}] juzgada y traída`);
  console.log(`puertas: ${JSON.stringify(card.gates)}`);
}

async function closeRunFigma(run) {
  run.figmaSession = (await closeFigma(run.sandbox)) ? 'closed' : 'unconfirmed';
  console.log(run.figmaSession === 'closed' ? 'sesión de Figma cerrada'
    : 'AVISO: no se pudo confirmar el cierre de la sesión de Figma; quita el acceso de Claude Code en los ajustes de tu cuenta de Figma');
}

async function deleteSandbox(run) {
  const result = await sbxCloud(['rm', '--force', run.sandbox], { quiet: true, allowFailure: true });
  run.sandboxRemoved = result.code === 0;
  console.log(`${run.sandbox}: ${run.sandboxRemoved ? 'borrado' : `NO se borró (${lastLine(result.output)}); repite remove`}`);
}

// Espera al agente; al terminar, lanza el juez (las puertas sin el agente) y, cuando acaba, cierra la corrida (finishSteps).
async function watchRun(runDir, options) {
  const intervalMs = Number(options.every ?? 5) * 60_000;
  for (;;) {
    const run = readRun(runDir);
    if (![STATE.running, STATE.judging].includes(run.state)) break;
    const info = await queryRun(run);
    console.log(`\n${new Date().toLocaleTimeString()}`);
    printRun(run, info);
    if (info.error) {
      run.state = STATE.unreachable;
      run.error = info.error;
      writeRun(runDir, run);
      break;
    }
    if (run.state === STATE.running && info.alive === 'no' && info.startedAt) {
      if (Number(info.quota) > 0) {
        // Sin cuota no hay juicio que valga: se trae lo que hay y se para, para reanudar cuando se renueve.
        run.state = STATE.quotaExhausted;
        writeRun(runDir, run);
        await fetchRun(runDir, run).catch((err) => console.log(`no se pudo traer: ${err.message}`));
        await sbxCloud(['stop', run.sandbox], { quiet: true, allowFailure: true });
        console.log(`cuota agotada: corrida detenida (el sandbox se conserva${run.figma ? ', con la sesión de Figma abierta: remove la cierra' : ''})`);
        break;
      }
      run.agentExit = info.exitCode === '' ? null : Number(info.exitCode);
      run.agentMinutes = minutesBetween(info.startedAt, info.endedAt);
      run.state = STATE.judging;
      writeRun(runDir, run);
      await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && setsid nohup bash ${JUDGE_SCRIPT} ${run.app} ${runGenerator(run.generator).id} > judge.log 2>&1 < /dev/null & disown`, { quiet: true });
      console.log(`[${run.app} ${run.generator ?? 'react'}] el agente terminó (${run.agentExit}); juzgando sin él`);
    } else if (run.state === STATE.judging && info.judged === 'yes') {
      run.peakMemoryMb = Number(info.peakMemoryMb) || null;
      await finishRun(runDir, run);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function removeCommand(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const run = readRun(runDir);
  if (run.figma && run.figmaSession !== 'closed') await closeRunFigma(run);
  await deleteSandbox(run);
  writeRun(runDir, run);
}

const COMMANDS = {
  launch,
  authorize,
  start,
  status,
  watch: (options) => watchRun(resolveRun(options._[1], options.dir), options),
  fetch: async (options) => {
    const runDir = resolveRun(options._[1], options.dir);
    await fetchRun(runDir, readRun(runDir));
    console.log(`traída a ${runDir}`);
  },
  score: async (options) => score(resolveRun(options._[1], options.dir)),
  remove: removeCommand
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = parseArgs(process.argv.slice(2));
  const command = COMMANDS[options._[0]];
  if (!command) {
    const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
    const usage = lines.slice(0, lines.findIndex((line) => !line.startsWith('//')));
    console.log(usage.map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(options._[0] ? 2 : 0);
  }
  command(options).catch((err) => {
    console.error(`error: ${err.message}`);
    process.exit(1);
  });
}
