#!/usr/bin/env node
// La red que juzga lo EMITIDO (con red, minutos): genera la fixture `store` (la de feel-react) en una carpeta temporal,
// instala y ejecuta las puertas del proyecto: typecheck, lint, feel:check, tests y build. Sobre lo construido comprueba la
// carga perezosa (nada de src/modules en el arranque, ningún chunk de un módulo importa otro, presupuesto del shell) y que
// los mocks no viajan a producción; por último, la aceptación generada desde el spec, en partes paralelas, y las capturas.
//
//   npm run angular-check -w @feel-system/feel-angular [-- --keep] [-- --no-browser] [-- --shards 4]
//        [-- --app <app>] [-- --workspace <dir>] [-- --report <archivo.json>] [-- --node-modules <proyecto>/node_modules]
//
// Las mismas opciones que react-check. --node-modules enlaza una instalación con el mismo package.json, en vez de instalar.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appDir, feelAngular, fixtureWorkspace } from '../test/helpers.js';
import { todoInventory } from '../src/lib/todos.js';
import { runShards } from '../../feel-react/scripts/lib/shards.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const uiDir = path.resolve(here, '..', '..', 'feel-ui');
const option = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const keep = process.argv.includes('--keep');
const browser = !process.argv.includes('--no-browser');
const appName = option('app') ?? 'store';
const source = option('workspace');
const installed = option('node-modules');
const shards = Number(option('shards') ?? 4);
const reportFile = option('report') ? path.resolve(option('report')) : null;
const report = { app: appName, workspace: source ? path.resolve(source) : 'fixtures/workspace', platform: process.platform, startedAt: new Date().toISOString(), ok: false, steps: [], measures: {}, todos: null };

// Presupuesto del arranque (main.ts y sus imports estáticos), gzip. Subirlo es una decisión, no un efecto secundario.
const SHELL_BUDGET_KB = 160;

async function step(title, command, args, cwd, env = {}) {
  const started = Date.now();
  const { status, out } = await new Promise((resolve) => {
    const child = spawn(command, args, { cwd, shell: process.platform === 'win32', env: { ...process.env, NO_COLOR: '1', ...env } });
    let text = '';
    child.stdout.on('data', (data) => (text += data));
    child.stderr.on('data', (data) => (text += data));
    child.on('close', (code) => resolve({ status: code, out: text }));
  });
  const seconds = Number(((Date.now() - started) / 1000).toFixed(1));
  report.steps.push({ title, ok: status === 0, seconds });
  if (status !== 0) throw new Error(`${title} falló (${seconds}s)\n${out.slice(-6000)}`);
  console.log(`✔ ${title} (${seconds}s)`);
  return out;
}
/** Pasos que no dependen entre sí, a la vez; si falla alguno, los errores de todos. */
async function together(...steps) {
  const failed = (await Promise.allSettled(steps)).filter((r) => r.status === 'rejected');
  if (failed.length) throw new Error(failed.map((r) => r.reason.message).join('\n\n'));
}

