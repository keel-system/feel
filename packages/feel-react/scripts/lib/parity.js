// La equivalencia, medida: genera la MISMA app con feel-react y con otro generador web, pasa la aceptación del spec en las dos,
// contra los mismos mocks, y compara cada pantalla (páginas y modales) a 1280, 768 y 390 px:
//   · píxeles     cuántos cambian entre las dos capturas
//   · geometría   la caja de cada región y sección (data-feel-*), que además dice DÓNDE está la diferencia
//   · significado el árbol de accesibilidad: roles, nombres, textos y orden, línea a línea
//
// Lo usan los parity-check de feel-angular y feel-astro. Opciones (<otro>: el id del generador):
//   [--app store,forms-edge] [--workspace <dir>] [--shards 4] [--<otro>-modules <proyecto>/node_modules]
//   [--react-modules <proyecto>/node_modules] [--screens-only] [--sabotage] [--out <carpeta>] [--report <archivo.json>]
//
// --sabotage cambia una variante en la otra app: la red tiene que fallar. --screens-only salta la aceptación.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { feelReact, fixtureWorkspace } from '../../test/helpers.js';
import { runShards } from './shards.js';

/** Los casos que no existen en una app servida página a página (acceptance.js, `web: 'client'`): el de la carga y el de las pestañas con ruta. */
export const CLIENT_CASE = 'mientras el servidor tarda dice que está cargando';
export const isClientCase = (title) => title.endsWith(CLIENT_CASE) || /(^| › )las flechas recorren las pestañas de «[^»]+»$/.test(title);

/** Los casos escritos de la aceptación de un proyecto: `archivo › título`. */
function casesIn(project) {
  const root = path.join(project, 'accept');
  return fs
    .readdirSync(root, { recursive: true })
    .map((file) => String(file).split(path.sep).join('/'))
    .filter((file) => file.endsWith('.accept.gen.ts'))
    .flatMap((file) => [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/^\s*test\(("(?:[^"\\]|\\.)*")/gm)].map((m) => `${file} › ${JSON.parse(m[1])}`));
}

/**
 * En qué difiere la aceptación de las dos apps, o null. Las dos tienen los mismos casos y dan lo mismo; a una servida página a página
 * (`served`) le pueden faltar los de isClientCase, y solo esos, que se descuentan también del resultado de React.
 */
export function acceptanceGap({ cases, results, served }) {
  const [react, other] = [new Set(cases.react), new Set(cases.other)];
  const skipped = served ? cases.react.filter((c) => isClientCase(c) && !other.has(c)) : [];
  const uneven = [...cases.react.filter((c) => !other.has(c) && !skipped.includes(c)), ...cases.other.filter((c) => !react.has(c))];
  if (uneven.length) return `casos que solo están en una: ${uneven.join(' · ')}`;
  // Los fallidos vienen con el título del grupo delante: cuenta el nombre del caso.
  const names = new Set(skipped.map((c) => c.slice(c.indexOf(' › ') + 3)));
  const without = results.react.failed.filter((title) => ![...names].some((name) => title.endsWith(name)));
  const failedSkipped = results.react.failed.length - without.length;
  const expected = {
    passed: results.react.passed - (skipped.length - failedSkipped),
    failed: without
  };
  return JSON.stringify(expected) === JSON.stringify(results.other) ? null : `la aceptación no da lo mismo: ${JSON.stringify({ ...results, skipped: skipped.length })}`;
}

const option = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const flag = (name) => process.argv.includes(`--${name}`);
const apps = (option('app') ?? 'store').split(',');
const source = option('workspace');
const shards = Number(option('shards') ?? 4);
const reportFile = option('report') ? path.resolve(option('report')) : null;
const outRoot = path.resolve(option('out') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'feel-parity-')));

const WIDTHS = [1280, 768, 390];
// Umbrales, fijados con lo medido en store y las tres sondas. Las dos apps las pinta el mismo navegador con las mismas clases:
// lo que se tolera es el redondeo, no un parecido.
const MAX_PIXELS = 0.002; // parte de la pantalla que puede cambiar
const MAX_BOX = 2; // px que puede moverse o crecer una sección
const CHANNEL = 24; // diferencia de un canal (0–255) a partir de la cual un píxel cambia

const run = (command, args, cwd, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell: process.platform === 'win32', env: { ...process.env, NO_COLOR: '1', ...env } });
    let out = '';
    child.stdout.on('data', (data) => (out += data));
    child.stderr.on('data', (data) => (out += data));
    child.on('close', (status) => (status === 0 ? resolve(out) : reject(new Error(`${command} ${args.join(' ')} falló en ${cwd}\n${out.slice(-4000)}`))));
  });

