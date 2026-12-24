// La aprobación del plano (`feel approve`): lo aprobado es lo que se genera, y un cambio posterior no pasa sin verse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gateDesign } from '../src/gen/index.js';
import { diffDecisions } from '../src/gen/approval.js';
import { appDir, editYaml, feel, pageFile, workspace } from './helpers.js';

const page = (ws) => pageFile(ws, 'catalog', 'product-list');
const gate = (ws, options = {}) => gateDesign({ inputPath: 'shop', workspace: ws, generator: { name: 'gen', supportedDsl: ['0.1', '0.2'] }, ...options });

function ready() {
  const ws = workspace();
  editYaml(path.join(appDir(ws), 'app.feel.yaml'), (app) => {
    app.feel = '0.1';
    app.routing = { layout: 'main', home: 'catalog/product-list', login: 'catalog/product-list' };
  });
  editYaml(path.join(appDir(ws), 'layouts', 'main.layout.feel.yaml'), (l) => (l.status = 'ready'));
  editYaml(page(ws), (p) => {
    p.status = 'ready';
    p.title = 'Productos';
    p.sections = [
      { id: 'products', type: 'table', operation: 'catalog.listProducts', empty: 'Nada', columns: [{ field: 'name', label: 'Nombre' }] },
      { id: 'about', type: 'content', content: 'Texto' }
    ];
  });
  const check = feel(ws, 'validate', 'shop', '--ready');
  assert.equal(check.status, 0, check.out);
  return ws;
}

test('sin aprobar se avisa y se genera; aprobado, sin avisos; cambiado, se detiene y dice qué cambió', () => {
  const ws = ready();
  assert.equal(gate(ws).ok, true);
  assert.match(gate(ws).notices[0], /no está aprobado/);
  assert.equal(feel(ws, 'approve', 'shop', '--check').status, 1);

  const approved = feel(ws, 'approve');
  assert.equal(approved.status, 0, approved.out);
  assert.deepEqual([gate(ws).approval.state, gate(ws).notices], ['current', []]);
  assert.equal(feel(ws, 'approve', '--check').status, 0);

  editYaml(page(ws), (p) => {
    p.sections[0].columns[0].label = 'Producto';
    p.access = 'public';
  });
  const stopped = gate(ws);
  assert.equal(stopped.ok, false);
  const text = stopped.problems.join('\n');
  assert.match(text, /~ pages › catalog\/product-list › sections › sections\.products › columns › name › label: Nombre → Producto/);
  assert.match(text, /pages › catalog\/product-list › access › level: authenticated → public/);
  // A sabiendas, sí, y lo dice.
  const accepted = gate(ws, { acceptUnapproved: true });
  assert.deepEqual([accepted.ok, accepted.approval.state], [true, 'changed']);
  assert.match(accepted.notices[0], /sin aprobar/);
  // El visor lo enseña en el proyecto y en su página.
  assert.equal(feel(ws, 'preview', 'shop').status, 0);
  const html = fs.readFileSync(path.join(appDir(ws), '.preview', 'index.html'), 'utf8');
  assert.match(html, /cambió después de aprobarse/);
  assert.match(html, /Cambió después de aprobarse:/);
  // Y aprobarlo de nuevo enseña el cambio y lo cierra.
  assert.match(feel(ws, 'approve').out, /Nombre → Producto/);
  assert.equal(gate(ws).approval.state, 'current');
});

test('un comentario, el orden de las claves o el estado no cambian lo aprobado; el orden de las secciones, sí', () => {
  const ws = ready();
  assert.equal(feel(ws, 'approve').status, 0);
  editYaml(page(ws), (p) => {
    const entries = Object.entries(p).reverse();
    for (const [k] of entries) delete p[k];
    Object.assign(p, Object.fromEntries(entries));
  });
  fs.appendFileSync(page(ws), '\n# un comentario\n');
  assert.equal(gate(ws).approval.state, 'current');
  editYaml(page(ws), (p) => (p.status = 'review'));
  assert.equal(gate(ws, { acceptUnready: true }).approval.state, 'current');
  editYaml(page(ws), (p) => {
    p.status = 'ready';
    p.sections.reverse();
  });
  assert.deepEqual(gate(ws).approval.changes.map((c) => [c.path.at(-1), c.from, c.to]), [['orden', ['sections.products', 'sections.about'], ['sections.about', 'sections.products']]]);
});

test('no se aprueba un diseño sin cerrar, y una aprobación ilegible no bloquea pero no cuenta', () => {
  const ws = ready();
  editYaml(page(ws), (p) => (p.status = 'draft'));
  const refused = feel(ws, 'approve');
  assert.equal(refused.status, 1);
  assert.match(refused.out, /no está listo/);
  editYaml(page(ws), (p) => (p.status = 'ready'));
  fs.writeFileSync(path.join(appDir(ws), 'approval.json'), '<<<<<<< HEAD');
  assert.deepEqual([gate(ws).ok, gate(ws).approval.state], [true, 'outdated']);
});

test('un elemento nuevo o quitado es un solo cambio', () => {
  const list = (...ids) => ({ pages: ids.map((id) => ({ id, path: `/${id}`, title: id })) });
  assert.deepEqual(diffDecisions(list('a', 'b'), list('b', 'c')).map((c) => [c.page, c.from?.id, c.to?.id]), [['a', 'a', undefined], ['c', undefined, 'c']]);
});
