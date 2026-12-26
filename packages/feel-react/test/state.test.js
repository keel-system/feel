// Estado de cliente (D8) en el código emitido. La fixture store cubre un carrito de la app guardado en localStorage
// (add con key, remove con key, set que vacía, badge y source); aquí, el estado de un módulo sin guardar, un campo
// anidado, una lista de valores sin key y las condiciones que lo leen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const moduleFile = path.join(ws, 'specs', 'shop', 'modules', 'catalog', 'module.feel.yaml');
const module = YAML.parse(fs.readFileSync(moduleFile, 'utf8'));
module.state = [{ id: 'prefs', shape: { view: { mode: 'string' }, seen: ['string'] } }];
fs.writeFileSync(moduleFile, YAML.stringify(module));
const list = path.join(ws, 'specs', 'shop', 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml');
const page = YAML.parse(fs.readFileSync(list, 'utf8'));
const table = page.sections[0];
table.actions = [
  ...(table.actions ?? []),
  { label: 'En cuadrícula', kind: 'set', to: 'state.prefs.view.mode', value: 'grid', disabled: { when: 'state.prefs.view.mode', eq: 'grid' } },
  { label: 'Vistos', kind: 'custom', badge: 'state.prefs.seen.length' }
];
table.rowActions.push(
  { label: 'Visto', kind: 'add', to: 'state.prefs.seen', value: 'item.id', on: { success: { toast: 'Anotado' } } },
  { label: 'Olvidar', kind: 'remove', to: 'state.prefs.seen', value: 'item.id' }
);
page.sections.push({
  id: 'picker',
  type: 'form',
  fields: [
    { name: 'mode', label: 'Modo', widget: 'input' },
    { name: 'wide', label: 'Ancho', widget: 'toggle' }
  ],
  actions: [{ label: 'Aplicar', kind: 'set', to: 'state.prefs.view.mode', value: 'form.mode', disabled: { when: 'form.mode', empty: true } }]
});
fs.writeFileSync(list, YAML.stringify(page));
const built = feelReact(ws, 'build', 'shop', '--defaults');
const hook = () => read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts');

test('se genera', () => {
  assert.equal(built.status, 0, built.out);
});

test('el estado de un módulo es un store suyo, sin persist', () => {
  const store = read(ws, 'src/modules/catalog/stores/prefs.store.ts');
  assert.match(store, /^\/\/ @generated/);
  assert.doesNotMatch(store, /persist/);
  assert.match(store, /export interface Prefs \{\n {2}view: PrefsView;\n {2}seen: string\[\];\n\}/);
  assert.match(store, /const empty = \(\): Prefs => \(\{\n {2}view: \{\n {4}mode: '',\n {2}\},\n {2}seen: \[\],\n\}\);/);
  assert.match(store, /export const usePrefsStore = create<PrefsState>\(\)\(\(set\) => \(\{\n {2}\.\.\.empty\(\),/);
  assert.equal(fs.existsSync(path.join(ws, 'src/common/stores/prefs.store.ts')), false);
});

test('set anidado, add y remove sin key; badge y condiciones leen el store suscrito', () => {
  const code = hook();
  assert.match(code, /const prefsState = usePrefsStore\(\);/);
  assert.match(code, /usePrefsStore\.getState\(\)\.update\(\(state\) => \(\{ view: \{ \.\.\.state\.view, mode: 'grid' \} \}\)\);/);
  assert.match(code, /disabled: same\(prefsState\.view\.mode, 'grid'\)/);
  assert.match(code, /update\(\(state\) => \(\{ seen: addTo\(state\.seen, String\(row\.id\)\) \}\)\);\n\s+useToastStore\.getState\(\)\.show\(/);
  assert.match(code, /update\(\(state\) => \(\{ seen: removeFrom\(state\.seen, String\(row\.id\)\) \}\)\);/);
  assert.match(code, /badge: prefsState\.seen\.length/);
  const view = read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx');
  assert.match(view, /\{section\.actions\.custom\d*\.badge \? <Badge size="sm">\{section\.actions\.custom\d*\.badge\}<\/Badge> : null\}/);
  assert.match(view, /onClick=\{\(\) => section\.rowActions\.(addPrefsSeen|removePrefsSeen)\.run\(row\)\}/);
});

test('una acción de estado de un formulario lee sus valores y no deja nada por enviar', () => {
  const code = hook();
  assert.match(code, /mode: String\(fieldValue\(values, 'mode'\)\)/);
  assert.match(code, /import \{[^}]*fieldValue[^}]*\} from '[^']*record'/);
  assert.match(code, /Nothing to send: its actions change the client state\./);
  assert.doesNotMatch(code, /send the values when its contract arrives|resolve value/);
});
