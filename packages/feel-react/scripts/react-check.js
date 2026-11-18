#!/usr/bin/env node
// La red que juzga lo EMITIDO (con red, minutos): genera la fixture `store` (fixtures/workspace: tres
// módulos, todos los tipos de sección) en una carpeta temporal, instala @feel-system/ui empaquetado desde
// este repo y ejecuta las puertas del proyecto: typecheck, lint, feel:check, tests y build. Sobre dist/
// comprueba la carga perezosa (nada de src/modules en el shell, ningún chunk de un módulo importa otro
// módulo, presupuesto del shell) y los mocks; por último, las pruebas de aceptación generadas desde el
// spec (`npm run accept`: Playwright contra la app construida sobre el servidor de mocks con estado).
//
//   npm run react-check -w @feel-system/feel-react [-- --keep] [-- --no-browser]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { feelReact, fixtureWorkspace, storeDir } from '../test/helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const uiDir = path.resolve(here, '..', '..', 'feel-ui');
const keep = process.argv.includes('--keep');
const browser = !process.argv.includes('--no-browser');
const isWindows = process.platform === 'win32';

// Presupuesto del shell (entrada + sus imports estáticos), gzip. Hoy ronda los 130 kB: React, React DOM,
// TanStack Router y Query, Zustand y zod. Subirlo es una decisión, no un efecto secundario.
const SHELL_BUDGET_KB = 160;

function step(title, command, args, cwd, env = {}) {
  process.stdout.write(`▸ ${title}… `);
  const started = Date.now();
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: isWindows, env: { ...process.env, ...env } });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (result.status !== 0) {
    console.log(`FALLO (${seconds}s)\n${result.stdout}${result.stderr}`);
    throw new Error(`${title} falló`);
  }
  console.log(`ok (${seconds}s)`);
  return result.stdout;
}

/** Cierre transitivo de los imports estáticos de un chunk del manifiesto de Vite. */
function staticClosure(manifest, key, seen = new Set()) {
  if (seen.has(key)) return seen;
  seen.add(key);
  for (const next of manifest[key]?.imports ?? []) staticClosure(manifest, next, seen);
  return seen;
}

const moduleOf = (key) => /^src\/modules\/([^/]+)\//.exec(key)?.[1] ?? null;

