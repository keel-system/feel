import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, SECTION_TYPES, catalog, commonFiles, resolveComponent, styleToVariants } from '../src/scaffold/common.js';
import { sectionFiles } from '../src/scaffold/sections.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const uiSrc = path.resolve(here, '..', '..', 'feel-ui', 'src');

test('style de una acción → variantes de Button; lo desconocido se devuelve aparte', () => {
  assert.deepEqual(styleToVariants('btn btn-primary btn-sm'), { props: { variant: 'primary', size: 'sm' }, unknown: [] });
  assert.deepEqual(styleToVariants('btn-ghost btn-outline btn-block'), {
    props: { variant: 'ghost', appearance: 'outline', shape: 'block' },
    unknown: []
  });
  assert.deepEqual(styleToVariants('btn-primary shadow-xl'), { props: { variant: 'primary' }, unknown: ['shadow-xl'] });
  assert.deepEqual(styleToVariants(undefined), { props: {}, unknown: [] });
});

test('component sugerido → componente de common por nombre o alias', () => {
  assert.equal(resolveComponent('table'), 'data-table');
  assert.equal(resolveComponent('stat'), 'stat-grid');
  assert.equal(resolveComponent('card'), 'card');
  assert.equal(resolveComponent('Btn'), 'button');
  assert.equal(resolveComponent('navbar'), null);
  assert.equal(resolveComponent(undefined), null);
});

/** Clases de @feel-system/ui declaradas en su CSS fuente. */
function uiClasses(dir = uiSrc, found = new Set()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) uiClasses(full, found);
    else if (entry.name.endsWith('.css')) for (const [, name] of fs.readFileSync(full, 'utf8').matchAll(/\.([a-z][a-z0-9-]*)/g)) found.add(name);
  }
  return found;
}

const UI_PREFIX = /^(btn|badge|alert|card|loading|modal|input|textarea|select|checkbox|toggle|radio|range|rating|file-input|table|join|list|stats?|tabs?|fieldset|skeleton)(-|$)/;

test('las variantes solo usan clases que existen en @feel-system/ui', () => {
  const known = uiClasses();
  const classes = new Set();
  const collect = (base, variants) => {
    for (const cls of String(base).split(/\s+/)) classes.add(cls);
    for (const values of Object.values(variants)) for (const v of Object.values(values)) for (const cls of v.split(/\s+/)) classes.add(cls);
  };
  for (const c of COMPONENTS) {
    if (c.controls) for (const control of Object.values(c.controls)) collect(control.base, control.variants);
    else collect(c.base, c.variants);
  }
  const missing = [...classes]
    .map((cls) => cls.replace(/^[a-z]+:/, ''))
    .filter((cls) => UI_PREFIX.test(cls) && !known.has(cls));
  assert.deepEqual(missing, []);
});

test('los valores por defecto son variantes declaradas', () => {
  for (const c of COMPONENTS) {
    const axes = c.controls ? Object.assign({}, ...Object.values(c.controls).map((x) => x.variants)) : c.variants;
    for (const [axis, value] of Object.entries(c.defaults)) {
      assert.ok(axes[axis], `${c.name}: eje ${axis}`);
      assert.ok(String(value) in axes[axis], `${c.name}: ${axis}=${value}`);
    }
  }
});

test('catálogo: un componente por entrada de COMPONENTS y un renderer por tipo de sección', () => {
  const data = catalog();
  assert.deepEqual(data.components.map((c) => c.name), COMPONENTS.map((c) => c.name));
  assert.deepEqual(data.components.find((c) => c.name === 'button').variants.size, ['xs', 'sm', 'md', 'lg', 'xl']);
  assert.deepEqual(data.sections.map((s) => s.type), SECTION_TYPES);
  const emitted = new Set(sectionFiles().map((f) => f.path));
  for (const s of data.sections) assert.ok(emitted.has(`${s.import}.tsx`), s.import);
  const files = new Set(commonFiles({ name: 'shop' }).map((f) => f.path));
  for (const c of data.components) assert.ok(files.has(`${c.import}.tsx`), c.import);
});

test('vistas, variantes y catálogo son del agente (feel:catalog lo sincroniza); stores y formato, del generador', () => {
  const owners = Object.fromEntries([...commonFiles({ name: 'shop' }), ...sectionFiles()].map((f) => [f.path, f.owner]));
  assert.equal(owners['src/common/components/button/button.tsx'], 'agent');
  assert.equal(owners['src/common/components/button/button.variants.ts'], 'agent');
  assert.equal(owners['src/common/sections/table-section.tsx'], 'agent');
  assert.equal(owners['src/common/stores/toast.store.ts'], 'generator');
  assert.equal(owners['src/common/lib/format.ts'], 'generator');
  assert.equal(owners['src/common/components/catalog.json'], 'agent');
});

test('una lista se pinta como lista, nunca como JSON (F16)', () => {
  const files = Object.fromEntries(commonFiles({ name: 'shop' }).map((f) => [f.path, f.content]));
  // format.ts (generado): una lista de valores se lee «a, b, c»; FormattedValue (sembrado): un elemento por línea.
  assert.match(files['src/common/lib/format.ts'], /if \(Array\.isArray\(value\)\) return value\.map\(\(item\) => formatValue\(item, format\)\)/);
  assert.match(files['src/common/components/formatted-value/formatted-value.tsx'], /if \(Array\.isArray\(value\)\) \{[\s\S]*?<ul className="list-disc space-y-1 ps-5">/);
});