const REACT = {
  generate: (ws, app) => feelReact(ws, 'build', app, '--defaults', '--ui', 'vendor'),
  project: (ws, app) => path.join(ws, 'apps', `${app}-react`),
  build: (dir) => run('npx', ['vite', 'build', '--outDir', 'dist-accept', '--emptyOutDir'], dir, { VITE_API_BASE_URL: 'http://localhost:4318', VITE_API_MOCKS: 'false' }),
  dist: 'dist-accept'
};

/** Las capturas de la revisión de diseño ya saben llegar a cada pantalla con sus datos y su sesión: aquí miden en vez de solo mirar. */
function measuring(dir, out) {
  const file = path.join(dir, 'accept', 'design-screens.gen.ts');
  const source = fs.readFileSync(file, 'utf8');
  const text = source
    .replace(/^const width = .*$/m, `const measure = async (page: import('@playwright/test').Page, id: string, width: number) => {
  await page.evaluate(async () => { (document.activeElement as HTMLElement | null)?.blur(); await document.fonts.ready;
    // Un panel que entra deslizándose se mide quieto; lo que gira sin fin (loading) o está en pausa no se espera.
    const moving = () => document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
    for (const end = performance.now() + 2000; moving() && performance.now() < end; ) await new Promise((resolve) => requestAnimationFrame(resolve)); });
  await page.mouse.move(0, 0);
  const boxes = await page.evaluate(() => {
    const boxOf = (element: Element): DOMRect[] => (getComputedStyle(element).display === 'contents' ? [...element.children].flatMap(boxOf) : [element.getBoundingClientRect()].filter((r) => r.width && r.height));
    return Object.fromEntries([...document.querySelectorAll('[data-feel-region], [data-feel-section]')].map((element) => {
      const rects = boxOf(element);
      const x = Math.min(...rects.map((r) => r.left)), y = Math.min(...rects.map((r) => r.top)) + scrollY;
      const id = element.getAttribute('data-feel-region') ? 'region ' + element.getAttribute('data-feel-region') : 'section ' + element.getAttribute('data-feel-section');
      return [id, rects.length ? [x, y, Math.max(...rects.map((r) => r.right)) - x, Math.max(...rects.map((r) => r.bottom)) + scrollY - y].map(Math.round) : null];
    }));
  });
  const base = ${JSON.stringify(out.split(path.sep).join('/'))} + '/' + id.replaceAll('/', '--') + '@' + width;
  await page.screenshot({ path: base + '.png', fullPage: true, animations: 'disabled' });
  writeFileSync(base + '.json', JSON.stringify({ boxes, aria: await page.locator('body').ariaSnapshot() }));
};`)
    .replace(/^test\.describe\('design-screens', /m, `for (const width of ${JSON.stringify(WIDTHS)}) test.describe('a ' + width, `)
    .replace(/await page\.screenshot\(\{ path: "accept\/design-screens\/([^"]+)\.png"[^;]*;/g, 'await measure(page, "$1", width);')
    .replace(/^import /m, "import { writeFileSync } from 'node:fs';\nimport ");
  if (!text.includes('await measure(')) throw new Error('design-screens.gen.ts ha cambiado de forma: parity-check no sabe medirlo');
  fs.writeFileSync(file, text);
}

/** Parte de la pantalla que cambia, y una imagen con los píxeles distintos en rojo sobre la de React. */
function pixelDiff(PNG, a, b, file) {
  const [width, height] = [Math.max(a.width, b.width), Math.max(a.height, b.height)];
  const diff = new PNG({ width, height });
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [i, j, k] = [(y * a.width + x) * 4, (y * b.width + x) * 4, (y * width + x) * 4];
      const inside = x < a.width && y < a.height && x < b.width && y < b.height;
      const different = !inside || [0, 1, 2].some((c) => Math.abs(a.data[i + c] - b.data[j + c]) > CHANNEL);
      if (different) changed++;
      for (let c = 0; c < 3; c++) diff.data[k + c] = different ? (c === 0 ? 230 : 0) : 255 - (255 - a.data[i + c]) / 4;
      diff.data[k + 3] = 255;
    }
  }
  if (changed) fs.writeFileSync(file, PNG.sync.write(diff));
  return changed / (width * height);
}