const ws = fixtureWorkspace();
const app = storeDir(ws);
try {
  const built = feelReact(ws, 'build', 'store', '--defaults');
  if (built.status !== 0) throw new Error(`feel-react build falló:\n${built.out}`);

  // @feel-system/ui aún no está publicado: se empaqueta desde el repo (compilado) y se instala el .tgz.
  if (!fs.existsSync(path.join(uiDir, 'theme', 'object.js'))) step('compilar @feel-system/ui', 'npm', ['run', 'build'], uiDir);
  const packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-ui-pack-'));
  const tgz = step('empaquetar @feel-system/ui', 'npm', ['pack', '--pack-destination', packDir, '--silent'], uiDir).trim().split('\n').pop();
  const pkgFile = path.join(app, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  pkg.dependencies['@feel-system/ui'] = `file:${path.join(packDir, tgz).split(path.sep).join('/')}`;
  fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);

  step('npm install', 'npm', ['install', '--no-audit', '--no-fund'], app);
  step('typecheck', 'npm', ['run', 'typecheck'], app);
  step('lint', 'npm', ['run', 'lint'], app);
  step('feel:check', 'npm', ['run', 'feel:check'], app);
  step('test', 'npm', ['test'], app);
  step('vite build (con mocks)', 'npx', ['vite', 'build', '--manifest'], app, { VITE_API_MOCKS: 'true' });

  const manifest = JSON.parse(fs.readFileSync(path.join(app, 'dist', '.vite', 'manifest.json'), 'utf8'));
  const [entryKey] = Object.entries(manifest).find(([, chunk]) => chunk.isEntry);
  const shell = staticClosure(manifest, entryKey);

  // Carga perezosa: el shell no contiene código de src/modules/ y cada página es un chunk dinámico.
  const leaked = [...shell].filter((key) => moduleOf(key));
  if (leaked.length > 0) throw new Error(`código de módulos en el chunk de entrada: ${leaked.join(', ')}`);
  const pages = Object.keys(manifest).filter((key) => /^src\/modules\/[^/]+\/pages\//.test(key) && manifest[key].isDynamicEntry);
  const modules = new Set(pages.map(moduleOf));
  if (modules.size < 3) throw new Error(`se esperaban páginas perezosas de 3 módulos y hay de ${modules.size}`);
  console.log(`✔ carga perezosa: ${pages.length} páginas de ${modules.size} módulos en chunks propios, ninguna en la entrada`);

  // Ningún chunk de un módulo arrastra (estáticamente) código de otro módulo.
  for (const key of Object.keys(manifest).filter(moduleOf)) {
    const foreign = [...staticClosure(manifest, key)].filter((other) => moduleOf(other) && moduleOf(other) !== moduleOf(key));
    if (foreign.length > 0) throw new Error(`${key} importa código de otro módulo: ${foreign.join(', ')}`);
  }
  console.log('✔ módulos aislados: ningún chunk de un módulo importa otro módulo');

  // Presupuesto del shell.
  const shellBytes = [...new Set([...shell].map((key) => manifest[key].file))]
    .map((file) => zlib.gzipSync(fs.readFileSync(path.join(app, 'dist', file))).length)
    .reduce((a, b) => a + b, 0);
  const shellKb = shellBytes / 1024;
  if (shellKb > SHELL_BUDGET_KB) throw new Error(`el shell pesa ${shellKb.toFixed(1)} kB gz (presupuesto ${SHELL_BUDGET_KB} kB)`);
  console.log(`✔ shell: ${shellKb.toFixed(1)} kB gz (presupuesto ${SHELL_BUDGET_KB} kB)`);

  // Vendors en chunks estables: react y tanstack en el shell por separado; los formularios, solo en las páginas.
  const shellFiles = [...shell].map((key) => path.posix.basename(manifest[key].file));
  for (const vendor of ['react', 'tanstack', 'zod']) {
    if (!shellFiles.some((file) => file.startsWith(`${vendor}-`))) throw new Error(`sin chunk de vendor "${vendor}" en el shell: ${shellFiles.join(', ')}`);
  }
  if (shellFiles.some((file) => file.startsWith('forms-'))) throw new Error('el chunk de formularios está en el shell');
  const forms = Object.values(manifest).some((chunk) => path.posix.basename(chunk.file).startsWith('forms-'));
  if (!forms) throw new Error('no hay chunk de vendor "forms"');
  console.log('✔ vendors: react, tanstack y zod en chunks propios del shell; forms solo en las páginas');

  // Mocks: el worker de MSW viaja en el build y MSW no pesa en el shell (se carga solo con VITE_API_MOCKS).
  if (!fs.existsSync(path.join(app, 'dist', 'mockServiceWorker.js'))) throw new Error('dist/ no contiene mockServiceWorker.js');
  const withMsw = [...shell].filter((key) => fs.readFileSync(path.join(app, 'dist', manifest[key].file), 'utf8').includes('[MSW]'));
  if (withMsw.length > 0) throw new Error(`MSW en el chunk de entrada: ${withMsw.join(', ')}`);
  console.log('✔ mocks: worker en dist/, MSW fuera del shell');

  if (browser) {
    step('instalar chromium', 'npx', ['playwright', 'install', 'chromium'], app);
    console.log('▸ aceptación (Playwright contra vite preview + mocks con estado)');
    const accept = spawnSync('npm', ['run', 'accept'], { cwd: app, encoding: 'utf8', shell: isWindows, env: { ...process.env, CI: '1' } });
    const lines = accept.stdout.split('\n').filter((line) => /✓|✘|passed|failed|flaky|skipped/.test(line));
    console.log(lines.join('\n'));
    if (accept.status !== 0) throw new Error(`aceptación:\n${accept.stdout.slice(-4000)}${accept.stderr.slice(-2000)}`);

    // Capturas de la revisión de diseño: el juicio contra Figma es del agente, pero las capturas deben salir.
    step('capturas (npm run design:screens)', 'npm', ['run', 'design:screens'], app, { CI: '1', FEEL_SCREEN_WIDTH: '1280' });
    const index = JSON.parse(fs.readFileSync(path.join(app, 'accept', 'design-screens.gen.json'), 'utf8'));
    const shots = [...new Set(index.screens.map((s) => s.screen).filter(Boolean))];
    const missing = shots.filter((file) => !fs.existsSync(path.join(app, file)));
    if (missing.length > 0) throw new Error(`capturas que faltan: ${missing.join(', ')}`);
    console.log(`✔ capturas: ${shots.length} pantallas para la revisión de diseño`);
  }

  console.log('✔ react-check en verde');
} catch (error) {
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
} finally {
  if (keep || process.exitCode) console.log(`  proyecto: ${app}`);
  else fs.rmSync(ws, { recursive: true, force: true });
}
