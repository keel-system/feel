#!/usr/bin/env node
// Las redes y las pruebas de feel-system en sandboxes de la nube, una por sandbox y en paralelo: lo que en local corre en
// serie (react-check de store y de cada sonda, expo-check, las suites) termina en lo que tarde la más lenta, y en Linux.
// No gasta tokens: solo cómputo. Port reducido de keel-system/scripts/cloud-runs/nets.js. Guía: CORRIDAS-EN-LA-NUBE.md.
//
//   node scripts/cloud-runs/nets.js list [--group <g,…>]
//   node scripts/cloud-runs/nets.js run --group unit,react,angular,parity,expo,all | --nets "<paquete>:<script>[ args];…"
//        [--size <tamaño para todas>] [--max-parallel 6] [--ttl 3h] [--detach] [--dir <carpeta de lotes>] [--verbose]
//        [--replace]
//        Se niega si ya hay otra tanda en marcha (sandboxes feel-net-* vivos): la vieja ya no mide el árbol de ahora.
//        --replace la para y lanza la nueva.
//   node scripts/cloud-runs/nets.js status <lote>
//   node scripts/cloud-runs/nets.js watch  <lote> [--every <min>]   trae cada red al terminar, BORRA su sandbox y lanza las encoladas
//   node scripts/cloud-runs/nets.js fetch  <lote> [--net <slug>]
//   node scripts/cloud-runs/nets.js remove <lote>                   elimina los sandboxes que queden
//
// Lo que viaja es el ÁRBOL DE TRABAJO tal como está (también lo no commiteado: un arreglo en curso). Un LOTE es una
// carpeta (<dir>/<AAAAMMDD-HHMM>/) con nets-batch.json y, por red, <slug>/net.log, net.exit, resources.log y setup.log.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CLOUD_RUNS_DIR, DEFAULT_NET_BATCHES_DIR, PREFIX, PROVISION_SCRIPT, REMOTE_WORKSPACE, REPO_ROOT, RESOURCE_STATUS_LINES,
  createBatchDir, createSandbox, downloadPacked, execInSandbox, lastLine, minutesBetween, packWorkingTree, parseArgs,
  parseKeyValues, readJson, resolveBatchDir, sbxCloud, sizeOf, stampedName, timestamp, uploadFiles, writeJson
} from './lib/sandbox.js';
import { catalog, netSlug, selectNets, sizeFor } from './lib/net-catalog.js';

const RUNNER = 'run-net.sh';
const BATCH_FILE = 'nets-batch.json';
const WATCH_PID = 'watch.pid';
const TREE = 'feel-system.tgz';

export const STATE = {
  queued: 'queued',
  creating: 'creating',
  running: 'running',
  passed: 'passed',
  failed: 'failed',
  setupFailed: 'setup-failed',
  unreachable: 'unreachable'
};
const FINAL = new Set([STATE.passed, STATE.failed, STATE.setupFailed, STATE.unreachable]);

// ---------------------------------------------------------------- funciones puras

export const netSandboxName = (slug, stamp) => stampedName(`${PREFIX}-net`, slug, stamp);

/**
 * Las tandas de redes vivas, a partir de la salida de `sbx --cloud ls`: sufijo HHMM del lote → nombres de sus sandboxes.
 * Solo las de feel (`feel-net-<red>-<HHMM>`, con o sin el prefijo del agente `claude/`): las de keel-system viven en la
 * misma cuenta y no se tocan.
 */
export function liveNetBatches(lsOutput) {
  const batches = new Map();
  for (const line of String(lsOutput).split('\n').slice(1)) {
    const name = line.trim().split(/\s+/)[0] ?? '';
    const match = new RegExp(`^(?:[a-z]+/)?${PREFIX}-net-.+-(\\d{4})$`).exec(name);
    if (!match) continue;
    if (!batches.has(match[1])) batches.set(match[1], []);
    batches.get(match[1]).push(name);
  }
  return batches;
}

/** La versión de @playwright/test del catálogo de feel-react: la de las dependencias de sistema del sandbox. */
export function playwrightVersion(root = REPO_ROOT) {
  const text = fs.readFileSync(path.join(root, 'packages', 'feel-react', 'src', 'lib', 'stack-catalog.js'), 'utf8');
  const match = /'@playwright\/test':\s*\{\s*version:\s*'([^']+)'/.exec(text);
  if (!match) throw new Error('stack-catalog.js de feel-react no fija @playwright/test');
  return match[1];
}

