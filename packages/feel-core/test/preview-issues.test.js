import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueNode, placeIssues } from '../src/lib/preview-issues.js';

const data = {
  sections: [
    { id: 'products', type: 'table' },
    { id: 'more', type: 'tabs', tabs: [{ id: 'two', sections: [{ id: 'second', type: 'form' }] }] }
  ],
  modals: [{ id: 'quick', sections: [{ id: 'quick-form', type: 'form' }] }]
};

test('issueNode: la pieza sale de la ruta con la que empieza el mensaje', () => {
  assert.equal(issueNode('sections.products: su nodo de Figma dibuja 4 textos…', data), 'S:products');
  assert.equal(issueNode('sections.products.columns.price.field: «nope» no está en la respuesta', data), 'S:products');
  // De una ruta anidada, la sección más interior; en un modal, su sección, y sin ella el modal.
  assert.equal(issueNode('sections.more.tabs.two.sections.second.fields.name: obligatorio', data), 'S:second');
  assert.equal(issueNode('modals.quick.sections.quick-form.operation: no existe', data), 'S:quick-form');
  assert.equal(issueNode('modals.quick: cita la pantalla entera', data), 'M:quick');
  // Como lo dice el esquema: por posición.
  assert.equal(issueNode('/sections/1/type: debe ser uno de…', data), 'S:more');
  assert.equal(issueNode('sections[0].columns: falta', data), 'S:products');
  assert.equal(issueNode('modals.0.sections.0: must have required property fields', data), 'S:quick-form');
  assert.equal(issueNode('sections.1.tabs.0.sections.0.fields: falta', data), 'S:second');
  // Una comprobación que nombra la sección sin su camino: se encuentra por su id.
  assert.equal(issueNode('sections.second: sin nodo', data), 'S:second');
  // De la página entera, o de algo que no es una pieza suya: sin sitio.
  assert.equal(issueNode('reference.variants: a 834 px solo la página tiene frame', data), null);
  assert.equal(issueNode('catalog.listProducts se lee con parámetros distintos y el contrato da un solo ejemplo: todas…', data), null);
  assert.equal(issueNode('sections.ghost: no existe', data), null);
  assert.equal(issueNode('La página no tiene título', data), null);
});

test('placeIssues: cada hallazgo con su pieza, y agrupados por ella', () => {
  const { issues, byNode } = placeIssues(
    [
      { id: 'A', bucket: 'warnings', message: 'sections.products: uno' },
      { id: 'B', bucket: 'errors', message: 'sections.products.columns: dos' },
      { id: 'C', bucket: 'warnings', message: 'reference.variants: tres' }
    ],
    data
  );
  assert.deepEqual(issues.map((i) => i.node), ['S:products', 'S:products', null]);
  assert.deepEqual(byNode.get('S:products').map((i) => i.id), ['A', 'B']);
  assert.equal(byNode.size, 1);
});
