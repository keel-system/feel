// Las acciones y los textos sueltos de las regiones de un layout (`regions[].actions`, `regions[].texts`). Por cada layout que las declara:
//   - <layout>-layout.logic.gen.ts (generado): una función por región, con los textos, el destino, el efecto y el contador de
//     cada acción. Es la misma lógica que la de las acciones de una sección (feel-core, gen/code/layout.js).
//   - <layout>-layout-actions.ts (sembrado, del agente): un componente por región que las pinta; el layout lo coloca.

import { camelCase, kebabCase, pascalCase } from '@feel-system/feel-core/gen';
import { Imports, foldedActions, hooksInfo, layoutLogic, layoutsWithActions, menuDismissal, multiLocale, narrowOnly, panelClasses, panelDismissal, regionSpeaks, wideOnly } from '@feel-system/feel-core/gen/code';
import { I18N_FILE } from './i18n.js';
import { logicName } from './logic.js';
import { actionsSlot, view } from './pages.js';
import { ANGULAR } from './platform.js';
import { HEADER, component, generated, seed } from './render.js';

const CORE = '@angular/core';
const layoutDir = (layout) => (layout.scope === 'app' ? 'src/common/layouts' : `src/modules/${layout.scope}/layouts`);
export const layoutLogicFile = (layout) => `${layoutDir(layout)}/${layout.name}-layout.logic.gen.ts`;
const layoutActionsFile = (layout) => `${layoutDir(layout)}/${layout.name}-layout-actions.ts`;

/** El componente de las acciones de una región de un layout (`{ name, selector, file }`), o null si no declara ninguna. */
export function regionActions(layout, region) {
  if (!regionSpeaks(region)) return null;
  const scope = layout.scope === 'app' ? '' : `${layout.scope}-`;
  return { name: `${pascalCase(region.id)}Actions`, selector: `app-${scope}${layout.name}-${kebabCase(region.id)}-actions`, file: layoutActionsFile(layout) };
}

/** Los archivos de las acciones de los layouts de la app. */
export function layoutActionFiles(model) {
  return layoutsWithActions(model).flatMap(({ layout, page }) => {
    const file = layoutLogicFile(layout);
    const imports = new Imports(file);
    const ctx = { model, page, platform: ANGULAR, search: new Map(), needsReload: false, uses: {}, childApis: new Map() };
    const { hooks, texts } = layoutLogic(ctx, layout, imports);
    const multi = multiLocale(model);
    if (multi) imports.add(I18N_FILE, 'localized');
    const blocks = [`/** The texts of its actions, taken from the spec${multi ? ' and its translations' : ''}. */\nconst texts = ${texts}${multi ? '' : ' as const'};`];
    if (ctx.needsReload) {
      imports.add('@tanstack/angular-query', 'QueryClient');
      blocks.push('/** on.success.reload: a layout reads nothing of its own, so refetch every active query. */\nconst reload = (queryClient: QueryClient) => queryClient.invalidateQueries();');
    }
    const logic = `${HEADER(model.name)}${[imports.render(), ...blocks, menuDismissal(page), panelDismissal(page), hooks.map((h) => h.code).join('\n').trimEnd()].filter(Boolean).join('\n\n')}\n`;

    const v = view(layoutActionsFile(layout));
    v.imports.add(CORE, 'ChangeDetectionStrategy');
    v.imports.add(CORE, 'Component');
    const infoOf = hooksInfo(hooks);
    const components = page.spec.sections.map((region) => {
      v.imports.add(file, logicName(region));
      v.used.clear();
      const paint = (of, only) => !of.actions.length ? [] : actionsSlot(ctx, v, of, 'actions', { info: infoOf.get(of), only }).split('\n').slice(1, -1);
      const fold = foldedActions(model, layout, region);
      // Lo que otra región pliega en esta (collapse.into): solo se ve en estrecho, con la lógica de la suya.
      const guests = page.spec.sections.flatMap((other) => {
        const theirs = foldedActions(model, layout, other);
        return theirs?.into === region.id ? [{ other, theirs, logic: `${camelCase(other.id)}Logic` }] : [];
      });
      const box = (attrs, lines) => [`  <div ${attrs}>`, ...lines.map((l) => `  ${l}`), '  </div>'];
      const buttons = [
        // La plantilla de cada acción lee «section»: aquí, la de la región de la que viene.
        ...guests.flatMap(({ other, theirs, logic }) => box(`class="flex flex-col items-start gap-2 ${narrowOnly(theirs.below)} [&_.dropdown-content]:static"`, paint(other, theirs.folded).map((l) => l.replaceAll('section.', `${logic}.view().`)))),
        ...(fold
          ? [
              ...paint(region, fold.before),
              ...(fold.into
                ? box(`class="${wideOnly(fold.below, 'flex')} flex-wrap items-center gap-2"`, paint(region, fold.folded))
                : box(`id="${region.id}-panel" popover="auto" class="${panelClasses(fold.below)}"`, paint(region, fold.folded))),
              ...paint(region, fold.after)
            ]
          : paint(region, null)),
        ...Object.keys(region.texts ?? {}).map((key) => `  <p>{{ section.text.texts.${key} }}</p>`)
      ];
      guests.forEach(({ other }) => v.imports.add(file, logicName(other)));
      const { name, selector } = regionActions(layout, region);
      return component({
        doc: `/** The ${[region.actions.length ? 'actions' : null, region.texts ? 'texts' : null].filter(Boolean).join(' and ')} of region "${region.id}". */\n`,
        selector,
        imports: [...v.used],
        template: ['    @let section = logic.view();', '    <div class="flex flex-wrap items-center gap-2">', ...buttons.map((l) => `    ${l}`), '    </div>'].join('\n'),
        name,
        body: [`  protected readonly logic = ${logicName(region)}();`, ...guests.map(({ other, logic }) => `  protected readonly ${logic} = ${logicName(other)}();`)].join('\n')
      });
    });
    const seeded = `${v.imports.render()}

/*
 * What the regions of layout "${layout.name}" do. Their look is yours: compose them as the design draws the layout (a menu, icons, a
 * search box). Their texts, destinations and effects are generated in ./${layout.name}-layout.logic.gen.ts (rewritten by
 * \`feel-angular build --refresh\`): use them from there, never copy an address or a text here.
 */

${components.join('\n')}`;
    return [generated(file, logic), seed(layoutActionsFile(layout), seeded)];
  });
}
