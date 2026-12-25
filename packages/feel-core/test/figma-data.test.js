import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figmaDataIssues } from '../src/lib/figma-data.js';

// Segunda corrida de offering: el frame dibujaba 7 grupos de asistencias y el ejemplo del contrato traía 3. La puerta
// falló en la altura y hubo que excusarla; el visor lo dice antes de generar.
const url = (id) => `https://www.figma.com/design/AbC/T?node-id=${id}`;
const op = (body, variants = []) => ({ kind: 'query', success: { body, variants } });
const model = (sections, modals, operations) => ({ pages: [{ file: 'p.yaml', spec: { sections, modals } }], operations: new Map(Object.entries(operations)) });
const textsIn = (byNode) => (fileKey, nodeId) => byNode[nodeId] ?? null;

test('CHK-FIGMA-DATA: el frame dibuja más datos de los que trae el ejemplo', () => {
  const groups = { groups: [{ name: 'Servicios médicos', items: [{ name: 'Gastos médicos', limit: 'USD 10.000' }] }] };
  const app = model([], [{ id: 'travel', title: 'Asistencias en viaje', reference: { figma: url('5-1') }, sections: [{ id: 'groups', type: 'custom', operation: 'o.getGroups' }] }], { 'o.getGroups': op(groups) });
  const frame = ['Asistencias en viaje', 'Servicios médicos', 'Gastos médicos', 'USD 10.000', 'Traslados', 'Repatriación sanitaria', 'Hospedaje', 'Gastos de hotel'];
  const issues = figmaDataIssues(app, textsIn({ '5-1': frame }));
  assert.equal(issues.length, 1);
  assert.equal(issues[0].id, 'CHK-FIGMA-DATA');
  assert.match(issues[0].message, /^modals\.travel: su nodo de Figma dibuja 4 textos que no vienen ni del spec ni del ejemplo de o\.getGroups \(«traslados»/);
  // Con el ejemplo completo, nada que decir.
  const full = { groups: [...groups.groups, { name: 'Traslados', items: [{ name: 'Repatriación sanitaria' }] }, { name: 'Hospedaje', items: [{ name: 'Gastos de hotel' }] }] };
  assert.deepEqual(figmaDataIssues(model([], app.pages[0].spec.modals, { 'o.getGroups': op(full) }), textsIn({ '5-1': frame })), []);
});

test('CHK-FIGMA-DATA: los ejemplos son de otra cosa, los importes casan por sus cifras, y sin nodo o sin ejemplo no se opina', () => {
  const table = { id: 'products', type: 'table', title: 'Productos', reference: { figma: url('1-2') }, operation: 'c.list', columns: [{ field: 'name', label: 'Nombre' }, { field: 'price', label: 'Precio' }] };
  const frame = ['Productos', 'Nombre', 'Precio', 'Lámpara de mesa', '$35.400', 'Cuaderno', '$4.200'];
  const other = figmaDataIssues(model([table], [], { 'c.list': op({ items: [{ name: 'Widget', price: 10 }] }) }), textsIn({ '1-2': frame }));
  assert.match(other[0].message, /^sections\.products: ningún dato del ejemplo de c\.list está en su nodo de Figma/);
  const same = { items: [{ name: 'Lámpara de mesa', price: 35400 }, { name: 'Cuaderno', price: 4200 }] };
  assert.deepEqual(figmaDataIssues(model([table], [], { 'c.list': op(same) }), textsIn({ '1-2': frame })), []);
  // Lo que da un ejemplo por parámetros también cuenta.
  assert.deepEqual(figmaDataIssues(model([table], [], { 'c.list': op({ items: [{ name: 'Lámpara de mesa', price: 35400 }] }, [{ params: { q: 'x' }, body: { items: [{ name: 'Cuaderno', price: 4200 }] } }]) }), textsIn({ '1-2': frame })), []);
  assert.deepEqual(figmaDataIssues(model([table], [], { 'c.list': op(same) }), textsIn({})), [], 'sin los textos del nodo no se opina');
  assert.deepEqual(figmaDataIssues(model([{ ...table, operation: undefined }], [], {}), textsIn({ '1-2': frame })), []);
  assert.deepEqual(figmaDataIssues(model([table], [], { 'c.list': { kind: 'query', success: { body: null } } }), textsIn({ '1-2': frame })), []);
});
