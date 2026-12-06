#!/usr/bin/env node
// La red que juzga lo EMITIDO (con red, minutos): genera la fixture `store` en una carpeta temporal (fuera del
// monorepo, como un proyecto de verdad), instala y ejecuta lo que un equipo y EAS ejecutarían: el lockfile que acepta
// `npm ci`, expo-doctor, typecheck, lint, feel:check, Jest, el export web, la aceptación generada desde el spec en
// Chromium, las capturas de la revisión de diseño y `expo prebuild` (la configuración nativa: Android en Windows y
// Linux, también iOS en macOS). Maestro y los builds de EAS quedan fuera: piden emulador o la cuenta del usuario.
//
//   npm run expo-check -w @feel-system/feel-expo [-- --keep] [-- --no-browser] [-- --node-modules <dir>]
//
// --node-modules <dir>: enlaza el node_modules de un proyecto ya instalado (el mismo package.json) en lugar de
// instalar (~20 min en Windows). Sirve para iterar; sin instalar no se comprueban el lockfile ni `expo prebuild` (el
// glob de @expo/config-plugins entra por el enlace y no termina).

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(here, '..', 'src', 'cli.js');
const args = process.argv.slice(2);
const keep = args.includes('--keep');
const browser = !args.includes('--no-browser');
const reuse = args.includes('--node-modules') ? path.resolve(args[args.indexOf('--node-modules') + 1] ?? '') : null;
const isWindows = process.platform === 'win32';
// Los puertos de playwright.config.ts: el export web y el servidor de mocks.
const PORTS = [4317, 4318];
// Ningún paso se acerca (el más lento, npm install, ~20 min en Windows): uno colgado falla en lugar de esperar siempre.
const STEP_TIMEOUT = 40 * 60 * 1000;

