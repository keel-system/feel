// La estructura prevista de una página (gen/structure.js): lo que la prueba generada compara con la app abierta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageStructure } from '../src/gen/index.js';

const model = {
  layouts: [{ scope: 'app', name: 'main', regions: [{ id: 'top', type: 'header' }, { id: 'content', type: 'outlet' }, { id: 'bottom', type: 'footer' }] }]
};
const page = (spec, layout = { scope: 'app', name: 'main' }) => ({ id: 'm/p', layout, spec });

test('layout y regiones a cada lado del outlet; secciones en orden, con pestañas y modales', () => {
  const structure = pageStructure(model, page({
    sections: [
      { id: 'list', type: 'table' },
      { id: 'promo', type: 'content', feature: 'promo' },
      { id: 'more', type: 'tabs', tabs: [{ id: 'a', label: 'Notas', sections: [{ id: 'notes', type: 'content' }] }, { id: 'b', label: 'Admin', visible: 'session.user', sections: [{ id: 'audit', type: 'list', visible: 'session.user' }] }] }
    ],
    modals: [{ id: 'new', sections: [{ id: 'form', type: 'form' }] }]
  }));
  assert.deepEqual(structure, {
    layout: 'app/main',
    outlet: 'content',
    before: ['top'],
    after: ['bottom'],
    sections: [
      { id: 'list', filled: true },
      { id: 'promo', optional: true },
      { id: 'more', filled: true, tabs: [{ label: 'Notas', sections: [{ id: 'notes' }] }, { label: 'Admin', optional: true, sections: [{ id: 'audit', optional: true }] }] }
    ],
    modals: { new: [{ id: 'form', filled: true }] }
  });
});

test('una página sin layout no espera regiones', () => {
  assert.deepEqual(pageStructure(model, page({ sections: [] }, null)), { layout: null, outlet: null, before: [], after: [], sections: [], modals: {} });
});
