// DSL 0.2, comportamiento condicional (D2): condiciones, opciones que dependen del formulario y reset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../src/lib/app.js';
import { validateApp } from '../src/lib/validate-app.js';
import { acceptancePlan, buildAppModel, evaluateCondition, fieldRules, parseCondition } from '../src/gen/index.js';
import { appDir, pageFile, workspace, writeYamlFile } from './helpers.js';

const run = (ws) => validateApp(loadApp(appDir(ws)), { root: ws });
const messages = (items, id) => items.filter((i) => i.id === id).map((i) => i.message);

const SIGNUP = {
  page: 'product-new',
  title: 'Nuevo producto',
  status: 'ready',
  route: '/new',
  sections: [
    {
      id: 'product-form',
      type: 'form',
      operation: 'catalog.createProduct',
      fields: [
        { name: 'name', label: 'Nombre', widget: 'input', required: true },
        { name: 'kind', label: 'Tipo', widget: 'select', options: [{ value: 'simple', label: 'Simple' }, { value: 'pack', label: 'Pack' }], reset: ['size'] },
        { name: 'size', label: 'Tamaño', widget: 'input' },
        { name: 'units', label: 'Unidades', widget: 'input', type: 'number', required: true, visible: { when: 'form.kind', eq: 'pack' } },
        { name: 'gift', label: 'Regalo', widget: 'checkbox' },
        { name: 'note', label: 'Nota', widget: 'textarea', required: { when: 'form.gift', eq: true } },
        { name: 'shelf', label: 'Estante', widget: 'select', options: { operation: 'catalog.listProducts', params: { q: 'form.kind' }, value: 'id', label: 'name' } }
      ],
      actions: [
        { label: 'Guardar', kind: 'submit', disabled: { when: 'form.name', empty: true } },
        { label: 'Ayuda', kind: 'navigate', to: 'catalog/product-list', visible: { not: { when: 'form.gift', eq: true } } }
      ],
      on: { success: { toast: 'Guardado' }, error: { alert: 'No se pudo guardar' } }
    }
  ]
};

test('el evaluador: operadores, combinaciones y datos que faltan', () => {
  const read = (values) => (expr) => (expr.name in values ? { known: true, value: values[expr.name] } : { known: false });
  const is = (raw, values) => evaluateCondition(parseCondition(raw), read(values));
  assert.equal(is({ when: 'form.kind', eq: 'pack' }, { kind: 'pack' }), true);
  assert.equal(is({ when: 'form.kind', eq: 'pack' }, { kind: '' }), false);
  assert.equal(is({ when: 'form.kind', ne: 'pack' }, { kind: '' }), true);
  assert.equal(is({ when: 'form.n', eq: 3 }, { n: '3' }), true, 'los valores del formulario se comparan como texto');
  assert.equal(is({ when: 'form.kind', in: ['a', 'pack'] }, { kind: 'pack' }), true);
  assert.equal(is({ when: 'session.roles', has: 'admin' }, { roles: ['editor'] }), false);
  assert.equal(is({ when: 'form.note', empty: true }, { note: '' }), true);
  assert.equal(is({ when: 'form.kind', eq: 'pack' }, {}), null, 'sin el dato no se sabe');
  assert.equal(is({ all: [{ when: 'form.a', eq: 1 }, { when: 'form.b', eq: 1 }] }, { a: '2' }), false, 'all decide con un false aunque falte otro');
  assert.equal(is({ any: [{ when: 'form.a', eq: 1 }, { when: 'form.b', eq: 1 }] }, { a: '1' }), true);
  assert.equal(is({ not: { when: 'form.a', eq: 1 } }, { a: '1' }), false);
  assert.equal(is(false, {}), false);
});

test('fieldRules: un required condicional no es required y manda sobre el contrato', () => {
  const body = { required: ['note'] };
  assert.deepEqual([fieldRules({ name: 'note', required: { when: 'form.gift', eq: true } }, body).required, fieldRules({ name: 'note' }, body).required], [false, true]);
  assert.deepEqual(fieldRules({ name: 'note', required: { when: 'form.gift', eq: true } }).requiredWhen, { when: 'form.gift', eq: true });
});

