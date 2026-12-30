// Feature flags y analítica (D10) en el código emitido. La fixture store cubre una sección con flag, una acción con
// flag y evento, el evento de una página con route.* y el de una fila; aquí, una página con su flag (notFound y fuera
// de la navegación), una acción que solo se ve con la flag apagada, el evento de un formulario y el de un modal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, read, readyWorkspace } from './helpers.js';

const edit = (file, fn) => {
  const data = YAML.parse(fs.readFileSync(file, 'utf8'));
  fn(data);
  fs.writeFileSync(file, YAML.stringify(data));
};

const ws = readyWorkspace();
const app = path.join(ws, 'specs', 'shop');
edit(path.join(app, 'app.feel.yaml'), (data) => {
  data.features = ['beta', { id: 'classic', default: true }];
});
edit(path.join(app, 'modules', 'admin', 'pages', 'product-new.page.feel.yaml'), (page) => {
  page.feature = 'beta';
  const form = page.sections.find((s) => s.type === 'form');
  const submit = form.actions.find((a) => a.kind === 'submit');
  submit.track = { event: 'product_created', props: { name: 'form.name' } };
});
edit(path.join(app, 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml'), (page) => {
  page.sections[0].actions = [...(page.sections[0].actions ?? []), { label: 'Ayuda', kind: 'custom', feature: { not: 'beta' }, track: 'help_opened' }];
});
const built = feelReact(ws, 'build', 'shop', '--defaults');

test('se genera', () => {
  assert.equal(built.status, 0, built.out);
});

test('las flags: al cargar, de localStorage, VITE_FEATURES o las de por defecto', () => {
  const lib = read(ws, 'src/common/lib/features.gen.ts');
  assert.match(lib, /export const FEATURES = \['beta', 'classic'\] as const;/);
  assert.match(lib, /const DEFAULTS: readonly Feature\[\] = \['classic'\];/);
  assert.match(lib, /const STORAGE_KEY = 'shop\.features';/);
  assert.match(read(ws, 'src/common/lib/env.ts'), /VITE_FEATURES: z\.string\(\)\.optional\(\),/);
});

test('una página con su flag apagada no existe ni sale en la navegación', () => {
  const router = read(ws, 'src/app/router.gen.tsx');
  assert.match(router, /if \(!isOn\('beta'\)\) throw notFound\(\);\n {4}requireAccess\(context, location, /);
  assert.match(read(ws, 'src/common/navigation.gen.ts'), /\.\.\.\(isOn\('beta'\) \? \[\{ module: 'admin'/);
});

test('una acción con { not }, su evento al pulsarla y el del envío de un formulario', () => {
  const list = read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts');
  assert.match(list, /visible: !isOn\('beta'\),/);
  assert.match(list, /track: \(\) => track\('help_opened'\),/);
  assert.match(read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx'), /onClick=\{\(\) => section\.actions\.custom\d*\.track\(\) \/\* TODO\(feel\)/);
  assert.match(read(ws, 'src/modules/admin/pages/product-new/use-product-new.gen.ts'), /submit: async \(values: [^)]+\) => \{\n\s+return await once\('admin\/product-new\/[^']+', async \(\) => \{\n\s+track\('product_created', \{ name: values\.name \}\);/);
  assert.match(read(ws, 'src/common/lib/analytics.gen.ts'), /export type TrackEvent = 'help_opened' \| 'product_created';/);
  assert.match(read(ws, 'src/common/lib/analytics.ts'), /export function sendEvent\(event: string, props: Readonly<Record<string, unknown>>\): void \{/);
});
