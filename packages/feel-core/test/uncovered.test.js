// Lo que el spec declara y se queda sin caso de aceptación: el plan lo anota con su motivo y `checks` lo lleva al visor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptanceFiles, acceptancePlan, buildAppModel, checksPlan } from '../src/gen/index.js';
import { appDir, editYaml, pageFile, workspace } from './helpers.js';

const form = (id, extra = {}) => ({
  id,
  type: 'form',
  operation: 'catalog.createProduct',
  fields: [{ name: 'name', label: 'Nombre', widget: 'input' }],
  actions: [{ id: 'save', label: 'Guardar', kind: 'submit' }],
  ...extra
});

test('acceptancePlan: anota lo declarado que se queda sin caso, con su motivo', () => {
  const ws = workspace();
  editYaml(pageFile(ws, 'catalog', 'product-list'), (p) => {
    p.sections = [
      {
        id: 'products',
        type: 'table',
        operation: 'catalog.listProducts',
        columns: [{ field: 'name', label: 'Nombre' }],
        actions: [
          { id: 'export', label: 'Exportar', kind: 'custom' },
          { id: 'audit', label: 'Auditar', kind: 'navigate', to: 'catalog/product-list', access: ['admin'] },
          { id: 'new', label: 'Nuevo', kind: 'open', to: 'quick' }
        ]
      },
      // Un formulario con `unsaved` y sin acción que salga de la página.
      form('first', { unsaved: 'confirm' }),
      {
        id: 'more',
        type: 'tabs',
        tabs: [
          { id: 'one', label: 'Uno', sections: [{ id: 'note', type: 'content', content: 'Hola' }] },
          { id: 'two', label: 'Dos', sections: [form('second')] }
        ]
      }
    ];
    p.modals = [
      { id: 'quick', title: 'Alta rápida', sections: [form('quick-form', { actions: [{ id: 'save', label: 'Crear', kind: 'submit' }, { id: 'all', label: 'Ver todos', kind: 'navigate', to: 'catalog/product-list' }] })] },
      { id: 'orphan', title: 'Nadie lo abre', sections: [{ id: 'text', type: 'content', content: 'Hola' }] }
    ];
  });
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  const plan = acceptancePlan(model).find((p) => p.page === 'catalog/product-list');
  const why = (what) => plan.gaps.find((g) => g.what === what)?.why ?? null;
  assert.match(why('«Exportar» de «products»'), /custom/);
  assert.match(why('«Auditar» de «products»'), /roles o permisos/);
  assert.match(why('salir con cambios de «first»'), /ninguna acción navigate/);
  assert.match(why('«second» (pestaña «Dos»)'), /primera pestaña.*su formulario/);
  assert.match(why('modal «orphan»'), /ninguna acción/);
  assert.match(why('«Ver todos» del modal «quick»'), /solo se ejerce el envío/);
  // Lo que sí tiene caso no se anota: el modal que se abre y el formulario de la página.
  assert.equal(why('modal «quick»'), null);
  assert.equal(why('envío de «first»'), null);
  assert.ok(plan.cases.some((c) => c.title === '«Nuevo» abre el modal'));
  assert.equal(new Set(plan.gaps.map((g) => `${g.what}|${g.why}`)).size, plan.gaps.length);

  // `checks` lo lleva al plan de cada generador, junto a los casos que sí salen.
  const checks = checksPlan(model, acceptanceFiles(model), { fidelity: false });
  assert.deepEqual(checks.uncovered['catalog/product-list'], plan.gaps);
  assert.ok(checks.acceptance['catalog/product-list'].length > 0);
});

test('acceptancePlan: una página sin nada fuera no anota huecos, y checks no la lista', () => {
  const ws = workspace();
  const model = buildAppModel({ root: ws, appDir: appDir(ws) });
  assert.deepEqual(acceptancePlan(model).find((p) => p.page === 'catalog/product-list').gaps, []);
  assert.deepEqual(checksPlan(model, acceptanceFiles(model), { fidelity: false }).uncovered, {});
});
