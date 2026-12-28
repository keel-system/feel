#!/usr/bin/env node
// La red que juzga lo EMITIDO (con red, minutos): genera una app de la fixture (la de feel-react) en una carpeta temporal,
// instala y ejecuta las puertas del proyecto: tipos, lint, feel:check, tests y build. Sobre lo construido, con el servidor de
// mocks: la aceptación generada desde el spec, en partes paralelas, el límite de JavaScript por página y las capturas.
//
//   npm run astro-check -w @feel-system/feel-astro [-- --keep] [-- --no-browser] [-- --shards 4]
//        [-- --app <app>] [-- --workspace <dir>] [-- --report <archivo.json>] [-- --node-modules <proyecto>/node_modules]
//
// Las mismas opciones que react-check. --node-modules enlaza una instalación con el mismo package.json, en vez de instalar.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CLIENT_CASE } from '../../feel-react/scripts/lib/parity.js';
import { runShards } from '../../feel-react/scripts/lib/shards.js';
import { todoInventory } from '../src/lib/todos.js';
import { appDir, feelAstro, fixtureWorkspace } from '../test/helpers.js';
import { serve } from './lib/serve.js';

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

async function checkAcceptance(app) {
  const started = Date.now();
  await step('build de aceptación', 'npx', ['astro', 'build', '--outDir', 'dist-accept'], app, { FEEL_MEDIA: 'true' });
  const dist = path.join(app, 'dist-accept');
  const { passed, failed, out } = await runShards(app, { dist, count: shards, serve });
  // Los casos que solo pasan cuando el agente completa los TODO(feel) de una sonda son del diseño: la lista es la de feel-react.
  // Falla uno que no está y también uno de la lista que ya pasa.
  const known = JSON.parse(fs.readFileSync(path.resolve(here, '..', '..', 'feel-react', 'test', 'probes.accept-known.json'), 'utf8'))[appName]
    // Su página llega ya con los datos: ese caso no existe en Astro (acceptance.js, `web: 'client'`).
    ?.filter((title) => !title.endsWith(CLIENT_CASE)) ?? [];
  const unexpected = failed.filter((title) => !known.includes(title));
  const fixed = known.filter((title) => !failed.includes(title));
  report.measures.acceptance = { passed, failed: failed.length, known: known.length };
  report.steps.push({ title: 'aceptación', ok: !unexpected.length && !fixed.length, seconds: Math.round((Date.now() - started) / 1000) });
  if (unexpected.length) throw new Error(`aceptación: ${unexpected.length} casos fallan\n${unexpected.join('\n')}\n\n${out.slice(out.search(/^\s+1\) /m)).slice(0, 9000)}`);
  if (fixed.length) throw new Error(`en Astro ya pasan y probes.accept-known.json los da por fallidos: ${fixed.join(' · ')}`);
  console.log(`✔ aceptación: ${passed} casos en ${shards} partes${known.length ? `, ${known.length} conocidos que completa el agente` : ''}`);

  const budget = await runShards(app, { dist, count: Math.min(shards, 2), project: 'javascript-budget', serve });
  const pages = [...budget.out.matchAll(/javascript (\S+): (\d+) kB of (\d+)/g)].map(([, id, kb]) => [id, Number(kb)]).sort(([, a], [, b]) => b - a);
  if (!pages.length) throw new Error(`el límite de JavaScript no midió ninguna página\n${budget.out.slice(-3000)}`);
  report.measures.javascriptKb = Object.fromEntries(pages);
  report.steps.push({ title: 'límite de JavaScript', ok: !budget.failed.length });
  if (budget.failed.length) throw new Error(`páginas por encima del límite de JavaScript: ${budget.failed.join(' · ')}\n${pages.map((p) => p.join(' ')).join('\n')}`);
  console.log(`✔ JavaScript: ${pages.length} páginas; la mayor, ${pages[0][0]} (${pages[0][1]} kB gz); la menor, ${pages.at(-1)[0]} (${pages.at(-1)[1]} kB)`);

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
  const built = feelAstro(ws, 'build', appName, '--defaults', '--ui', 'vendor');
  if (built.status !== 0) throw new Error(`feel-astro build falló:\n${built.out}`);
  report.todos = todoInventory(app);
  console.log(`✔ generado; TODO(feel): ${report.todos.total}`);

  if (installed) fs.symlinkSync(path.resolve(installed), path.join(app, 'node_modules'), 'junction');
  else await step('npm install', 'npm', ['install', '--no-audit', '--no-fund'], app);
  await together(
    step('typecheck', 'npm', ['run', 'typecheck'], app),
    step('lint', 'npm', ['run', 'lint'], app),
    step('feel:check', 'npm', ['run', 'feel:check'], app)
  );
  await step('test', 'npm', ['test'], app);
  await step('build', 'npx', ['astro', 'build'], app);
  if (fs.existsSync(path.join(app, 'dist', 'client', 'feel-media'))) throw new Error('las imágenes de los ejemplos viajan en el build de producción');
  if (browser) {
    await step('Chromium', 'npx', ['playwright', 'install', 'chromium'], app);
    await checkAcceptance(app);
  }
  console.log('✔ astro-check en verde');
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
    fs.rmSync(ws, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
