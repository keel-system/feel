#!/usr/bin/env node
// Las corridas de /feel-generate-<generador> en un sandbox de la nube (PLAN-FEEL-REACT.md, R4): `feel-<generador> build`
// sobre un workspace de diseño real y el agente que compone las vistas, en un sandbox propio, sin ocupar tu equipo. Al terminar,
// las puertas finales se repiten SIN el agente (judge-run.sh) y lo traído se mide en un scorecard. Una corrida gasta
// la cuota de la suscripción: se lanza con el visto bueno del usuario. Guía: CORRIDAS-EN-LA-NUBE.md.
//
//   node scripts/cloud-runs/cloud-runs.js launch --workspace <dir> --app <app> [--generator react|angular|astro]
//        [--model <id>] [--size medium] [--ttl 8h] [--setup-only] [--dir <carpeta de corridas>] [--verbose] [--replace]
//   node scripts/cloud-runs/cloud-runs.js status <corrida>
//   node scripts/cloud-runs/cloud-runs.js watch  <corrida> [--every <min>]   espera al agente, juzga, trae, mide y DETIENE el sandbox
//   node scripts/cloud-runs/cloud-runs.js fetch  <corrida>                   trae lo que haya (también a medias)
//   node scripts/cloud-runs/cloud-runs.js score  <corrida>                   rehace scorecard.json y scorecard.md con lo traído
//   node scripts/cloud-runs/cloud-runs.js remove <corrida>                   borra el sandbox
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
import { runGenerator } from './lib/generators.js';
import { scorecard, scorecardMarkdown } from './lib/scorecard.js';

const RUN_FILE = 'run.json';
const RUN_SCRIPT = 'provision-run.sh';
const JUDGE_SCRIPT = 'judge-run.sh';
const DEFAULT_RUNS_DIR = path.join(fs.existsSync('D:/') ? 'D:/feel-eval' : path.join(process.env.HOME ?? process.env.USERPROFILE, 'feel-eval'), 'cloud-runs');
// Lo que no viaja del workspace de diseño: lo generado, lo instalado y los secretos (FIGMA_TOKEN va como secreto de la
// nube, nunca en un archivo).
const NOT_UPLOADED = new Set(['apps', 'node_modules', '.git', '.env']);

export const STATE = {
  setup: 'setup',
  ready: 'ready', // --setup-only: preparado, sin agente
  running: 'running',
  judging: 'judging',
  done: 'done',
  quotaExhausted: 'quota-exhausted',
  setupFailed: 'setup-failed',
  unreachable: 'unreachable'
};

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
  for (const name of live) await sbxCloud(['rm', '--force', name], { quiet: true, allowFailure: true });

  const stamp = timestamp();
  const runDir = createBatchDir(options.dir ?? DEFAULT_RUNS_DIR, `${app}-${generator.id}-${stamp}`);
  console.log(`corrida: ${runDir}`);
  const tree = packWorkingTree(path.join(runDir, 'feel-system.tgz'));
  if (tree.dirty) console.log('AVISO: feel-system tiene cambios sin commitear; viajan, pero la corrida no mide un commit');
  execFileSync(TAR, ['-czf', path.join(runDir, 'design.tgz'), '-C', workspace, ...designEntries(workspace)]);
  for (const file of [PROVISION_SCRIPT, RUN_SCRIPT, JUDGE_SCRIPT]) fs.copyFileSync(path.join(CLOUD_RUNS_DIR, file), path.join(runDir, file));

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
    setupOnly: Boolean(options['setup-only']),
    createdAt: new Date().toISOString(),
    state: STATE.setup
  };
  writeRun(runDir, run);
  const prefix = `[${app} ${generator.id}] `;
  try {
    // on-timeout stop: si vence el TTL, el sandbox se detiene y no se pierde el trabajo.
    await createSandbox(run.sandbox, { size: sizeOf(run.size), ttl: run.ttl, onTimeout: 'stop' });
    await uploadFiles(run.sandbox, runDir, [['feel-system.tgz', 'feel-system.tgz'], ['design.tgz', 'design.tgz'],
      [PROVISION_SCRIPT, PROVISION_SCRIPT], [RUN_SCRIPT, RUN_SCRIPT], [JUDGE_SCRIPT, JUDGE_SCRIPT]]);
    await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${PROVISION_SCRIPT} ${playwrightVersion()}`, { prefix, quiet: !options.verbose });
    const flags = [`--model ${run.model}`, run.setupOnly ? '--setup-only' : ''].filter(Boolean).join(' ');
    await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${RUN_SCRIPT} ${app} --generator ${generator.id} ${flags}`, { prefix, quiet: !options.verbose });
    run.state = run.setupOnly ? STATE.ready : STATE.running;
    console.log(`${prefix}${run.setupOnly ? 'preparado (sin agente)' : 'agente en marcha'} en ${run.sandbox}`);
  } catch (err) {
    run.state = STATE.setupFailed;
    run.error = lastLine(err.message);
    console.log(`${prefix}FALLO al preparar: ${run.error}`);
    await fetchRun(runDir, run).catch(() => {});
  }
  writeRun(runDir, run);
  if (run.state === STATE.running && !options.detach) await watchRun(runDir, options);
  else if (run.state === STATE.running) console.log(`\nSiguiente: node scripts/cloud-runs/cloud-runs.js watch ${path.basename(runDir)}`);
}

