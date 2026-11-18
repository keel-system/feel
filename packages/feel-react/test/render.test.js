import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relativeImport, routerPath, str } from '../src/scaffold/render.js';

test('str: literal de comillas simples que vuelve a dar el mismo texto', () => {
  for (const value of ["a'b\"c\nd\e", 'Catálogo', '']) {
    const literal = str(value);
    assert.match(literal, /^'.*'$/s);
    assert.equal(eval(literal), value);
  }
});

test('routerPath: parámetros del DSL a TanStack Router', () => {
  assert.equal(routerPath('/catalog/:id/edit'), '/catalog/$id/edit');
});

test('relativeImport: entre archivos del proyecto, sin extensión', () => {
  assert.equal(relativeImport('src/app/router.gen.tsx', 'src/common/layouts/main-layout.tsx'), '../common/layouts/main-layout');
  assert.equal(relativeImport('src/app/router.gen.tsx', 'src/app/guards.ts'), './guards');
  assert.equal(relativeImport('src/modules/a/pages/p/p-page.tsx', 'src/modules/a/messages.gen.ts'), '../../messages.gen');
});
