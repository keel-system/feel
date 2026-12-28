// common/: los componentes y las secciones compartidos. Son archivos de verdad en assets/src/common (del agente: se siembran una
// vez); sus variantes, el catálogo y los textos de cada formato salen de feel-core, los mismos que en los demás generadores.

import fs from 'node:fs';
import path from 'node:path';
import { assetsDir } from '../lib/assets.js';
import { HEADER, asset, generated, seed } from './render.js';
import { COMPONENTS, catalog, componentDir, displayFiles, onceLibFile, recordLibFile, variantsFile } from '@feel-system/feel-core/gen/code';
export { COMPONENTS, SECTION_TYPES, catalog, componentDir, resolveComponent, styleToVariants } from '@feel-system/feel-core/gen/code';

/** De ellos solo es del generador la frontera de carga; los demás los adapta el agente al diseño. */
const EXTRA = ['confirm-dialog', 'formatted-value', 'toaster'];
const LIBS = ['id', 'item-slots', 'paragraphs', 'row-slot', 'section-load'];

export function commonFiles(model, { header = HEADER(model.name) } = {}) {
  const { format, locale, sectionTypes } = displayFiles(model, { header });
  const view = (name) => asset(model, `${componentDir(name)}/${name}.ts`, { owner: 'agent' });
  return [
    ...COMPONENTS.flatMap((component) => [variantsFile(component), view(component.name)]),
    ...EXTRA.map(view),
    asset(model, `${componentDir('async-boundary')}/async-boundary.ts`),
    ...LIBS.map((name) => asset(model, `src/common/lib/${name}.ts`)),
    generated('src/common/lib/format.ts', format),
    ...(model.i18n ? [] : [seed('src/common/lib/locale.ts', locale)]),
    onceLibFile(header),
    recordLibFile(header),
    generated('src/common/sections/section-types.ts', sectionTypes),
    // Del agente: `npm run feel:catalog` lo mantiene al día con los *.variants.ts reales.
    seed('src/common/components/catalog.json', `${JSON.stringify(catalog(), null, 2)}\n`)
  ];
}

export function sectionFiles(model) {
  const dir = 'src/common/sections';
  return fs
    .readdirSync(path.join(assetsDir, dir))
    .sort()
    .map((file) => asset(model, `${dir}/${file}`, { owner: 'agent' }));
}