const STATUS_SCRIPT = `W=${REMOTE_WORKSPACE}
echo "alive=$(pgrep -f '[c]laude -p' >/dev/null && echo yes || echo no)"
echo "startedAt=$(cat $W/agent.start 2>/dev/null)"
echo "endedAt=$(cat $W/agent.end 2>/dev/null)"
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

async function fetchRun(runDir, run) {
  const folder = runGenerator(run.generator).project(run.app);
  const project = `design/apps/${folder}`;
  const packScript = `cd ${REMOTE_WORKSPACE} && FILES=""
for f in agent.jsonl agent.err agent.start agent.end agent.exit run.log provision.log resources.log judge.log gates.txt gates footprint.txt; do [ -e "$f" ] && FILES="$FILES $f"; done
if [ -d ${project} ]; then
  tar -czf /tmp/results.tgz $FILES -C ${REMOTE_WORKSPACE}/design/apps --transform 's,^${folder},project,' \\
    --exclude=node_modules --exclude=dist --exclude=dist-accept --exclude=vendor --exclude=test-results --exclude=.git --exclude=.angular --exclude=.astro ${folder}
else
  tar -czf /tmp/results.tgz $FILES
fi`;
  await downloadPacked(run.sandbox, packScript, runDir);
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

// Espera al agente; al terminar, lanza el juez (las puertas sin el agente) y, cuando acaba, trae, mide y detiene.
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
        console.log('cuota agotada: corrida detenida (el sandbox se conserva)');
        break;
      }
      run.agentExit = info.exitCode === '' ? null : Number(info.exitCode);
      run.agentMinutes = minutesBetween(info.startedAt, info.endedAt);
      run.state = STATE.judging;
      writeRun(runDir, run);
      await execInSandbox(run.sandbox, `cd ${REMOTE_WORKSPACE} && setsid nohup bash ${JUDGE_SCRIPT} ${run.app} ${runGenerator(run.generator).id} > judge.log 2>&1 < /dev/null & disown`, { quiet: true });
      console.log(`[${run.app} ${run.generator ?? 'react'}] el agente terminó (${run.agentExit}); juzgando sin él`);
    } else if (run.state === STATE.judging && info.judged === 'yes') {
      await fetchRun(runDir, run);
      run.state = STATE.done;
      run.peakMemoryMb = Number(info.peakMemoryMb) || null;
      writeRun(runDir, run);
      const card = score(runDir);
      await sbxCloud(['stop', run.sandbox], { quiet: true, allowFailure: true });
      console.log(`[${run.app} ${run.generator ?? 'react'}] juzgada y traída; sandbox detenido (remove para borrarlo)`);
      console.log(`puertas: ${JSON.stringify(card.gates)}`);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function removeCommand(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const run = readRun(runDir);
  const result = await sbxCloud(['rm', '--force', run.sandbox], { quiet: true, allowFailure: true });
  run.sandboxRemoved = result.code === 0;
  writeRun(runDir, run);
  console.log(`${run.sandbox}: ${result.code === 0 ? 'borrado' : lastLine(result.output)}`);
}

const COMMANDS = {
  launch,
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