function step(title, command, commandArgs, cwd, env = {}) {
  process.stdout.write(`▸ ${title}… `);
  const started = Date.now();
  const result = spawnSync(command, commandArgs, {
    cwd,
    encoding: 'utf8',
    shell: isWindows,
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
    timeout: STEP_TIMEOUT
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (result.status !== 0) {
    const why = result.error?.code === 'ETIMEDOUT' ? ' sin terminar' : '';
    console.log(`FALLO${why} (${seconds}s)\n${(result.stdout ?? '').slice(-6000)}${(result.stderr ?? '').slice(-4000)}`);
    throw new Error(`${title} falló`);
  }
  console.log(`ok (${seconds}s)`);
  return result.stdout;
}

/** Un puerto ocupado haría que Playwright fallara (en CI no reutiliza servidores): mejor decirlo antes. */
const portFree = (port) =>
  new Promise((resolve) => {
    const server = net.createServer().once('error', () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });

// expo-doctor (`npm run doctor`) empieza por `eas --version`: EAS CLI global es requisito del proyecto generado.
const easCli = spawnSync('eas', ['--version'], { encoding: 'utf8', shell: isWindows });
if (easCli.status !== 0) {
  console.error('✖ falta EAS CLI global (requisito del proyecto generado): npm install -g eas-cli');
  process.exit(1);
}

const ws = fixtureWorkspace();
const app = path.join(ws, 'apps', 'store-expo');
try {
  const built = spawnSync(process.execPath, [CLI, 'build', 'specs/store', '--defaults', '--app-id', 'com.example.store'], {
    cwd: ws,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' }
  });
  if (built.status !== 0) throw new Error(`feel-expo build falló:\n${built.stdout}${built.stderr}`);
  console.log(`✔ generado en ${app}`);

  if (reuse) {
    if (!fs.existsSync(path.join(reuse, 'expo', 'package.json'))) throw new Error(`${reuse} no es un node_modules con Expo instalado`);
    fs.symlinkSync(reuse, path.join(app, 'node_modules'), 'junction');
    // Su lockfile también (expo-doctor lo pide): es el de esa instalación.
    const lock = path.join(path.dirname(reuse), 'package-lock.json');
    if (fs.existsSync(lock)) fs.copyFileSync(lock, path.join(app, 'package-lock.json'));
    console.log(`✔ node_modules${fs.existsSync(lock) ? ' y package-lock.json' : ''} de ${path.dirname(reuse)} (sin comprobar el lockfile)`);
  } else {
    step('npm install', 'npm', ['install', '--no-audit', '--no-fund'], app);
    // EAS instala con `npm ci`, que rechaza el lockfile del primer install (peers opcionales: docs/expo/02).
    step('npm install --package-lock-only', 'npm', ['install', '--package-lock-only', '--no-audit', '--no-fund'], app);
    step('npm ci --dry-run (lo que hará EAS)', 'npm', ['ci', '--dry-run', '--no-audit', '--no-fund'], app);
  }

  step('expo-doctor', 'npm', ['run', 'doctor'], app);
  step('typecheck', 'npm', ['run', 'typecheck'], app);
  step('lint', 'npm', ['run', 'lint'], app);
  step('feel:check', 'npm', ['run', 'feel:check'], app);
  step('jest', 'npm', ['test', '--', '--ci'], app);
  step('expo export -p web', 'npm', ['run', 'export:web'], app);

  if (browser) {
    const busy = [];
    for (const port of PORTS) if (!(await portFree(port))) busy.push(port);
    if (busy.length) throw new Error(`puertos ocupados: ${busy.join(', ')} (¿un npm run mocks o un servidor de otra aceptación?). Libéralos y repite.`);
    // Sin instalar Chromium aparte: si falta, lo descarga Playwright (preaccept), como a un usuario.
    console.log('▸ aceptación web (Playwright en Chromium a 412 px contra los mocks con estado)');
    const accept = spawnSync('npm', ['run', 'accept'], {
      cwd: app,
      encoding: 'utf8',
      shell: isWindows,
      env: { ...process.env, CI: '1' },
      maxBuffer: 64 * 1024 * 1024,
      timeout: STEP_TIMEOUT
    });
    const lines = (accept.stdout ?? '').split('\n').filter((line) => /✘|passed|failed|flaky|skipped/.test(line));
    console.log(lines.join('\n'));
    if (accept.status !== 0) throw new Error(`aceptación:\n${(accept.stdout ?? '').slice(-4000)}${(accept.stderr ?? '').slice(-2000)}`);

    step('capturas (npm run design:screens)', 'npm', ['run', 'design:screens'], app, { CI: '1' });
    const index = JSON.parse(fs.readFileSync(path.join(app, 'accept', 'design-screens.gen.json'), 'utf8'));
    const shots = [...new Set(index.screens.map((s) => s.screen).filter(Boolean))];
    const missing = shots.filter((file) => !fs.existsSync(path.join(app, file)));
    if (missing.length > 0) throw new Error(`capturas que faltan: ${missing.join(', ')}`);
    console.log(`✔ capturas: ${shots.length} pantallas para la revisión de diseño`);
  }

  // La configuración nativa (app.config.ts y los config plugins) sin compilar: lo que EAS Build hará primero. En
  // Windows y Linux, `expo prebuild` solo genera Android. Con un node_modules enlazado no se puede: withPackageRefactor
  // busca con un glob que entra por el enlace y no termina.
  if (reuse) {
    console.log('▸ expo prebuild: omitido con --node-modules (necesita un node_modules instalado de verdad)');
    console.log('✔ expo-check en verde (sin lockfile ni prebuild)');
  } else {
    const platform = process.platform === 'darwin' ? 'all' : 'android';
    step(`expo prebuild (${platform})`, 'npx', ['expo', 'prebuild', '--no-install', '--clean', '--platform', platform], app, { CI: '1' });
    const manifest = fs.readFileSync(path.join(app, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    const gradle = fs.readFileSync(path.join(app, 'android', 'app', 'build.gradle'), 'utf8');
    if (!/applicationId\s+['"]com\.example\.store\.dev['"]/.test(gradle)) throw new Error('android/app/build.gradle sin el applicationId de la variante development');
    if (!/android:scheme="store-development"/.test(manifest)) throw new Error('AndroidManifest.xml sin el esquema de deep links de la variante');
    console.log('✔ nativo: applicationId y esquema de la variante development en el proyecto Android');
    console.log('✔ expo-check en verde');
  }
} catch (error) {
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
} finally {
  if (keep || process.exitCode) console.log(`  proyecto: ${app}`);
  else {
    // El enlace se quita primero y sin seguirlo; si no se puede, no se borra nada: un borrado recursivo que lo
    // atravesara se llevaría el node_modules enlazado.
    const link = path.join(app, 'node_modules');
    let linked = false;
    try {
      linked = fs.lstatSync(link).isSymbolicLink();
    } catch {
      linked = false;
    }
    if (linked) fs.unlinkSync(link);
    if (reuse && fs.existsSync(link)) console.log(`  proyecto: ${app} (no se borra: ${link} sigue enlazado)`);
    else {
      // En Windows, el antivirus o el indexador retienen a veces la carpeta recién usada (EBUSY): se reintenta y, si
      // sigue, se avisa sin cambiar el resultado de las comprobaciones.
      try {
        fs.rmSync(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
      } catch (error) {
        console.log(`  no se pudo borrar ${ws} (${error.code}): bórralo a mano`);
      }
    }
  }
}
