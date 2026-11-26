// Datos vivos (D6) en el código emitido: opciones de la query, flujo de eventos y acciones optimistas. La fixture
// store cubre quitar una fila; aquí, poner valores (declarados o del cuerpo) y lo que no se puede deducir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const list = path.join(ws, 'specs', 'shop', 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml');
const page = YAML.parse(fs.readFileSync(list, 'utf8'));
const table = page.sections[0];
table.refresh = { every: '10s' };
table.cache = { fresh: '2m' };
table.realtime = { sse: '/events/products', event: 'changed', invalidates: ['catalog.getCatalogStats'] };
table.rowActions[1].optimistic = true;
table.rowActions.push(
  { label: 'Renombrar', kind: 'operation', operation: 'catalog.updateProduct', params: { id: 'item.id', name: 'item.name' }, optimistic: true, on: { success: { toast: 'Ok' } } },
  { label: 'Destacar', kind: 'operation', operation: 'catalog.updateProduct', params: { id: 'item.id' }, optimistic: { set: { featured: true, promoText: 'Oferta' } }, on: { success: { toast: 'Ok' } } },
  { label: 'Archivar', kind: 'operation', operation: 'catalog.archiveProducts', optimistic: true, on: { success: { toast: 'Ok' } } }
);
fs.writeFileSync(list, YAML.stringify(page));
const built = feelReact(ws, 'build', 'shop', '--defaults');
const hook = () => read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts');

test('se genera', () => {
  assert.equal(built.status, 0, built.out);
});

test('refresh y cache son opciones de la query de la sección; realtime, useRealtime con sus lecturas', () => {
  const code = hook();
  assert.match(code, /useSuspenseQuery\(\{ \.\.\.listProductsQuery\([^)]*\), refetchInterval: 10_000, staleTime: 120_000 \}\)/);
  assert.match(code, /useRealtime\('\/events\/products', 'changed', \[\[\.\.\.catalogKeys\.all, 'listProducts'\], \[\.\.\.catalogKeys\.all, 'getCatalogStats'\]\]\);/);
  assert.match(read(ws, 'src/common/lib/realtime.ts'), /new EventSource\(apiUrl\(path\), \{ withCredentials: true \}\)/);
  // El loader de la ruta precarga con las queryOptions de siempre: misma clave de caché.
  assert.match(read(ws, 'src/app/router.gen.tsx'), /prefetchQuery\(listProductsQuery\(/);
});

test('optimistic: quita, pone el cuerpo o lo declarado, y deshace si falla', () => {
  const code = hook();
  assert.match(code, /const undo = await changeRows\(queryClient, \[\.\.\.catalogKeys\.all, 'listProducts'\], '[a-z]*', withoutRow\('id', String\(row\.id\)\)\);/);
  assert.match(code, /patchRow\('id', String\(row\.id\), \{ name: [^}]*row\.name[^}]* \}\)/);
  assert.match(code, /patchRow\('id', String\(row\.id\), \{ featured: true, promoText: 'Oferta' \}\)/);
  assert.match(code, /\} catch \{\n\s+undo\(\);/);
  // Sin reload, la lectura vuelve a pedirse tras el cambio optimista.
  assert.match(code, /void queryClient\.invalidateQueries\(\{ queryKey: \[\.\.\.catalogKeys\.all, 'listProducts'\] \}\);/);
  assert.match(code, /TODO\(feel\): optimistic: catalog\.archiveProducts neither deletes nor sends fields of the row/);
  assert.match(read(ws, 'src/common/lib/optimistic.ts'), /export async function changeRows/);
});