/** Lo que dice el árbol de accesibilidad de una y no el de la otra. Las direcciones no cuentan: cada router escribe la suya. Tampoco si
 * la opción vacía de un select sin valor en la lista sale marcada: depende de cuándo llegan las opciones, y se ve igual. Ni
 * en qué punto del documento está un diálogo abierto: se pinta encima de todo, y en Astro va con la isla que lo abre. */
export function ariaDiff(a, b, label) {
  const lines = (text) => text.split('\n').filter((line) => !/^\s*- \/url:/.test(line)).map((line) => line.replace(/^(\s*- option) \[selected\]$/, '$1'));
  const dialogsLast = (all) => {
    const rest = [];
    const dialogs = [];
    let depth = -1;
    for (const line of all) {
      const indent = line.search(/\S/);
      if (depth >= 0 && indent <= depth) depth = -1;
      if (depth < 0 && /^\s*- dialog\b/.test(line)) depth = indent;
      (depth < 0 ? rest : dialogs).push(line);
    }
    return [...rest, ...dialogs];
  };
  const [la, lb] = [dialogsLast(lines(a)), dialogsLast(lines(b))];
  if (la.join('\n') === lb.join('\n')) return [];
  const only = (from, other) => {
    const left = [...other];
    return from.filter((line) => {
      const at = left.indexOf(line);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
  };
  const found = [...only(la, lb).map((l) => `solo en React: ${l.trim()}`), ...only(lb, la).map((l) => `solo en ${label}: ${l.trim()}`)];
  return found.length ? found : ['los mismos elementos, en otro orden'];
}

function compare(app, out, { id: otherId, label }) {
  const { PNG } = createRequire(path.join(app.projects[otherId], 'package.json'))('pngjs');
  const measured = (framework) => fs.readdirSync(path.join(out, framework)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  const ids = measured('react');
  const problems = [];
  if (JSON.stringify(ids) !== JSON.stringify(measured(otherId))) problems.push('las dos apps no tienen las mismas pantallas');
  if (!ids.length) problems.push('ninguna pantalla medida');
  fs.mkdirSync(path.join(out, 'diff'), { recursive: true });
  const screens = {};
  for (const id of ids.filter((x) => measured(otherId).includes(x))) {
    const read = (framework) => ({
      ...JSON.parse(fs.readFileSync(path.join(out, framework, `${id}.json`), 'utf8')),
      png: PNG.sync.read(fs.readFileSync(path.join(out, framework, `${id}.png`)))
    });
    const [react, other] = [read('react'), read(otherId)];
    const pixels = pixelDiff(PNG, react.png, other.png, path.join(out, 'diff', `${id}.png`));
    const boxes = [...new Set([...Object.keys(react.boxes), ...Object.keys(other.boxes)])].flatMap((key) => {
      const [a, b] = [react.boxes[key], other.boxes[key]];
      if (!a && !b) return [];
      if (!a || !b) return [`${key}: solo se ve en ${a ? 'React' : label}`];
      return a.some((v, i) => Math.abs(v - b[i]) > MAX_BOX) ? [`${key}: ${a.join(',')} en React y ${b.join(',')} en ${label}`] : [];
    });
    const aria = ariaDiff(react.aria, other.aria, label);
    screens[id] = { pixels: Number(pixels.toFixed(5)), boxes, aria };
    if (pixels > MAX_PIXELS) problems.push(`${id}: cambia el ${(pixels * 100).toFixed(2)} % de la pantalla`);
    problems.push(...boxes.map((x) => `${id}: ${x}`), ...aria.map((x) => `${id}: ${x}`));
  }
  return { screens, problems };
}

/** Una variante cambiada a mano en la otra app: lo que la red existe para ver. */
function sabotage(project) {
  const file = path.join(project, 'src/common/components/button/button.variants.ts');
  const text = fs.readFileSync(file, 'utf8');
  const changed = text.replace("'btn-primary'", "'btn-secondary'");
  if (changed === text) throw new Error('el sabotaje no cambia nada');
  fs.writeFileSync(file, changed);
}

/**
 * Compara React con `other`: `{ id, label, generate(ws, app), project(ws, app), build(dir, run), dist }` y, si no es una SPA,
 * `serve(dir, ports)` (shards.js). Deja el código de salida del proceso.
 */
export async function parityCheck(other) {
  const FRAMEWORKS = { react: REACT, [other.id]: other };
  // @feel-system/ui aún no está publicada: --ui vendor la empaqueta compilada, y un clon recién hecho no la trae.
  const uiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'feel-ui');
  if (!fs.existsSync(path.join(uiDir, 'theme', 'object.js'))) await run('npm', ['run', 'build'], uiDir);

  const report = { startedAt: new Date().toISOString(), ok: true, apps: {} };
  const ws = fs.realpathSync.native(fixtureWorkspace(source ? { source: path.resolve(source), app: apps[0] } : { app: apps[0] }));
  const links = [];
  try {
    for (const name of apps) {
      const started = Date.now();
      const app = { projects: {} };
      const out = path.join(outRoot, name);
      // Se espera a las dos aunque una falle: la limpieza no puede borrar bajo los pies de la otra.
      const prepared = await Promise.allSettled(Object.entries(FRAMEWORKS).map(async ([framework, f]) => {
        const built = f.generate(ws, name);
        if (built.status !== 0) throw new Error(`feel-${framework} build ${name} falló:\n${built.out}`);
        const project = (app.projects[framework] = f.project(ws, name));
        if (framework === other.id && flag('sabotage')) sabotage(project);
        const installed = option(`${framework}-modules`);
        const modules = path.join(project, 'node_modules');
        if (installed) {
          fs.symlinkSync(path.resolve(installed), modules, 'junction');
          links.push(modules);
        } else await run('npm', ['install', '--no-audit', '--no-fund'], project);
        await f.build(project, run);
        fs.rmSync(path.join(out, framework), { recursive: true, force: true });
        fs.mkdirSync(path.join(out, framework), { recursive: true });
      }));
      const broken = prepared.filter((r) => r.status === 'rejected');
      if (broken.length) throw new Error(broken.map((r) => r.reason.message).join('\n'));
      await run('npx', ['playwright', 'install', 'chromium'], app.projects[other.id]);
      const problems = [];
      const acceptance = {};
      const dist = (framework) => path.join(app.projects[framework], FRAMEWORKS[framework].dist);
      // De una en una: a la vez, dos juegos de navegadores compiten por la CPU y los tiempos de espera dejan de ser fiables.
      for (const framework of Object.keys(FRAMEWORKS)) {
        const project = app.projects[framework];
        if (!flag('screens-only')) {
          const { passed, failed } = await runShards(project, { dist: dist(framework), count: shards, serve: FRAMEWORKS[framework].serve });
          acceptance[framework] = { passed, failed: failed.sort() };
        }
        const { failed, out: log } = await runShards(project, { dist: dist(framework), count: shards, serve: FRAMEWORKS[framework].serve, project: 'design-screens', prepare: (dir) => measuring(dir, path.join(out, framework)) });
        if (failed.length) problems.push(`${framework}: pantallas a las que no se llega: ${failed.join(' · ')}\n${log.slice(log.search(/^\s+1\) /m)).slice(0, 2500)}`);
      }
      if (!flag('screens-only')) {
        const gap = acceptanceGap({
          cases: { react: casesIn(app.projects.react), other: casesIn(app.projects[other.id]) },
          results: { react: acceptance.react, other: acceptance[other.id] },
          served: other.served
        });
        if (gap) problems.push(gap);
      }
      const result = compare(app, out, other);
      problems.push(...result.problems);
      report.apps[name] = { acceptance, screens: result.screens, problems };
      const worst = Object.entries(result.screens).sort(([, a], [, b]) => b.pixels - a.pixels)[0];
      const seconds = Math.round((Date.now() - started) / 1000);
      const count = Object.keys(result.screens).length;
      const passed = flag('screens-only') ? 'aceptación sin medir' : `${acceptance[other.id].passed} casos de aceptación`;
      if (problems.length) {
        report.ok = false;
        console.log(`✖ ${name}: ${problems.length} diferencias en ${count} pantallas (${seconds}s)\n${problems.map((p) => `    ${p}`).join('\n')}`);
      } else console.log(`✔ ${name}: ${passed} y ${count} pantallas iguales en React y ${other.label}; la peor, ${worst[0]} (${(worst[1].pixels * 100).toFixed(3)} %) (${seconds}s)`);
    }
  } catch (error) {
    report.ok = false;
    report.error = error.message.slice(0, 4000);
    console.error(`✖ ${error.message}`);
  } finally {
    if (reportFile) fs.writeFileSync(reportFile, `${JSON.stringify({ ...report, finishedAt: new Date().toISOString() }, null, 2)}\n`);
    console.log(`  capturas y diferencias: ${outRoot}`);
    // Los enlaces a otras instalaciones se quitan antes: borrar la carpeta no debe seguirlos.
    for (const link of links) fs.rmSync(link, { force: true });
    fs.rmSync(ws, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  process.exitCode = report.ok ? 0 : 1;
}