const splitList = (value, separator) => (typeof value === 'string' ? value.split(separator).map((item) => item.trim()).filter(Boolean) : null);

// ---------------------------------------------------------------- lote

const resolveBatch = (ref, dir = DEFAULT_NET_BATCHES_DIR) => resolveBatchDir(ref, dir, BATCH_FILE);
const readBatch = (dir) => readJson(path.join(dir, BATCH_FILE));
const writeBatch = (dir, batch) => writeJson(path.join(dir, BATCH_FILE), batch);
const git = (args) => execFileSync('git', ['-C', REPO_ROOT, ...args], { encoding: 'utf8' }).trim();

async function guardSingleBatch(batchesDir, options) {
  const live = liveNetBatches((await sbxCloud(['ls'], { quiet: true, allowFailure: true })).output);
  if (live.size === 0) return;
  const dirs = fs.existsSync(batchesDir) ? fs.readdirSync(batchesDir) : [];
  const describe = [...live].map(([hhmm, names]) => {
    const dir = dirs.filter((name) => name.endsWith(`-${hhmm}`)).sort().at(-1);
    return { hhmm, names, dir: dir ? path.join(batchesDir, dir) : null };
  });
  if (!options.replace) {
    const list = describe.map(({ hhmm, names, dir }) => `  ${dir ? path.basename(dir) : `…-${hhmm}`}: ${names.length} sandbox(es)`).join('\n');
    throw new Error(`ya hay una tanda de redes en marcha:\n${list}\nEspera a que termine, o relanza con --replace para pararla y borrar sus sandboxes.`);
  }
  for (const { names, dir } of describe) {
    const pidFile = dir ? path.join(dir, WATCH_PID) : null;
    if (pidFile && fs.existsSync(pidFile)) {
      try {
        process.kill(Number(fs.readFileSync(pidFile, 'utf8').trim()));
      } catch {
        // Ya había terminado.
      }
      fs.rmSync(pidFile, { force: true });
    }
    for (const name of names) {
      await sbxCloud(['rm', '-f', name], { quiet: true, allowFailure: true });
      console.log(`--replace: borrado ${name}`);
    }
  }
}

// ---------------------------------------------------------------- comandos

function list(options) {
  const nets = options.group ? selectNets({ groups: splitList(options.group, ',') }) : catalog();
  let group = null;
  for (const entry of nets) {
    if (entry.group !== group) console.log(`\n${(group = entry.group)}`);
    console.log(`  ${entry.id}   (${sizeFor(entry.id)})`);
  }
}

