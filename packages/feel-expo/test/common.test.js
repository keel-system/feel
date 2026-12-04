// src/common del proyecto Expo (E4 de PLAN-FEEL-EXPO.md): componentes con variantes literales del tema, catálogo, un
// renderizador por tipo de sección, la infraestructura compartida con feel-react y nada del DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { COMPONENTS, SECTION_TYPES, resolveComponent } from '../src/scaffold/common.js';
import { scaffoldApp } from '../src/scaffold/index.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const files = await scaffoldApp(model, { stack: { appId: 'com.example.store' } });
const byPath = new Map(files.map((f) => [f.path, f]));
const content = (p) => {
  assert.ok(byPath.has(p), `falta ${p}`);
  return byPath.get(p).content;
};
const commonFiles = files.filter((f) => f.path.startsWith('src/common/components/') || f.path.startsWith('src/common/sections/'));

test('cada componente tiene variantes y vista del agente, y el catálogo los lista', () => {
  const catalog = JSON.parse(content('src/common/components/catalog.json'));
  for (const component of COMPONENTS) {
    const dir = `src/common/components/${component.name}`;
    assert.equal(byPath.get(`${dir}/${component.name}.variants.ts`)?.owner, 'agent', component.name);
    assert.equal(byPath.get(`${dir}/${component.name}.tsx`)?.owner, 'agent', component.name);
    assert.ok(catalog.components.some((c) => c.name === component.name), component.name);
  }
  assert.deepEqual(catalog.components.find((c) => c.name === 'button').variants.appearance, ['solid', 'outline', 'soft', 'dash']);
  assert.deepEqual(catalog.components.find((c) => c.name === 'form-controls').variants.checkbox.checked, ['true', 'false']);
  assert.equal(byPath.get('src/common/components/catalog.json').owner, 'agent');
});

