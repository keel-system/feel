// El único mapa de rutas y nombres del proyecto generado. Todo renderizador pide aquí dónde va un archivo y cómo se llama
// su componente: así una ruta no se escribe dos veces de dos maneras.
//
// Dueños (gen/materialize.js de feel-core):
//   - generated(): del generador. Llevan la cabecera @generated y se reescriben con --refresh.
//   - seed():      del agente. Se escriben una vez y no se vuelven a tocar.

import fs from 'node:fs';
import path from 'node:path';
import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { HEADER as sharedHeader, generated, pageDir, seed } from '@feel-system/feel-core/gen/code';
import { assetsDir } from '../lib/assets.js';
export { apiFile, generated, literal, messagesFile, pageDir, rebrand, relativeImport, seed, str } from '@feel-system/feel-core/gen/code';

export const HEADER = (app, generator = 'feel-angular') => sharedHeader(app, generator);

export const pageComponent = (page) => `${pascalCase(page.name)}Page`;
export const pageFile = (page) => `${pageDir(page)}/${page.name}-page.ts`;
export const pageTemplate = (page) => `${pageDir(page)}/${page.name}-page.html`;
export const pageLogicFile = (page) => `${pageDir(page)}/${page.name}.logic.gen.ts`;
/** El schema de los search params de una página, en src/common/search.gen.ts (lo usan las rutas y su lógica). */
export const SEARCH_FILE = 'src/common/search.gen.ts';
export const searchVar = (page) => `${camelCase(`${page.module}-${page.name}`)}Search`;
export const PATHS_FILE = 'src/common/paths.gen.ts';
export const NAVIGATION_FILE = 'src/common/lib/navigation.ts';

export const layoutComponent = (layout) => `${pascalCase(layout.name)}Layout`;
export const layoutFile = (layout) =>
  layout.scope === 'app' ? `src/common/layouts/${layout.name}-layout.ts` : `src/modules/${layout.scope}/layouts/${layout.name}-layout.ts`;

export const SESSION_STORE_FILE = 'src/common/stores/session.store.ts';
export const TOAST_STORE_FILE = 'src/common/stores/toast.store.ts';

/** Clase CSS de los hosts: `contents` no crea caja, así la vista tiene el mismo árbol de cajas que su plantilla. */
export const HOST = "host: { class: 'contents' }";

/** Un archivo de assets/src/ tal como se emite: su nombre de app puesto y, si es del generador, con la cabecera. */
export function asset(model, file, { owner = 'generator' } = {}) {
  const text = fs.readFileSync(path.join(assetsDir, file), 'utf8').replaceAll('__APP__', model.name);
  return owner === 'agent' ? seed(file, text) : generated(file, HEADER(model.name) + text);
}

/** Los comentarios de una plantilla llevan prosa del diseño, que puede traer acentos graves o `${`: cerrarían la cadena (F110). */
const quietComments = (template) => template.replace(/<!--[\s\S]*?-->/g, (note) => note.replaceAll('`', "'").replaceAll('${', '$ {'));

/** El código de un componente con la plantilla en línea. Fuera de sus comentarios, `template` va tal cual (sin acentos graves ni `${`). */
export function component({ selector, imports = [], template: markup, templateUrl = null, name, body = '', doc = '' }) {
  const template = markup == null ? markup : quietComments(markup);
  if (/`|\$\{/.test(template ?? '')) throw new Error(`plantilla de ${name}: no admite acentos graves ni \${`);
  const lines = [
    `  selector: '${selector}',`,
    '  changeDetection: ChangeDetectionStrategy.OnPush,',
    imports.length ? `  imports: [${[...new Set(imports)].sort().join(', ')}],` : null,
    `  ${HOST},`,
    templateUrl ? `  templateUrl: '${templateUrl}',` : `  template: \`\n${template.replace(/\n+$/, '')}\n  \`,`
  ].filter(Boolean);
  return `${doc}@Component({\n${lines.join('\n')}\n})\nexport class ${name} {${body.trim() ? `\n${body.replace(/^\n+|\s+$/g, '')}\n` : ''}}\n`;
}

/** Aviso de contratos provisionales (feel contract fake) para el README y el contexto del agente; '' si no hay. */
export function provisionalNote(model) {
  if (!model.provisionalServices?.length) return '';
  const list = model.provisionalServices.map((s) => `\`${s}\``).join(', ');
  return `
> **Provisional contract${model.provisionalServices.length > 1 ? 's' : ''}: ${list}.** Derived from the design with \`feel contract fake\`: the
> API layer, the mocks and the acceptance follow a proposal, not the backend. When the real contract arrives,
> \`/feel-sync-contract\` replaces it in the design workspace and \`feel-angular build --refresh\` lists what to update.
`;
}
