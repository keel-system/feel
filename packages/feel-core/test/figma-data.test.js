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

// Segunda corrida de offering: el frame dibujaba «$0» de prima en una cobertura y el ejemplo traía 30500.
test('CHK-FIGMA-DATA: un importe dibujado que no es el del ejemplo, registro a registro', () => {
  const table = { id: 'coverages', type: 'table', title: 'Coberturas', reference: { figma: url('1-2') }, operation: 'c.list', columns: [{ field: 'name', label: 'Cobertura' }, { field: 'amount', label: 'Importe' }, { field: 'premium', label: 'Prima' }] };
  // Una fila por registro: el nombre y sus importes comparten contenedor.
  const frame = ['Coberturas', 'Cobertura', 'Importe', 'Prima', 'Muerte', '$50.000.000', '$12.300', 'Auxilio funerario', '$5.000.000', '$0'];
  const paths = ['0', '1.0', '1.1', '1.2', '2.0.0', '2.0.1', '2.0.2', '2.1.0', '2.1.1', '2.1.2'];
  const example = (premium) => ({ items: [{ id: 1001, name: 'Muerte', amount: 50000000, premium: 12300 }, { id: 1002, name: 'Auxilio funerario', amount: 5000000, premium }] });
  const run = (body, where = paths) => figmaDataIssues(model([table], [], { 'c.list': op(body) }), textsIn({ '1-2': frame }), () => where);

  const issues = run(example(30500));
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /^sections\.coverages: 1 registro\(s\) con un importe distinto .* \(«Auxilio funerario»: el frame dibuja \$0 y el ejemplo trae 30500\)/);
  // Con el mismo importe (el id no cuenta: no se dibuja), nada; sin saber dónde está cada texto, tampoco se opina.
  assert.deepEqual(run(example(0)), []);
  assert.deepEqual(run(example(30500), null), []);
  // Una tabla dibujada por columnas: el nombre va solo en su celda y no se sabe qué importe es de quién.
  assert.deepEqual(run(example(30500), ['0', '1.0', '1.1', '1.2', '2.0.0', '2.1.0', '2.2.0', '2.0.1', '2.1.1', '2.2.1']), []);
  // Un campo que no se dibuja no es un desacuerdo: hace falta un importe dibujado que el ejemplo no traiga.
  assert.deepEqual(run({ items: [{ name: 'Muerte', amount: 50000000, premium: 12300, stock: 7 }, { name: 'Auxilio funerario', amount: 5000000, premium: 0, stock: 9 }] }), []);
  // Decimales y porcentajes se reconocen como se escriben.
  const priced = ['Planes', 'Básico', '$30,50', '15 %', 'Plus', '$45,00', '20 %'];
  const where = ['0', '1.0', '1.1', '1.2', '2.0', '2.1', '2.2'];
  const plans = { ...table, id: 'plans', title: 'Planes' };
  const pricedAs = (basic) => figmaDataIssues(model([plans], [], { 'c.list': op({ items: [{ name: 'Básico', price: basic, discount: 0.15 }, { name: 'Plus', price: 45, discount: 0.2 }] }) }), textsIn({ '1-2': priced }), () => where);
  assert.deepEqual(pricedAs(30.5), []);
  // «$30,50» no es 3050: las mismas cifras con otro valor sí son un desacuerdo.
  assert.match(pricedAs(3050)[0].message, /«Básico»: el frame dibuja \$30,50 y el ejemplo trae 3050/);
});

// El caso real: cada cobertura es un campo que lee sus opciones con parámetros fijos, y su fila del frame dibuja el
// importe y la prima de la opción elegida. El ejemplo que responde a esos parámetros es el que se compara.
test('CHK-FIGMA-DATA: un campo con opciones por parámetros se compara con el ejemplo que le responde', () => {
  const options = (code) => ({ operation: 'o.options', params: { coverageCode: code }, value: 'code', label: 'label' });
  const form = {
    id: 'offer',
    type: 'form',
    reference: { figma: url('1-2') },
    fields: [
      { name: 'death', label: 'Muerte', widget: 'select', options: options('death') },
      { name: 'funeral', label: 'Auxilio funerario', widget: 'select', options: options('funeral') },
      { name: 'income', label: 'Renta', widget: 'select', options: { ...options('income'), params: { coverageCode: 'route.code' } } },
      { name: 'disability', label: 'Invalidez', widget: 'select', options: options('death') }
    ]
  };
  // «Invalidez» está sin elegir (su select vacío dibuja «$0»): no hay opción con la que comparar.
  const frame = ['Muerte', '$30.000.000', '$30.500', 'Auxilio funerario', '$30.000.000', '$0', 'Renta', '$1', '$2', 'Invalidez', 'Seleccionar', '$0'];
  const paths = ['0.0', '0.1', '0.2', '1.0', '1.1', '1.2', '2.0', '2.1', '2.2', '3.0', '3.1', '3.2'];
  const general = [{ code: 'a', label: '$50.000 general', insuredValue: 50000, monthlyPremium: 4200 }, { code: 'b', label: '$75.000 general', insuredValue: 75000, monthlyPremium: 4700 }];
  const answer = (funeral) => ({
    'o.options': op(general, [
      { params: { coverageCode: 'death' }, body: [{ code: 'x', label: '$30.000.000', insuredValue: 30000000, monthlyPremium: 30500 }] },
      { params: { coverageCode: 'funeral' }, body: [{ code: 'x', label: '$30.000.000', insuredValue: 30000000, monthlyPremium: funeral }] }
    ])
  });
  const run = (funeral) => figmaDataIssues(model([form], [], answer(funeral)), textsIn({ '1-2': frame }), () => paths).filter((i) => /importe distinto/.test(i.message));
  assert.deepEqual(run(0), []);
  const issues = run(30500);
  assert.equal(issues.length, 1);
  // «Renta» pide un parámetro que solo se sabe al usar la app: no se compara.
  assert.match(issues[0].message, /^sections\.offer: 1 registro\(s\) .*«Auxilio funerario»: el frame dibuja \$0 y el ejemplo trae 30500/);
  // Sin ejemplo para sus parámetros responde el general, con varias opciones: basta con que case una.
  const fallback = { ...form, fields: [form.fields[0], { name: 'other', label: 'Auxilio funerario', widget: 'select', options: options('other') }] };
  const drawn = (premium) => figmaDataIssues(model([fallback], [], answer(0)), textsIn({ '1-2': ['Muerte', '$30.000.000', '$30.500', 'Auxilio funerario', '$75.000 general', '$75.000', premium] }), () => ['0.0', '0.1', '0.2', '1.0', '1.1', '1.2', '1.3']).filter((i) => /importe distinto/.test(i.message));
  assert.deepEqual(drawn('$4.700'), []);
  assert.match(drawn('$9.999')[0].message, /«Auxilio funerario»: el frame dibuja \$9\.999 y el ejemplo trae 4700/);
});