test('un renderizador por tipo de sección, y la pantalla lo pinta con su hook', () => {
  for (const type of SECTION_TYPES) assert.equal(byPath.get(`src/common/sections/${type}-section.tsx`)?.owner, 'agent', type);
  assert.equal(byPath.get('src/common/sections/section.tsx')?.owner, 'agent');
  const screen = content('src/modules/catalog/pages/product-list/product-list-screen.tsx');
  assert.match(screen, /const section = useProductsSection\(\);\n {2}return \(\n {4}<TableSection\n/);
  assert.equal(resolveComponent('drawer'), 'modal');
  assert.equal(resolveComponent('stats'), 'stat-grid');
});

test('las piezas que combinan dos ejes van en compoundVariants, sin dos clases para la misma propiedad', () => {
  const button = content('src/common/components/button/button.variants.ts');
  assert.match(button, /export const buttonVariants = cva\(/);
  assert.match(button, /export const buttonTextVariants = cva\(/);
  assert.match(button, /\{ variant: 'primary', appearance: 'solid', class: 'bg-primary border-primary' \},/);
  assert.match(button, /\{ variant: 'primary', appearance: 'solid', class: 'text-primary-content' \},/);
  assert.match(button, /\{ variant: 'default', appearance: 'outline', class: 'bg-transparent border-base-content\/20' \},/);
  assert.match(content('src/common/components/modal/modal.variants.ts'), /export const modalOverlayVariants = cva\('flex-1 bg-neutral\/50'/);
});

test('los colores salen del tema: ninguna clase de color fuera de los tokens, ningún valor de color escrito', () => {
  const tokens = content('src/theme/tokens.ts');
  const names = new Set([...tokens.matchAll(/'--color-([\w-]+)'/g)].map((m) => m[1]));
  assert.ok(names.has('primary') && names.has('base-content'));
  const allowed = new Set([...names, 'transparent']);
  for (const file of commonFiles) {
    for (const [, , color] of file.content.matchAll(/\b(bg|text|border|border-[trblxy]|fill)-([a-z]+(?:-[a-z]+)*?)(?:\/\d+)?(?=['"\s`])/g)) {
      if (/^(xs|sm|base|lg|xl|\dxl|left|right|center|0|2|dashed|b|t|l|r)$/.test(color)) continue;
      assert.ok(allowed.has(color), `${file.path}: color "${color}" fuera del tema`);
    }
    assert.doesNotMatch(file.content, /#[0-9a-f]{3,8}\b|\brgba?\(/i, `${file.path}: color escrito a mano`);
  }
});

test('nada del DOM: vistas de React Native, nombres accesibles para la aceptación', () => {
  for (const file of [...commonFiles, byPath.get('src/common/lib/format.ts')]) {
    assert.doesNotMatch(file.content, /<(div|span|button|input|form|ul|li|p|h\d|svg|img|dialog)[\s>]|\bwindow\.|\bdocument\./, file.path);
  }
  const controls = content('src/common/components/form-controls/form-controls.tsx');
  for (const role of ['combobox', 'radio', 'checkbox', 'switch', 'radiogroup']) assert.match(controls, new RegExp(`role(=|: )"?${role}`), role);
  assert.match(content('src/common/sections/form-section.tsx'), /'aria-label': field\.label/);
});

test('infraestructura: compartida con feel-react y generada; el archivo de una subida es una URI', () => {
  for (const p of ['src/common/lib/format.ts', 'src/common/sections/section-types.ts', 'src/common/stores/toast.store.ts', 'src/common/stores/confirm.store.ts']) {
    assert.equal(byPath.get(p)?.owner, 'generator', p);
    assert.match(content(p), /@generated by feel-expo/, p);
  }
  const types = content('src/common/sections/section-types.ts');
  assert.match(types, /export interface PickedFile \{\n {2}uri: string;/);
  assert.match(types, /upload\?: \(file: PickedFile, onProgress/);
  assert.doesNotMatch(types, /\bFile\b(?!Config)/);
  for (const p of ['src/common/lib/cn.ts', 'src/common/lib/interop.ts', 'src/theme/use-theme-color.ts', 'src/common/components/async-boundary/async-boundary.tsx']) {
    assert.equal(byPath.get(p)?.owner, 'generator', p);
  }
  // En la web un Modal se monta en un portal, fuera de las variables del tema: las vuelve a poner (ThemeScope).
  assert.match(content('src/theme/theme-provider.tsx'), /export function ThemeScope/);
  const modal = content('src/common/components/modal/modal.tsx');
  assert.match(modal, /<ThemeScope>/);
  assert.match(modal, /role=\{Platform\.OS === 'web' \? undefined : 'dialog'\}/, 'en la web RN Web ya hace dialog al modal de arriba');
  const layout = content('src/app/_layout.tsx');
  assert.match(layout, /import '\.\.\/common\/lib\/interop';/);
  assert.match(layout, /<Toaster \/>\n {8}<ConfirmDialog \/>/);
});

test('i18n del diseño: idioma del teléfono, moneda y zona; textos comunes en cada idioma con los de feel-expo', () => {
  const i18n = content('src/common/lib/i18n.ts');
  assert.match(i18n, /export const LOCALES = \['es', 'en'\] as const;/);
  assert.match(i18n, /export const CURRENCY = 'EUR';/);
  assert.match(i18n, /import \{ getLocales \} from 'expo-localization';/);
  assert.match(content('src/common/lib/format.ts'), /import \{ CURRENCY, LOCALE, TIME_ZONE \} from '\.\/i18n';/);
  const messages = content('src/common/messages.ts');
  assert.equal(byPath.get('src/common/messages.ts').owner, 'agent');
  assert.match(messages, /es: \{\n {4}loading: 'Cargando…',[\s\S]*goHome: 'Ir al inicio',[\s\S]*choose: 'Elegir…',/);
  assert.match(messages, /en: \{[\s\S]*goHome: 'Go to the start',/);
});

test('sin i18n: locale.ts del agente y textos en inglés', async () => {
  const plain = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
  plain.i18n = null;
  const out = new Map((await scaffoldApp(plain, { stack: {} })).map((f) => [f.path, f]));
  assert.equal(out.get('src/common/lib/locale.ts')?.owner, 'agent');
  assert.ok(!out.has('src/common/lib/i18n.ts'));
  assert.match(out.get('src/common/messages.ts').content, /^\/\*\* Texts shared by every module[\s\S]*goHome: 'Go to the start',/);
});