test('un formulario con condiciones, opciones dependientes y reset valida', () => {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), SIGNUP);
  const report = run(ws);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(messages(report.warnings, 'CHK-CONDITION'), []);
});

test('REF-EXPR en condiciones por sitio; reset a otro campo; CHK-CONDITION', () => {
  const ws = workspace();
  const page = structuredClone(SIGNUP);
  const [form] = page.sections;
  form.fields[3].visible = { when: 'form.kind', eq: 'box' };
  form.fields[5].required = { when: 'route.id', eq: '1' };
  form.fields[2].visible = { when: 'item.size', empty: false };
  form.fields[1].reset = ['size', 'missing'];
  form.fields[6].options.params = { q: 'form.shelf' };
  form.visible = { when: 'form.name', empty: false };
  page.sections.push({
    id: 'products',
    type: 'detail',
    operation: 'catalog.listProducts',
    fields: [{ name: 'name', disabled: { when: 'query.q', empty: true } }],
    columns: [{ field: 'name', visible: { when: 'item.name', empty: false } }]
  });
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), page);
  const report = run(ws);
  const refs = messages(report.errors, 'REF-EXPR');
  const expect = [
    /fields\.size\.visible: «item\.size» solo vale en rowActions/,
    /fields\.note\.required: «route\.id» aquí solo valen form\.\* y session\.\*/,
    /fields\.kind\.reset: «missing» no es otro campo del formulario/,
    /fields\.shelf\.options\.params\.q: «form\.shelf» es el propio campo/,
    /sections\.product-form\.visible: «form\.name» aquí solo valen session\.\*, route\.\*, query\.\* y state\.\*/,
    /columns\.name\.visible: «item\.name» aquí solo valen/
  ];
  assert.equal(refs.length, expect.length, refs.join('\n'));
  for (const pattern of expect) assert.ok(refs.some((m) => pattern.test(m)), `falta ${pattern}\n${refs.join('\n')}`);
  const checks = messages(report.warnings, 'CHK-CONDITION');
  assert.ok(checks.some((m) => /fields\.units\.visible: «box» no es un valor de kind \(simple, pack\)/.test(m)), checks.join('\n'));
  assert.ok(checks.some((m) => /products\.fields\.name\.disabled: una condición solo vale en un formulario/.test(m)));
});

test('aceptación: aparece, espera y se vacía; el envío sigue las condiciones', () => {
  const ws = workspace();
  writeYamlFile(pageFile(ws, 'catalog', 'product-new'), SIGNUP);
  const plan = acceptancePlan(buildAppModel({ root: ws, appDir: appDir(ws) })).find((p) => p.page === 'catalog/product-new');
  const find = (title) => plan.cases.find((c) => c.title === title);

  const load = find('muestra sus secciones con los datos').steps.filter((s) => s.field).map((s) => s.field);
  assert.deepEqual(load, ['Nombre', 'Tipo', 'Tamaño', 'Regalo', 'Nota', 'Estante'], 'Unidades no se ve hasta elegir pack');
  assert.ok(find('muestra sus secciones con los datos').steps.some((s) => s.action === 'Ayuda'), 'Ayuda se ve: el regalo empieza sin marcar');

  assert.deepEqual(find('al elegir «Tipo» aparece «Unidades»').steps.slice(1), [
    { hiddenField: 'Unidades', scope: 'page' },
    { fill: 'Tipo', scope: 'page', kind: 'option', value: 'pack', option: 'Pack' },
    { field: 'Unidades', scope: 'page' }
  ]);
  assert.deepEqual(find('«Estante» espera a «Tipo»').steps.slice(1).map((s) => Object.keys(s)[0]), ['disabledField', 'fill', 'enabledField']);
  const emptied = find('«Tamaño» se vacía al cambiar «Tipo»').steps.slice(1);
  assert.deepEqual(emptied.map((s) => s.kind ?? Object.keys(s)[0]), ['text', 'next', 'emptyField']);

  // Enviar: Tipo es opcional y no se elige, así que Unidades no aparece y Estante espera; el regalo se marca y la
  // nota pasa a ser obligatoria (y se rellena).
  const filled = find('«product-form» se envía').steps.filter((s) => s.fill).map((s) => s.fill);
  assert.deepEqual(filled, ['Nombre', 'Tamaño', 'Regalo', 'Nota']);
});
