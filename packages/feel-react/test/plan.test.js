// El visor como plano: lo que enseña `feel-react plan` es lo que escribe `feel-react build`, y no calla nada del spec.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadApp } from '@feel-system/feel-core';
import { CLI, appDir, feel, fixtureWorkspace } from './helpers.js';

const APPS = ['store', 'forms-edge', 'contract-edge', 'shell-edge', 'live-edge'];
let ws;
const plans = {};
const views = {};

// Cada app es independiente: se lanzan a la vez.
const run = (...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd: ws, env: { ...process.env, NO_COLOR: '1' } }, (error, stdout, stderr) => resolve({ status: error ? 1 : 0, out: `${stdout}${stderr}` }));
  });
const specDir = (app) => path.join(ws, 'specs', app);
const readPlan = (app) => JSON.parse(fs.readFileSync(path.join(specDir(app), '.preview', 'plan', 'feel-react.json'), 'utf8'));
const readHtml = (app) => fs.readFileSync(path.join(specDir(app), '.preview', 'index.html'), 'utf8');

before(async () => {
  ws = fixtureWorkspace();
  const results = await Promise.all(APPS.map((app) => run('plan', app)));
  results.forEach(({ status, out }, i) => assert.equal(status, 0, `${APPS[i]}: ${out}`));
  for (const app of APPS) {
    plans[app] = readPlan(app);
    views[app] = readHtml(app);
  }
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const view = (html, hash) => {
  const start = html.indexOf(`data-route="${hash}"`);
  assert.ok(start > 0, `no hay vista ${hash}`);
  return html.slice(start, html.indexOf('</article>', start));
};

/** Los valores (textos y números) de una pieza del spec, con su camino. */
function* leaves(node, at) {
  if (Array.isArray(node)) for (const [i, v] of node.entries()) yield* leaves(v, `${at}[${i}]`);
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) yield* leaves(v, `${at}.${k}`);
  else if (typeof node === 'string' || typeof node === 'number') yield [at, node];
}
/** Valores del spec que la vista no enseña. Los enlaces a Figma se abren desde el lienzo; no son una decisión. */
const missing = (node, html, skip = /\.figma$/) => [...leaves(node, '')].filter(([at, v]) => !skip.test(at) && !html.includes(esc(v))).map(([at, v]) => `${at} = ${v}`);

test('plan no escribe en apps/', () => {
  for (const app of APPS) assert.equal(fs.existsSync(appDir(ws, app)), false, app);
});

test('el visor enseña cada valor del spec: páginas, layouts, módulos y app', () => {
  for (const app of APPS) {
    const model = loadApp(specDir(app));
    const project = view(views[app], '#/proyecto');
    for (const module of model.modules) {
      for (const page of module.pages) {
        const html = view(views[app], `#/${module.name}/${page.name}`);
        const { status, ...spec } = page.data; // el estado va en la cabecera de la página
        assert.deepEqual(missing(spec, html.slice(html.indexOf('class="fp-build"'))), [], `${app}: ${module.name}/${page.name}`);
      }
      assert.deepEqual(missing(module.data, project), [], `${app}: módulo ${module.name}`);
    }
    for (const layout of [...model.layouts, ...model.modules.flatMap((m) => m.layouts)]) {
      assert.deepEqual(missing(layout.data.regions, project), [], `${app}: layout ${layout.name}`);
    }
    const { feel: dsl, app: identity, ...decisions } = model.manifest.data; // versión y nombre: en el mapa
    assert.deepEqual(missing(decisions, project), [], `${app}: app.feel.yaml`);
  }
});

test('lo previsto es lo generado: los mismos archivos, con el mismo dueño, y ninguna página sin sitio', async () => {
  const builds = await Promise.all(APPS.map((app) => run('build', app, '--defaults')));
  builds.forEach(({ status, out }, i) => assert.equal(status, 0, `${APPS[i]}: ${out}`));
  for (const app of APPS) {
    const plan = plans[app];
    const { files } = JSON.parse(fs.readFileSync(path.join(appDir(ws, app), 'feel-generated.json'), 'utf8'));
    const owners = (entries) => Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)));
    assert.deepEqual(owners(plan.files.map((f) => [f.path, f.owner])), owners(Object.entries(files).map(([file, e]) => [file, e.owner])), app);
    const cited = [
      ...Object.values(plan.pages).flatMap((p) => [p.view, p.logic, ...Object.values(p.sections).map((s) => s.file)]),
      ...Object.values(plan.layouts),
      ...Object.values(plan.state),
      ...plan.todos.map((t) => t.file)
    ].filter(Boolean);
    for (const file of cited) assert.ok(files[file], `${app}: el plan cita ${file} y no se genera`);
    // El árbol del visor los lista todos.
    const project = view(views[app], '#/proyecto');
    for (const file of Object.keys(files)) assert.ok(project.includes(`data-file="${esc(file)}"`), `${app}: ${file} no sale en el visor`);
    // build deja el mismo plan que plan.
    assert.deepEqual(readPlan(app), plan, app);
  }
});