/** Lo que carga un chunk de esbuild sin que nadie lo pida: él y sus imports estáticos. */
function staticClosure(outputs, key, seen = new Set()) {
  if (seen.has(key)) return seen;
  seen.add(key);
  for (const { path: next, kind } of outputs[key]?.imports ?? []) if (kind === 'import-statement' && outputs[next]) staticClosure(outputs, next, seen);
  return seen;
}
const modulesOf = (outputs, key) => new Set(Object.keys(outputs[key].inputs ?? {}).map((input) => /(?:^|\/)src\/modules\/([^/]+)\//.exec(input)?.[1]).filter(Boolean));

function checkBundle(app) {
  const dist = path.join(app, 'dist');
  const { outputs } = JSON.parse(fs.readFileSync(path.join(dist, 'browser-stats.json'), 'utf8'));
  const entry = Object.keys(outputs).find((key) => /(^|\/)src\/main\.ts$/.test(outputs[key].entryPoint ?? ''));
  if (!entry) throw new Error('browser-stats.json no tiene la entrada src/main.ts');
  const shell = [...staticClosure(outputs, entry)];
  const leaked = shell.filter((key) => modulesOf(outputs, key).size);
  if (leaked.length) throw new Error(`código de módulos en el arranque: ${leaked.join(', ')}`);

  const pages = Object.keys(outputs).filter((key) => /src\/modules\/[^/]+\/pages\/.*-page\.ts$/.test(outputs[key].entryPoint ?? ''));
  const seeded = fs.readdirSync(path.join(app, 'src', 'modules'), { recursive: true }).filter((file) => /-page\.ts$/.test(file));
  if (pages.length !== seeded.length) throw new Error(`${seeded.length} páginas y ${pages.length} chunks de página`);
  for (const key of Object.keys(outputs)) {
    const own = modulesOf(outputs, key);
    if (!own.size) continue;
    const all = new Set([...staticClosure(outputs, key)].flatMap((other) => [...modulesOf(outputs, other)]));
    if (all.size > 1) throw new Error(`${key} mezcla módulos: ${[...all].join(', ')}`);
  }
  report.measures.lazyPages = pages.length;
  console.log(`✔ carga perezosa: ${pages.length} páginas en chunks propios, módulos aislados, ninguna en el arranque`);

  const kb = shell.reduce((n, key) => n + zlib.gzipSync(fs.readFileSync(path.join(dist, path.basename(key)))).length, 0) / 1024;
  report.measures.shellKb = Number(kb.toFixed(1));
  if (kb > SHELL_BUDGET_KB) throw new Error(`el arranque pesa ${kb.toFixed(1)} kB gz (presupuesto ${SHELL_BUDGET_KB} kB)`);
  console.log(`✔ arranque: ${kb.toFixed(1)} kB gz (presupuesto ${SHELL_BUDGET_KB} kB)`);

  const scripts = fs.readdirSync(dist).filter((file) => file.endsWith('.js'));
  const mocked = scripts.filter((file) => /\[MSW\]|mockServiceWorker/.test(fs.readFileSync(path.join(dist, file), 'utf8')));
  if (mocked.length || scripts.includes('mockServiceWorker.js')) throw new Error(`mocks en el build de producción: ${mocked.join(', ')}`);
  console.log('✔ mocks: fuera del build de producción');
}

async function checkAcceptance(app) {
  const started = Date.now();
  await step('build de aceptación', 'npx', ['ng', 'build', '--configuration', 'accept', '--output-path', 'dist-accept'], app);
  const dist = ['dist-accept/browser', 'dist-accept'].map((dir) => path.join(app, dir)).find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  const { passed, failed, out } = await runShards(app, { dist, count: shards });
  // Los casos que solo pasan cuando el agente completa los TODO(feel) de una sonda son del diseño, no del framework: la lista
  // de feel-react vale para los dos. Falla uno que no está y también uno de la lista que ya pasa.
  const known = JSON.parse(fs.readFileSync(path.resolve(here, '..', '..', 'feel-react', 'test', 'probes.accept-known.json'), 'utf8'))[appName] ?? [];
  const unexpected = failed.filter((title) => !known.includes(title));
  const fixed = known.filter((title) => !failed.includes(title));
  report.measures.acceptance = { passed, failed: failed.length, known: known.length };
  report.steps.push({ title: 'aceptación', ok: !unexpected.length && !fixed.length, seconds: Math.round((Date.now() - started) / 1000) });
  if (unexpected.length) throw new Error(`aceptación: ${unexpected.length} casos fallan\n${unexpected.join('\n')}\n\n${out.slice(out.search(/^\s+1\) /m)).slice(0, 9000)}`);
  if (fixed.length) throw new Error(`en Angular ya pasan y probes.accept-known.json los da por fallidos: ${fixed.join(' · ')}`);
  console.log(`✔ aceptación: ${passed} casos en ${shards} partes${known.length ? `, ${known.length} conocidos que completa el agente` : ''}`);

  // Las capturas van con la configuración del proyecto tal cual: así también se prueban sus servidores.
  await step('capturas (npm run design:screens)', 'npm', ['run', 'design:screens'], app, { CI: '1', FEEL_SCREEN_WIDTH: '1280' });
  const { screens } = JSON.parse(fs.readFileSync(path.join(app, 'accept', 'design-screens.gen.json'), 'utf8'));
  const shots = [...new Set(screens.map((s) => s.screen).filter(Boolean))];
  const missing = shots.filter((file) => !fs.existsSync(path.join(app, file)));
  if (missing.length) throw new Error(`capturas que faltan: ${missing.join(', ')}`);
  report.measures.screens = shots.length;
  console.log(`✔ capturas: ${shots.length} pantallas`);
}

// La ruta real: con la corta de Windows (ANTONI~1) Vite no encuentra los archivos de los tests.
const ws = fs.realpathSync.native(fixtureWorkspace(source ? { source: path.resolve(source), app: appName } : { app: appName }));
const app = appDir(ws, appName);
try {
  // @feel-system/ui aún no está publicado: el generador lo empaqueta en vendor/, el mismo camino que sigue un usuario.
  if (!fs.existsSync(path.join(uiDir, 'theme', 'object.js'))) await step('compilar @feel-system/ui', 'npm', ['run', 'build'], uiDir);
  const built = feelAngular(ws, 'build', appName, '--defaults', '--ui', 'vendor');
  if (built.status !== 0) throw new Error(`feel-angular build falló:\n${built.out}`);
  report.todos = todoInventory(app);
  console.log(`✔ generado; TODO(feel): ${report.todos.total}`);

  if (installed) fs.symlinkSync(path.resolve(installed), path.join(app, 'node_modules'), 'junction');
  else await step('npm install', 'npm', ['install', '--no-audit', '--no-fund'], app);
  await together(
    step('typecheck', 'npm', ['run', 'typecheck'], app),
    step('lint', 'npm', ['run', 'lint'], app),
    step('feel:check', 'npm', ['run', 'feel:check'], app)
  );
  // Los dos usan .angular/cache: uno detrás de otro.
  await step('test', 'npm', ['test'], app);
  await step('build', 'npx', ['ng', 'build', '--stats-json'], app);
  checkBundle(app);
  if (browser) {
    await step('Chromium', 'npx', ['playwright', 'install', 'chromium'], app);
    await checkAcceptance(app);
  }
  console.log('✔ angular-check en verde');
  report.ok = true;
} catch (error) {
  console.error(`✖ ${error.message}`);
  report.error = error.message.slice(0, 4000);
  process.exitCode = 1;
} finally {
  if (reportFile) {
    fs.mkdirSync(path.dirname(reportFile), { recursive: true });
    fs.writeFileSync(reportFile, `${JSON.stringify({ ...report, finishedAt: new Date().toISOString() }, null, 2)}\n`);
    console.log(`  informe: ${reportFile}`);
  }
  if (keep || process.exitCode) console.log(`  proyecto: ${app}`);
  else {
    // El enlace a otra instalación se quita antes: borrar la carpeta no debe seguirlo.
    if (installed) fs.rmSync(path.join(app, 'node_modules'), { force: true });
    fs.rmSync(ws, { recursive: true, force: true });
  }
}