async function launchNet(batchDir, batch, slug, options) {
  const entry = batch.nets[slug];
  const prefix = `[${slug}] `;
  entry.state = STATE.creating;
  writeBatch(batchDir, batch);
  try {
    await createSandbox(entry.sandbox, { size: sizeOf(entry.size), ttl: batch.ttl, onTimeout: 'delete' });
    await uploadFiles(entry.sandbox, batchDir, [[TREE, TREE], [RUNNER, RUNNER], [PROVISION_SCRIPT, PROVISION_SCRIPT]]);
    await execInSandbox(entry.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${PROVISION_SCRIPT} ${batch.playwright}${(entry.tools ?? []).map((tool) => ` --${tool}`).join('')}`, { prefix, quiet: !options.verbose });
    const encoded = Buffer.from(entry.command.join(' ')).toString('base64');
    await execInSandbox(entry.sandbox, `cd ${REMOTE_WORKSPACE} && bash ${RUNNER} ${encoded}`, { prefix, quiet: !options.verbose });
    entry.state = STATE.running;
    console.log(`${prefix}en marcha en ${entry.sandbox}`);
  } catch (err) {
    entry.state = STATE.setupFailed;
    entry.error = lastLine(err.message);
    console.log(`${prefix}FALLO al preparar: ${entry.error} (el sandbox se borra en la siguiente pasada de watch)`);
  }
  writeBatch(batchDir, batch);
}

async function run(options) {
  const nets = selectNets({ groups: splitList(options.group, ','), specs: splitList(options.nets, ';') });
  const batchesDir = options.dir ?? DEFAULT_NET_BATCHES_DIR;
  await guardSingleBatch(batchesDir, options);
  const stamp = timestamp();
  const batchDir = createBatchDir(batchesDir, stamp);
  console.log(`lote: ${batchDir}`);

  const tree = packWorkingTree(path.join(batchDir, TREE));
  for (const file of [RUNNER, PROVISION_SCRIPT]) fs.copyFileSync(path.join(CLOUD_RUNS_DIR, file), path.join(batchDir, file));
  console.log(`árbol: ${tree.files.length} archivos sobre ${tree.commit}${tree.dirty ? ' con cambios sin commitear' : ''}`);

  const batch = {
    commit: tree.commit,
    commitFull: git(['rev-parse', 'HEAD']),
    dirty: tree.dirty,
    createdAt: new Date().toISOString(),
    playwright: playwrightVersion(),
    ttl: options.ttl ?? '3h',
    maxParallel: Number(options['max-parallel'] ?? 6),
    nets: {}
  };
  for (const entry of nets) {
    const slug = netSlug(entry.id);
    batch.nets[slug] = {
      id: entry.id,
      command: entry.command,
      tools: entry.tools,
      size: options.size ? sizeOf(options.size).name : sizeFor(entry.id),
      sandbox: netSandboxName(slug, stamp),
      state: STATE.queued
    };
  }
  writeBatch(batchDir, batch);
  console.log(`${nets.length} red(es), como mucho ${batch.maxParallel} a la vez`);
  for (const [slug, entry] of Object.entries(batch.nets)) console.log(`  ${slug}: ${entry.size}`);

  const first = Object.keys(batch.nets).slice(0, batch.maxParallel);
  await Promise.all(first.map((slug) => launchNet(batchDir, batch, slug, options)));
  if (options.detach) {
    console.log(`\nSiguiente: node scripts/cloud-runs/nets.js watch ${path.basename(batchDir)}   (trae, borra y lanza las encoladas)`);
    return;
  }
  await watchBatch(batchDir, options);
}

const STATUS_SCRIPT = `W=${REMOTE_WORKSPACE}
echo "alive=$(pgrep -f '[n]et\\.command' >/dev/null && echo yes || echo no)"
echo "startedAt=$(cat $W/net.start 2>/dev/null)"
echo "endedAt=$(cat $W/net.end 2>/dev/null)"
echo "exitCode=$(cat $W/net.exit 2>/dev/null)"
${RESOURCE_STATUS_LINES}
echo "logTail=$(tail -n 2 $W/net.log 2>/dev/null | tr '\\n' ' ' | cut -c1-160)"`;

async function queryNet(entry) {
  const result = await execInSandbox(entry.sandbox, STATUS_SCRIPT, { quiet: true, allowFailure: true });
  if (result.code !== 0) return { error: lastLine(result.output) };
  return parseKeyValues(result.output);
}

function printNet(slug, entry, info = {}) {
  if (info.error) return console.log(`[${slug}] ${entry.state} (no responde: ${info.error})`);
  const minutes = entry.minutes ?? minutesBetween(info.startedAt, info.endedAt || new Date().toISOString());
  const memory = info.peakMemoryMb || entry.peakMemoryMb;
  console.log(`[${slug}] ${entry.state}${minutes != null ? `, ${minutes} min` : ''}${memory ? `, pico ${memory} MB` : ''}`);
  const oom = Number(info.oomKills ?? entry.oomKills ?? 0);
  if (oom > 0) console.log(`[${slug}]   ATENCIÓN: ${oom} proceso(s) muertos por falta de memoria: el rojo puede no ser de la red`);
  if (info.logTail && entry.state === STATE.running) console.log(`[${slug}]   ${info.logTail}`);
}

async function status(options) {
  const batchDir = resolveBatch(options._[1], options.dir);
  const batch = readBatch(batchDir);
  await Promise.all(Object.entries(batch.nets).map(async ([slug, entry]) => {
    printNet(slug, entry, entry.state === STATE.running ? await queryNet(entry) : {});
  }));
}

async function fetchNet(batchDir, entry, slug) {
  const packScript = `cd ${REMOTE_WORKSPACE} && FILES=""
for f in net.log net.exit net.start net.end net.command resources.log setup.log provision.log; do [ -f "$f" ] && FILES="$FILES $f"; done
tar -czf /tmp/results.tgz $FILES`;
  await downloadPacked(entry.sandbox, packScript, path.join(batchDir, slug));
}

async function fetchCommand(options) {
  const batchDir = resolveBatch(options._[1], options.dir);
  const batch = readBatch(batchDir);
  const slugs = options.net ? [options.net] : Object.keys(batch.nets);
  await Promise.all(slugs.map((slug) => fetchNet(batchDir, batch.nets[slug], slug)
    .then(() => console.log(`[${slug}] traída a ${path.join(batchDir, slug)}`))
    .catch((err) => console.log(`[${slug}] no se pudo traer: ${err.message}`))));
}

const removeSandbox = (entry) => sbxCloud(['rm', '--force', entry.sandbox], { quiet: true, allowFailure: true });

// Una pasada: cada red terminada se trae y su sandbox se BORRA, y las encoladas ocupan los huecos.
async function watchBatch(batchDir, options) {
  const intervalMs = Number(options.every ?? 2) * 60_000;
  const pidFile = path.join(batchDir, WATCH_PID);
  fs.writeFileSync(pidFile, String(process.pid));
  process.on('exit', () => fs.rmSync(pidFile, { force: true }));
  for (;;) {
    const batch = readBatch(batchDir);
    const entries = Object.entries(batch.nets);
    console.log(`\n${new Date().toLocaleTimeString()}`);
    for (const [slug, entry] of entries.filter(([, e]) => e.state === STATE.setupFailed && !e.sandboxRemoved)) {
      await fetchNet(batchDir, entry, slug).catch(() => {});
      await removeSandbox(entry);
      entry.sandboxRemoved = true;
      writeBatch(batchDir, batch);
    }
    await Promise.all(entries.filter(([, e]) => e.state === STATE.running).map(async ([slug, entry]) => {
      const info = await queryNet(entry);
      const done = !info.error && info.startedAt && info.alive === 'no';
      if (info.error || done) {
        if (done) {
          await fetchNet(batchDir, entry, slug).catch((err) => console.log(`[${slug}] no se pudo traer: ${err.message}`));
          entry.exitCode = info.exitCode === '' ? null : Number(info.exitCode);
          entry.state = entry.exitCode === 0 ? STATE.passed : STATE.failed;
        } else entry.state = STATE.unreachable;
        Object.assign(entry, {
          minutes: minutesBetween(info.startedAt, info.endedAt),
          peakMemoryMb: Number(info.peakMemoryMb) || null,
          oomKills: Number(info.oomKills) || 0
        });
        await removeSandbox(entry);
        entry.sandboxRemoved = true;
        writeBatch(batchDir, batch);
      }
      printNet(slug, entry, info);
    }));
    const busy = Object.values(batch.nets).filter((e) => [STATE.creating, STATE.running].includes(e.state)).length;
    const queued = Object.keys(batch.nets).filter((slug) => batch.nets[slug].state === STATE.queued);
    const launches = queued.slice(0, Math.max(0, batch.maxParallel - busy));
    await Promise.all(launches.map((slug) => launchNet(batchDir, batch, slug, options)));
    if (Object.values(batch.nets).every((e) => FINAL.has(e.state))) break;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  summarize(batchDir);
}

function summarize(batchDir) {
  const batch = readBatch(batchDir);
  console.log(`\nLote ${path.basename(batchDir)} (${batch.commit}${batch.dirty ? ' + cambios sin commitear' : ''}):`);
  for (const [slug, entry] of Object.entries(batch.nets)) {
    const verdict = { passed: 'OK   ', failed: 'FALLA', [STATE.setupFailed]: 'SETUP', unreachable: '¿?   ' }[entry.state] ?? entry.state;
    const extra = [entry.minutes != null && `${entry.minutes} min`, entry.peakMemoryMb && `${entry.peakMemoryMb} MB`, entry.oomKills && `${entry.oomKills} OOM`].filter(Boolean);
    console.log(`  ${verdict} ${entry.id}${extra.length ? ` (${extra.join(', ')})` : ''}`);
    if (entry.state === STATE.failed || entry.state === STATE.setupFailed) console.log(`        ${path.join(batchDir, slug)}`);
  }
  const failed = Object.values(batch.nets).filter((e) => e.state !== STATE.passed).length;
  if (failed) process.exitCode = 1;
}

async function removeCommand(options) {
  const batchDir = resolveBatch(options._[1], options.dir);
  const batch = readBatch(batchDir);
  await Promise.all(Object.entries(batch.nets).map(async ([slug, entry]) => {
    if (entry.sandboxRemoved || entry.state === STATE.queued) return;
    const result = await removeSandbox(entry);
    entry.sandboxRemoved = result.code === 0;
    console.log(`[${slug}] ${entry.sandbox}: ${result.code === 0 ? 'borrado' : lastLine(result.output)}`);
  }));
  writeBatch(batchDir, batch);
}

const COMMANDS = {
  list: async (options) => list(options),
  run,
  status,
  watch: (options) => watchBatch(resolveBatch(options._[1], options.dir), options),
  fetch: fetchCommand,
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