test('el visor nombra cada pieza como el proyecto generado, no por su título', () => {
  for (const app of APPS) {
    const model = loadApp(specDir(app));
    const plan = plans[app];
    const map = view(views[app], '#/');
    const project = view(views[app], '#/proyecto');
    for (const module of model.modules) {
      const folder = plan.modules[module.name];
      assert.equal(folder, `src/modules/${module.name}`, `${app}: ${module.name}`);
      assert.ok(plan.files.some((f) => f.path.startsWith(`${folder}/`)), `${app}: ${folder} no se genera`);
      assert.ok(map.includes(`MÓDULO</em> <b class="fp-name">${module.name}</b>`), `${app}: el mapa no nombra ${module.name}`);
      for (const html of [map, project]) assert.ok(html.includes(`<code>${folder}/</code>`), `${app}: falta la carpeta ${folder}`);
      for (const page of module.pages) {
        const html = view(views[app], `#/${module.name}/${page.name}`);
        assert.ok(map.includes(`<b class="fp-name">${page.name}</b>`), `${app}: el mapa no nombra ${page.name}`);
        for (const [kind, name] of [['MÓDULO', module.name], ['PÁGINA', page.name]]) {
          // En las migas y en la jerarquía.
          assert.ok(html.split(`<em>${kind}</em> <b class="fp-name">${name}</b>`).length >= 3, `${app} ${module.name}/${page.name}: ${kind} ${name}`);
        }
        assert.ok(html.includes(`${plan.project}/${plan.pages[`${module.name}/${page.name}`].view}`), `${app} ${page.name}: no dice su archivo`);
        // Toda pieza rotulada con su tipo lleva su nombre del código delante del título.
        assert.doesNotMatch(html, /<em>(MÓDULO|PÁGINA|APP|MODAL)<\/em> (?!<b)/, `${app} ${page.name}`);
      }
    }
  }
});

test('un plan de antes de cambiar el diseño se marca como viejo', () => {
  const fresh = feel(ws, 'preview', 'store');
  assert.equal(fresh.status, 0, fresh.out);
  assert.doesNotMatch(fresh.out, /antes de los últimos cambios/);
  fs.appendFileSync(path.join(specDir('store'), 'modules', 'auth', 'module.feel.yaml'), 'description: Cambia el diseño\n');
  const { status, out } = feel(ws, 'preview', 'store');
  assert.equal(status, 0, out);
  assert.match(out, /El plan de feel-react es de antes de los últimos cambios del diseño: repítelo con feel-react plan store/);
  assert.match(view(readHtml('store'), '#/proyecto'), /El diseño ha cambiado desde este plan/);
});

test('el plan dice qué se comprobará y el visor lo enseña: cobertura de la puerta, casos de aceptación y trabajo del agente', () => {
  for (const app of APPS) {
    const { checks } = plans[app];
    const model = loadApp(specDir(app));
    for (const module of model.modules) {
      for (const page of module.pages) {
        const id = `${module.name}/${page.name}`;
        assert.ok(checks.fidelity[id], `${app} ${id}: sin cobertura de fidelidad`);
        const cases = checks.acceptance[id] ?? [];
        const html = view(views[app], `#/${id}`);
        assert.ok(html.includes('Qué se comprobará'), `${app} ${id}`);
        // Sin frames descargados (este plan no lleva --figma), la puerta no medirá: el visor lo dice con su motivo.
        if (!checks.fidelity[id].frame) assert.ok(html.includes('La puerta de fidelidad no medirá esta página'), `${app} ${id}`);
        if (cases.length) assert.ok(html.includes(`${cases.length} caso(s) de aceptación`), `${app} ${id}`);
        for (const { title } of cases.slice(0, 3)) assert.ok(html.includes(esc(title)), `${app} ${id}: falta el caso «${title}»`);
      }
    }
    assert.ok(view(views[app], '#/proyecto').includes('Trabajo del agente'), app);
  }
});
