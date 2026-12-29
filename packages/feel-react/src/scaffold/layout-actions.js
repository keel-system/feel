// Las acciones y los textos sueltos de las regiones de un layout (`regions[].actions`, `regions[].texts`). Por cada layout que las declara:
//   - use-<layout>-layout.gen.ts (generado): un hook por región, con los textos, el destino, el efecto y el contador de cada
//     acción. Es la misma lógica que la de las acciones de una sección (feel-core, gen/code/layout.js).
//   - <layout>-layout-actions.tsx (sembrado, del agente): un componente por región que las pinta; el layout lo coloca.

import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { Imports, foldedActions, hooksInfo, layoutLogic, layoutsWithActions, menuDismissal, multiLocale, narrowOnly, panelClasses, panelDismissal, regionSpeaks, wideOnly } from '@feel-system/feel-core/gen/code';
import { I18N_FILE } from './i18n.js';
import { hookName } from './logic.js';
import { actionsJsx } from './pages.js';
import { WEB } from './platform.js';
import { HEADER, generated, seed } from './render.js';

const layoutDir = (layout) => (layout.scope === 'app' ? 'src/common/layouts' : `src/modules/${layout.scope}/layouts`);
export const layoutHookFile = (layout) => `${layoutDir(layout)}/use-${layout.name}-layout.gen.ts`;
export const layoutActionsFile = (layout) => `${layoutDir(layout)}/${layout.name}-layout-actions.tsx`;

/** El componente que pinta las acciones de una región. */
export const regionActionsName = (region) => `${pascalCase(region.id)}Actions`;

/** El archivo de hooks de un layout y lo que la vista sabe de cada región. */
function layoutHook(model, layout, page, platform) {
  const file = layoutHookFile(layout);
  const imports = new Imports(file);
  const ctx = { model, page, platform, search: new Map(), needsReload: false, needsRoute: false, uses: {}, childApis: new Map() };
  const { hooks, texts } = layoutLogic(ctx, layout, imports);
  if (multiLocale(model)) imports.add(I18N_FILE, 'localized');
  const blocks = [`/** The texts of its actions, taken from the spec${multiLocale(model) ? ' and its translations' : ''}. */\nconst texts = ${texts}${multiLocale(model) ? '' : ' as const'};`];
  if (ctx.needsReload) {
    imports.add('@tanstack/react-query', 'QueryClient', { type: true });
    blocks.push('/** on.success.reload: a layout reads nothing of its own, so refetch every active query. */\nconst reload = (queryClient: QueryClient) => queryClient.invalidateQueries();');
  }
  const content = `${HEADER(model.name)}${[imports.render(), ...blocks, menuDismissal(page), panelDismissal(page), hooks.map((h) => h.code).join('\n').trimEnd()].filter(Boolean).join('\n\n')}\n`;
  return { file: generated(file, content), hooks };
}

/** Los componentes sembrados de las regiones de un layout. `wrap(name, code)`: cómo los exporta la plataforma. */
function layoutActionsView(model, layout, page, hooks, { platform, generator, wrap }) {
  const file = layoutActionsFile(layout);
  const imports = new Imports(file);
  const ctx = { model, page, platform, uses: {} };
  const infoOf = hooksInfo(hooks);
  const view = { imports, router: (platform.router ?? WEB.router).module, opensIn: () => false };
  const components = page.spec.sections.map((region) => {
    const hook = imports.add(layoutHookFile(layout), hookName(region));
    const name = regionActionsName(region);
    const paint = (of, only, pad) =>
      (actionsJsx(ctx, of, 'actions', { sectionVar: camelCase(of.id), view, info: infoOf.get(of), list: 'actions', only }, pad) ?? '').replace(/^\s*<>\n|\n\s*<\/>\s*$/g, '');
    const fold = foldedActions(model, layout, region);
    // Lo que otra región pliega en esta (collapse.into): solo se ve en estrecho, con la lógica de la suya.
    const guests = page.spec.sections.flatMap((other) => {
      const theirs = foldedActions(model, layout, other);
      return theirs?.into === region.id ? [{ other, theirs }] : [];
    });
    const box = (attrs, content) => `      <div ${attrs}>\n${content}\n      </div>`;
    const parts = [
      ...guests.map(({ other, theirs }) => box(`className="flex flex-col items-start gap-2 ${narrowOnly(theirs.below)} [&_.dropdown-content]:static"`, paint(other, theirs.folded, '      '))),
      ...(fold
        ? [
            fold.before.length ? paint(region, fold.before, '    ') : null,
            fold.into
              ? box(`className="${wideOnly(fold.below, 'flex')} flex-wrap items-center gap-2"`, paint(region, fold.folded, '      '))
              : box(`id="${region.id}-panel" popover="auto" className="${panelClasses(fold.below)}"`, paint(region, fold.folded, '      ')),
            fold.after.length ? paint(region, fold.after, '    ') : null
          ]
        : [paint(region, null, '    ')]),
      ...Object.keys(region.texts ?? {}).map((key) => `      <p>{${camelCase(region.id)}.text.texts.${key}}</p>`)
    ].filter(Boolean);
    guests.forEach(({ other }) => imports.add(layoutHookFile(layout), hookName(other)));
    const code = `() {
${guests.map(({ other }) => `  const ${camelCase(other.id)} = ${hookName(other)}();\n`).join('')}  const ${camelCase(region.id)} = ${hook}();
  return (
    <div className="flex flex-wrap items-center gap-2">
${parts.join('\n')}
    </div>
  );
}`;
    return `/** The ${[region.actions.length ? 'actions' : null, region.texts ? 'texts' : null].filter(Boolean).join(' and ')} of region "${region.id}". */\n${wrap ? wrap(name, code, imports) : `export function ${name}${code}`}`;
  });
  return seed(
    file,
    `${imports.render()}

/*
 * What the regions of layout "${layout.name}" do. Their look is yours: compose them as the design draws the layout (a menu, icons, a
 * search box). Their texts, destinations and effects are generated in ./use-${layout.name}-layout.gen.ts (rewritten by
 * \`${generator} build --refresh\`): use them from there, never copy an address or a text here.
 */

${components.join('\n\n')}
`
  );
}

/** Los archivos de las acciones de los layouts de la app. */
export function layoutActionFiles(model, { platform = WEB, generator = 'feel-react', wrap = null } = {}) {
  return layoutsWithActions(model).flatMap(({ layout, page }) => {
    const { file, hooks } = layoutHook(model, layout, page, platform);
    return [file, layoutActionsView(model, layout, page, hooks, { platform, generator, wrap })];
  });
}

/** El componente de las acciones de una región de un layout (`{ name, file }`), o null si no declara ninguna. */
export function regionActions(layout, region) {
  if (!regionSpeaks(region)) return null;
  return { name: regionActionsName(region), file: layoutActionsFile(layout) };
}
