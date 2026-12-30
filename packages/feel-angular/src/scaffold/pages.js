// Páginas. Por cada página del diseño:
//   - <page>.logic.gen.ts (generado): la lógica, una función inject<Sección>Section() por sección (logic.js). Lee la ruta y los
//     search params, carga con TanStack Query (las mismas opciones que la precarga de la ruta), ejecuta las mutaciones con sus
//     outcomes, pide confirmación y valida los formularios con un schema Zod sacado de `fields` y del contrato.
//   - <page>-page.ts y .html (sembrados, del agente): la página, que coloca sus secciones y sus modales.
//   - sections/<sección>.ts (sembrados): una sección, que pinta un componente de common/sections con lo que da su lógica.
//   - messages.gen.ts del módulo: todos los textos del spec. Nunca hay literales visibles en una plantilla.
//   - custom: un componente en modules/<m>/components/ con la descripción y las notas del spec (del agente). Si lee una
//     operación, su lógica se genera como la de las demás secciones y el componente ya la usa.

import { allFields, breadcrumbOf, camelCase, childRoutes, customReadOf, kebabCase, keepsTab, pageRecord, parseExpression, pascalCase, sectionTexts, templateParts } from '@feel-system/feel-core/gen';
import { DOCUMENT_FILE, needsHead } from './head.js';
import { DEBOUNCE_FILE, DOWNLOAD_FILE, FORM_FILE, LOAD_FILE, UNSAVED_FILE, UPLOAD_FILE, childId, injections, logicName, queryFactory, scopeLines } from './logic.js';
import { ANGULAR } from './platform.js';
import { HEADER, NAVIGATION_FILE, SEARCH_FILE, asset, component, generated, messagesFile, pageComponent, pageDir, pageFile, pageLogicFile, pageTemplate, searchVar, seed, str } from './render.js';
import { Imports, actionKeys, buttonProps, childOf, collectionOptions, columnsLibFile, conditional, conditionsFile, formSchemaFile, hasLogic, hasRowLink, hooksInfo, indentBlock, infiniteOf, localModals, menuItems, messagesFor, narrowOnly, notesTodo, opensModal, operationPrefix, pageReads, pageSearch, pageSections, paginated, pagingLibFile, prop, readCall, readOf, sectionLogic, sortLibFile, usesConditions } from '@feel-system/feel-core/gen/code';
export { logicName } from './logic.js';

const QUERY = '@tanstack/angular-query';
const CORE = '@angular/core';

export function customFile(page, section) {
  return `src/modules/${page.module}/components/${section.id}/${section.id}.ts`;
}
export const sectionFile = (page, section) => `${pageDir(page)}/sections/${section.id}.ts`;

// Nombres que ya son de un componente de common/sections: una sección con ese id se llama Page<Nombre>.
const RENDERERS = new Set(['Section', 'FormSection', 'TableSection', 'ListSection', 'CardsSection', 'DetailSection', 'StatsSection', 'ChartSection', 'HeroSection', 'ContentSection', 'TabsSection']);
function viewName(section) {
  if (section.type === 'custom') return pascalCase(section.id);
  const name = `${pascalCase(section.id)}${section.type === 'tabs' ? 'Tabs' : 'Section'}`;
  return RENDERERS.has(name) ? `Page${name}` : name;
}
const selectorOf = (page, section) => `app-${section.type === 'custom' ? page.module : `${page.module}-${page.name}`}-${kebabCase(section.id)}`;

const context = (model, page) => ({ model, page, platform: ANGULAR, search: new Map(pageSearch(page)), needsReload: false, uses: {}, childApis: new Map() });

// ---------------------------------------------------------------------------------------------
// La lógica (generada).
// ---------------------------------------------------------------------------------------------

/** <page>.logic.gen.ts y, por sección, lo que la vista necesita saber de su función. */
export function pageLogic(model, page) {
  const file = pageLogicFile(page);
  const imports = new Imports(file);
  const ctx = context(model, page);
  const entries = pageSections(page).filter(({ section }) => hasLogic(ctx, section));
  const hooks = entries.map((entry) => ({ entry, ...sectionLogic(ctx, entry, imports) }));
  const head = needsHead(model, page) ? headLogic(ctx, imports) : '';
  const modals = childRoutes(page).filter((child) => child.kind === 'modal').map((child) => modalLogic(ctx, child, imports)).join('');
  const blocks = [];
  const code = `${head}${modals}${hooks.map((h) => h.code).join('\n')}`;
  if (/\bmessages\./.test(code) || hooks.length) imports.add(messagesFile(page.module), 'messages');
  if (hooks.length) blocks.push(`const texts = messages.pages${prop(camelCase(page.name))}.sections;`);
  if (ctx.needsReload) {
    imports.add(QUERY, 'QueryClient');
    const reads = [...new Map(pageReads(ctx).map(({ read }) => [read.op.ref, read.op])).values()];
    const invalidations = reads.map((op) => `    queryClient.invalidateQueries({ queryKey: ${operationPrefix(op, imports)} }),`);
    blocks.push(
      invalidations.length
        ? `/** on.success.reload: refetch what this page reads. */\nconst reload = (queryClient: QueryClient) =>\n  Promise.all([\n${invalidations.join('\n')}\n  ]);`
        : `/** on.success.reload: this page reads nothing of its own, so refetch every active query. */\nconst reload = (queryClient: QueryClient) => queryClient.invalidateQueries();`
    );
  }
  const content = `${HEADER(model.name)}${[imports.render(), ...blocks, code.trimEnd()].filter(Boolean).join('\n\n')}\n`;
  return { file: code.trim() ? generated(file, content) : null, hooks };
}

const modalName = (child) => `inject${pascalCase(child.id)}Modal`;
const headName = (page) => `inject${pascalCase(page.name)}Head`;
const signature = (ctx, body, imports) => indentBlock([...injections(ctx, body, imports), body].join('\n'), '  ');

/** inject<Modal>Modal (D5): un modal con dirección propia está abierto mientras su subruta es la que se ve. */
function modalLogic(ctx, child, imports) {
  const { page } = ctx;
  const params = page.routeParams.length ? `, params: { ${page.routeParams.map((n) => `${n}: route.params().${n}`).join(', ')} }` : '';
  imports.add(CORE, 'computed');
  const body = `const open = computed(() => route.child() === ${str(childId(child))});
return {
  open,
  // Closed with Back, the <dialog> reports its close once the address already changed: do not navigate again.
  close: () => {
    if (open()) void navigate({ to: ${str(page.path)}${params}, search: true });
  },
};`;
  return `/** Modal "${child.id}" (its own address: ${child.segment}): open while the address is its own; closing goes back to the page. */
export function ${modalName(child)}() {
${signature(ctx, body, imports)}
}

`;
}

/**
 * inject<Página>Head (D5): el título del documento y el texto de la miga actual. Lee el registro de la página con las mismas
 * opciones que su sección: la caché es la misma y no hay otra petición.
 */
function headLogic(ctx, imports) {
  const { page } = ctx;
  ctx.uses = { params: false, search: false };
  const texts = `messages.pages${prop(camelCase(page.name))}`;
  const { from } = breadcrumbOf(page.spec);
  const exprs = [...templateParts(page.spec.document?.title).filter((part) => part.expr).map((part) => part.parsed), ...(from ? [parseExpression(from)] : [])];
  const record = pageRecord(page.spec);
  const read = record && exprs.some((e) => e.source === 'item') ? readOf(ctx, record.section) : null;
  const before = [];
  const inner = [];
  if (read) {
    const { call } = readCall(ctx, record.section, read, imports);
    before.push(`const query = ${imports.add(QUERY, 'injectQuery')}(${queryFactory(ctx, call)});`);
    inner.push('const record = query.data();');
  }
  const valueOfExpr = (expr) => {
    if (expr.source === 'item' && read) {
      for (const name of ['fieldValue', 'textOf']) imports.add('src/common/lib/record.ts', name);
      return `textOf(fieldValue(record ?? {}, ${str(expr.name)}))`;
    }
    if (expr.source === 'route' && page.routeParams.includes(expr.name)) return `params.${expr.name}`;
    if (expr.source === 'query') return `search${prop(expr.name)} ?? ''`;
    return "''";
  };
  const keys = [...new Map(exprs.map((e) => [`${e.source}.${e.name}`, e])).values()];
  if (keys.length) inner.push(`const values = { ${keys.map((e) => `${str(`${e.source}.${e.name}`)}: ${valueOfExpr(e)}`).join(', ')} };`);
  imports.add(DOCUMENT_FILE, 'syncPageHead');
  const title = page.spec.document?.title ? `${imports.add(DOCUMENT_FILE, 'fillTemplate')}(${texts}.document, values)` : `${texts}.title`;
  const result = `{ title: ${title}${from ? `, crumb: values[${str(from)}] || null` : ''} }`;
  if (page.spec.document?.title && !keys.length) inner.push('const values = {};');
  const lines = [...scopeLines(ctx, inner.join('\n')), ...inner];
  const head = lines.length ? `syncPageHead(() => {\n${indentBlock([...lines, `return ${result};`].join('\n'), '  ')}\n});` : `syncPageHead(() => (${result}));`;
  return `/** Document title and breadcrumb of the page (document.title, breadcrumb). */
export function ${headName(page)}(): void {
${signature(ctx, [...before, head].join('\n'), imports)}
}

`;
}

/**
 * La precarga de la ruta de una página: las mismas opciones que su lógica (misma clave de caché), pedidas al entrar y sin
 * esperarlas. null si no lee nada o si a alguna lectura le falta un dato.
 */
export function pagePrefetch(model, page, imports) {
  const ctx = context(model, page);
  const calls = [];
  for (const { section, read } of pageReads(ctx)) {
    const own = new Imports('src/app/app.routes.gen.ts');
    const { call, todo, infinite } = readCall(ctx, section, read, own);
    if (todo.length || /\b(user|\w+State)\b/.test(call)) continue;
    for (const [from, names] of own.map) for (const [name, type] of names) imports.add(from.startsWith('.') ? `src/${from.replace(/^(\.\.\/)+/, '')}.ts` : from, name, { type });
    calls.push(`void queryClient.${infinite ? 'prefetchInfiniteQuery' : 'prefetchQuery'}(${call});`);
  }
  const unique = [...new Set(calls)];
  if (!unique.length) return null;
  const code = unique.join('\n');
  imports.add(CORE, 'inject');
  imports.add(QUERY, 'QueryClient');
  const lines = ['const queryClient = inject(QueryClient);', ...injections(ctx, code.replaceAll('queryClient', ''), imports)];
  const search = /\bsearch\b/.test(code);
  const params = /\bparams\./.test(code);
  if (params) lines.push(`const params = route.params as { ${page.routeParams.map((n) => `${n}: string`).join('; ')} };`);
  if (search) {
    imports.add(NAVIGATION_FILE, 'searchOf');
    lines.push(`const search = searchOf(route.queryParams, ${imports.add(SEARCH_FILE, searchVar(page))});`);
  }
  if (search || params) imports.add('@angular/router', 'ActivatedRouteSnapshot', { type: true });
  return {
    search,
    code: `// Its reads start with its code; the page shows how each one is doing.\nprefetch: (${search || params ? 'route: ActivatedRouteSnapshot' : ''}) => {\n${indentBlock([...lines, code, 'return true;'].join('\n'), '  ')}\n},`
  };
}

// ---------------------------------------------------------------------------------------------
// Las vistas (sembradas).
// ---------------------------------------------------------------------------------------------

/** Los atributos de las variantes de un botón. */
const attrs = (props) => Object.entries(props).map(([key, value]) => ` ${key}="${value}"`).join('');

/** Una vista mientras se arma: sus importaciones, lo que usa su plantilla y los miembros de su clase. */
export function view(file) {
  const imports = new Imports(file);
  const used = new Set();
  return {
    file,
    imports,
    used,
    members: [],
    /** Un componente o una directiva que usa la plantilla. */
    use(from, name) {
      used.add(imports.add(from, name));
    }
  };
}

/**
 * Una entrada con submenú (menu, D20): su enlace y, al lado, lo que lo abre. Es un `details`: no tapa el enlace. Lo que lo
 * abre se llama «Submenú de <entrada>» (`submenu`): es como lo busca la aceptación.
 */
function menuMarkup(v, action, ref, lines, { section, list }) {
  v.use('@angular/router', 'RouterLink');
  const box = `${ref.split('.').pop()}Menu`.replace(/\W/g, '');
  const items = Array.isArray(action.menu)
    ? section.actions.flatMap((item, i) => {
        if (!action.menu.includes(item.id)) return [];
        const entry = `section.${list}${prop(actionKeys(section.actions)[i])}`;
        const to = item.kind === 'link' ? `[href]="${entry}.href" target="_blank" rel="noreferrer"` : `[routerLink]="${entry}.link"`;
        return [`<li><a ${to} (click)="${box}.open = false">{{ ${entry}.label }}</a></li>`];
      })
    : [`@for (item of ${ref}.menu; track $index) {`, `  <li><a [routerLink]="item.link" (click)="${box}.open = false">{{ item.label }}</a></li>`, '}'];
  return [
    '<div class="flex items-center">',
    ...lines.map((l) => `  ${l}`),
    `  <details #${box} class="dropdown dropdown-end">`,
    `    <summary class="btn btn-square btn-ghost btn-sm" [attr.aria-label]="${ref}.submenu"><span aria-hidden="true">▾</span></summary>`,
    '    <ul class="menu dropdown-content z-10 mt-1 w-52 rounded-box bg-base-100 text-base-content shadow-sm">',
    ...items.map((l) => `      ${l}`),
    '    </ul>',
    '  </details>',
    '</div>'
  ];
}

function actionMarkup(ctx, v, action, key, { list, info, row, section }) {
  const ref = `section.${list}${prop(key)}`;
  const op = action.operation ? ctx.model.operations.get(action.operation) : null;
  const flags = info?.actionFlags?.get(`${list}.${key}`) ?? {};
  const { props, unknown } = buttonProps(action, { row: Boolean(row), method: op?.method });
  const disabled = flags.disabled ? `${ref}.disabled${flags.rowDisabled ? '(row)' : ''}` : null;
  const passRow = row && info?.rowArgs.has(key) ? 'row' : '';
  const track = flags.track ? `${ref}.track(${flags.trackRow ? 'row' : ''}); ` : '';
  const label = `{{ ${ref}.label }}`;
  // badge (D8): un número del estado de cliente junto a la etiqueta.
  const inside = [flags.total ? `${label} {{ ${ref}.total }}` : label, ...(flags.badge ? [`@if (${ref}.badge) {`, `  <span appBadge size="sm">{{ ${ref}.badge }}</span>`, '}'] : [])];
  if (flags.badge) v.use('src/common/components/badge/badge.ts', 'Badge');
  const button = (extra, press, { type = '' } = {}) => {
    v.use('src/common/components/button/button.ts', 'Button');
    const events = `${track}${press ?? ''}`.trim().replace(/;$/, '');
    return [`<button appButton${type}${attrs(props)}${disabled ? ` [disabled]="${disabled}"` : ''}${extra}${events ? ` (click)="${events}"` : ''}>`, ...inside.map((l) => `  ${l}`), '</button>'];
  };
  const link = (target, { external = false } = {}) => {
    // Un enlace no se desactiva: mientras la condición se cumple, es un botón desactivado.
    v.use('src/common/components/button/button.ts', 'ButtonLink');
    if (!external) v.use('@angular/router', 'RouterLink');
    const events = track.trim().replace(/;$/, '');
    const anchor = [`<a appButton${attrs(props)} ${external ? `[href]="${target}" target="_blank" rel="noreferrer"` : `[routerLink]="${target}"`}${events ? ` (click)="${events}"` : ''}>`, ...inside.map((l) => `  ${l}`), '</a>'];
    if (!disabled) return anchor;
    v.use('src/common/components/button/button.ts', 'Button');
    return [`@if (${disabled}) {`, `  <button appButton${attrs(props)} disabled>${label}</button>`, '} @else {', ...anchor.map((l) => `  ${l}`), '}'];
  };
  const lines = unknown.length ? [`<!-- TODO(feel): style "${unknown.join(' ')}" is no variant of Button: add one in button.variants.ts or drop it. -->`] : [];
  // Un panel del layout (DSL 0.3) lo abre el navegador.
  if (action.panel) return [...lines, ...button(` popovertarget="${action.panel.id}"${action.panel.below ? ` class="${narrowOnly(action.panel.below)}"` : ''}`, null)];
  switch (action.kind) {
    case 'operation':
      if (op?.kind === 'mutation') lines.push(...button(` [loading]="${ref}.pending"`, `${ref}.run(${passRow})`));
      else lines.push(`<!-- TODO(feel): ${action.operation ?? 'needs'} -->`, ...button('', null));
      break;
    case 'navigate':
      if (ctx.model.page(action.to)) lines.push(...link(`${ref}.link${passRow ? '(row)' : ''}`));
      else lines.push(...button('', null));
      break;
    case 'link':
      lines.push(...link(`${ref}.href`, { external: true }));
      break;
    case 'search':
      // search (D20): una caja con el nombre de la acción; al enviarla, la página de destino.
      v.use('src/common/components/form-controls/form-controls.ts', 'Input');
      lines.push(
        `<form role="search" (submit)="$event.preventDefault(); ${ref}.run(box.value)">`,
        `  <input #box appInput name="text" type="search" [attr.aria-label]="${ref}.label" [placeholder]="${ref}.label" />`,
        '</form>'
      );
      break;
    case 'open':
      if (childOf(ctx.page, 'modal', action.to)) lines.push(...link(`${ref}.link${passRow ? '(row)' : ''}`));
      else {
        v.opens = true;
        lines.push(...button('', `opened.emit(${ref}.modal)`));
      }
      break;
    case 'submit':
      if (list === 'actions' && info?.wizard) {
        lines.push('@if (section.wizard.last) {', ...button(' [loading]="section.pending"', null, { type: ' type="submit"' }).map((l) => `  ${l}`), '} @else {');
        v.use('src/common/components/button/button.ts', 'Button');
        lines.push(`  <button appButton variant="primary" (click)="section.wizard.next()">{{ common.next }}</button>`, '}');
        v.common = true;
      } else lines.push(...button(' [loading]="section.pending"', null, { type: ' type="submit"' }));
      break;
    case 'download':
      if (op) lines.push(...button('', `${ref}.run(${passRow})`));
      else lines.push(`<!-- TODO(feel): ${action.needs ? 'needs' : 'download'} -->`, ...button('', null));
      break;
    case 'signOut':
    case 'set':
    case 'add':
    case 'remove':
      lines.push(...button('', `${ref}.run(${passRow})`));
      break;
    default:
      // Desactivada siempre (un destino por diseñar): no hay nada que resolver.
      if (action.disabled === true) lines.push(...button('', null));
      else lines.push(`<!-- TODO(feel): custom action${action.description ? `: ${action.description.replace(/--+/g, '—')}` : ''} -->`, ...button('', null));
  }
  const shown = action.menu ? menuMarkup(v, action, ref, lines, { section, list }) : lines;
  if (flags.visible) return [`@if (${ref}.visible${flags.rowVisible ? '(row)' : ''}) {`, ...shown.map((l) => `  ${l}`), '}'];
  return shown;
}

/** `<ng-template #actions>` con los botones de una lista de acciones; '' si no hay. */
export function actionsSlot(ctx, v, section, list, { open, ...opts }) {
  const actions = section[list] ?? [];
  if (!actions.length) return '';
  const keys = actionKeys(actions);
  const inMenu = menuItems(actions);
  const lines = actions.flatMap((action, i) => (inMenu.has(action.id) || (opts.only && !opts.only.includes(action)) ? [] : actionMarkup(ctx, v, action, keys[i], { list, ...opts, section })));
  if (list === 'actions' && opts.info?.wizard) {
    // «Anterior» antes de los botones del formulario, salvo en el primer paso.
    v.common = true;
    v.use('src/common/components/button/button.ts', 'Button');
    lines.unshift('@if (!section.wizard.first) {', '  <button appButton appearance="outline" (click)="section.wizard.back()">{{ common.previous }}</button>', '}');
  }
  return [open ?? `<ng-template #${list}>`, ...lines.map((l) => `  ${l}`), '</ng-template>'].join('\n');
}

function filtersSlot(section, v) {
  v.use('src/common/components/button/button.ts', 'Button');
  v.common = true;
  v.imports.add('src/common/lib/filters.ts', 'filterValues');
  v.members.push('  protected readonly filterValues = filterValues;');
  const controls = section.filters.map((f) => {
    const label = `section.text.filters${prop(f.name)}.label`;
    const value = `section.filters${prop(f.name)} ?? ''`;
    const several = f.widget === 'multiselect';
    // Un filtro `radio` se siembra como desplegable: con radios nadie podría quitarlo una vez elegido (F141).
    if ((['select', 'radio'].includes(f.widget) || several) && Array.isArray(f.options)) {
      if (!several) v.use('src/common/components/form-controls/form-controls.ts', 'Select');
      const options = `[${f.options.map((o) => `{ value: ${str(String(o.value))}, label: section.text.filters${prop(f.name)}.options${prop(String(o.value))} }`).join(', ')}]`;
      // Varios valores viajan separados por comas, como los escribe un enlace a la página ya filtrada.
      if (several) {
        v.use('src/common/components/form-controls/form-controls.ts', 'FilterSelect');
        return `  <select appFilterSelect multiple name="${f.name}" [attr.aria-label]="${label}" [options]="${options}" [selected]="${value}"></select>`;
      }
      return `  <select appSelect name="${f.name}" [attr.aria-label]="${label}" [options]="${options}" placeholder="" [selected]="${value}"></select>`;
    }
    v.use('src/common/components/form-controls/form-controls.ts', 'Input');
    const type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'search';
    return `  <input appInput name="${f.name}" type="${type}" [attr.aria-label]="${label}" [value]="${value}" />`;
  });
  return [
    '<ng-template #filters>',
    '  <form class="flex flex-wrap items-end gap-3" (submit)="section.setFilters(filterValues($event))">',
    ...controls.map((c) => `  ${c}`),
    '    <button appButton type="submit" appearance="outline">{{ common.search }}</button>',
    '  </form>',
    '</ng-template>'
  ].join('\n');
}

const RENDERER_OF = { table: 'TableSection', list: 'ListSection', cards: 'CardsSection', detail: 'DetailSection', stats: 'StatsSection', chart: 'ChartSection', hero: 'HeroSection', content: 'ContentSection', form: 'FormSection', tabs: 'TabsSection' };

/** La plantilla de una sección: el componente de common/sections que le toca, con lo que da su lógica. */
function sectionMarkup(ctx, v, section, info, place) {
  v.use(`src/common/sections/${section.type}-section.ts`, RENDERER_OF[section.type]);
  const p = [];
  const slots = [];
  const t = sectionTexts(section);
  if (t.title) p.push('[heading]="section.text.title"');
  switch (section.type) {
    case 'table':
    case 'list':
    case 'cards': {
      const table = section.type === 'table';
      p.push(table ? '[columns]="section.columns"' : '[item]="section.item"', '[rows]="section.rows"', '[rowKey]="section.rowKey"');
      const { sort, search } = collectionOptions(section);
      if (sort && table) p.push('[sort]="section.sort"', '(sortChange)="section.setSort($event)"');
      if (search) p.push('[search]="section.searchBox"');
      if (hasRowLink(ctx, section)) p.push('[rowLink]="section.rowLink"');
      if (section.empty) p.push('[empty]="section.empty"');
      if (paginated(section)) p.push('[pagination]="section.pagination"');
      if (infiniteOf(ctx.model, section)) p.push('[more]="section.more"');
      if (section.filters?.length) slots.push(filtersSlot(section, v));
      const rowActions = actionsSlot(ctx, v, section, 'rowActions', { info, row: true, open: '<ng-template [appRowActions]="section.rows" let-row>' });
      if (rowActions) {
        v.use('src/common/lib/row-slot.ts', 'RowActions');
        slots.push(rowActions);
      }
      if (table && section.columns.some((c) => c.toggleable)) p.push('[columnToggle]="section.columnToggle"');
      if (table && section.selection && section.selection !== 'none') {
        p.push('[selection]="section.selection"');
        slots.push(actionsSlot(ctx, v, section, 'bulkActions', { info }));
      }
      break;
    }
    case 'detail':
    case 'stats':
      p.push('[fields]="section.fields"', '[record]="section.record"');
      break;
    case 'chart':
      p.push('[label]="section.text.label"', '[points]="section.points"');
      if (section.fields?.[1]?.format) p.push('[format]="section.format"');
      break;
    case 'hero':
    case 'content':
      if (t.content) p.push('[content]="section.text.content"');
      break;
    case 'form':
      p.push('[form]="logic.form"', '[fields]="section.fields"', '[send]="section.submit"');
      if (info.hasAlert) p.push('[error]="section.alert"');
      if (info.wizard) {
        v.use('src/common/components/steps/steps.ts', 'Steps');
        slots.push('<ng-template #header>\n  <app-steps [steps]="section.wizard.steps" [active]="section.wizard.active" />\n</ng-template>');
      }
      break;
    case 'tabs': {
      v.use('src/common/components/tabs/tabs.ts', 'TabContent');
      v.imports.add('src/common/components/tabs/tabs.ts', 'TabItem', { type: true });
      const visible = section.tabs.some((tab) => conditional(tab.visible));
      const items = section.tabs.map((tab) => `{ id: ${str(tab.id)}, label: view.text.tabs${prop(tab.id)}${tab.detail ? `, detail: view.${tab.detail.operation ? 'details' : 'text.tabDetails'}${prop(tab.id)}` : ''}${keepsTab(tab) ? ', keep: true' : ''} }`).join(', ');
      v.imports.add(CORE, 'computed');
      v.members.push(`  protected readonly tabs = computed<TabItem[]>(() => {\n    const view = this.logic.view();\n    return [${items}]${visible ? '.filter((tab) => view.visibleTabs.includes(tab.id))' : ''};\n  });`);
      p.push('[tabs]="tabs()"', '[active]="section.active"', '(activeChange)="section.setActive($event)"');
      for (const tab of section.tabs) {
        const inside = pageSections({ spec: { sections: tab.sections } }).filter((e) => e.tab === null).map((e) => indentBlock(place(e.section, v), '  '));
        slots.push(`<ng-template appTabContent="${tab.id}">\n${inside.join('\n')}\n</ng-template>`);
      }
      break;
    }
    default:
      break;
  }
  const toolbar = actionsSlot(ctx, v, section, 'actions', { info });
  if (toolbar) slots.push(toolbar);
  const tag = `app-${section.type}-section`;
  const inner = slots.filter(Boolean).map((slot) => indentBlock(slot, '  ')).join('\n');
  const open = p.length > 2 ? `<${tag}\n${p.map((x) => `  ${x}`).join('\n')}\n` : `<${tag}${p.map((x) => ` ${x}`).join('')}`;
  if (!inner) return `${open}${p.length > 2 ? '' : ' '}/>`;
  return `${open}>\n${inner}\n</${tag}>`;
}

/** La clase de una sección con lógica: la llama y, si lee, pinta la carga y el fallo mientras no hay datos. */
function sectionClass(ctx, v, section, info, markup, { doc = '' } = {}) {
  const { page } = ctx;
  v.imports.add(CORE, 'ChangeDetectionStrategy');
  v.imports.add(CORE, 'Component');
  v.imports.add(pageLogicFile(page), logicName(section));
  const local = localModals(page).map((m) => str(m.id)).join(' | ');
  const members = [];
  if (info.close || v.closes) members.push('  /** The section asks to close the modal it is in. */\n  readonly closed = output();');
  if (v.opens) members.push(`  /** The modal the section asks to open. */\n  readonly opened = output<${local}>();`);
  if (members.length) v.imports.add(CORE, 'output');
  members.push(`  protected readonly logic = ${logicName(section)}(${info.close ? '{ close: () => this.closed.emit() }' : ''});`, ...v.members);
  if (v.common) {
    v.imports.add('src/common/messages.ts', 'messages');
    members.push('  protected readonly common = messages;');
  }
  let template;
  if (info.suspense) {
    v.use('src/common/components/async-boundary/async-boundary.ts', 'AsyncBoundary');
    template = `@if (logic.view(); as section) {\n${indentBlock(markup, '  ')}\n} @else {\n  <app-async-boundary [load]="logic.load"${section.loading ? ` loading="${section.loading}"` : ''} />\n}`;
  } else template = /\bsection\b\./.test(markup) ? `@let section = logic.view();\n${markup}` : markup;
  return component({ doc, selector: selectorOf(page, section), imports: [...v.used], template: indentBlock(template, '    '), name: viewName(section), body: members.join('\n') });
}

/**
 * El componente sembrado de una sección custom. Con lógica (`info`: lee una operación o declara acciones), ya la usa y cumple lo que el spec
 * declara (título, acciones, estado vacío, visible): al agente solo le queda pintar los datos.
 */
function customStub(ctx, section, info) {
  const { page } = ctx;
  const v = view(customFile(page, section));
  const notes = [section.description, section.notes].filter(Boolean).map((t) => t.replace(/\*\//g, '* /'));
  const doc = `/**
 * Section "${section.id}" of ${page.id} (custom): ${info ? `its look is yours; its ${section.operation ? 'data, ' : ''}texts and actions are generated in ${logicName(section)}` : 'the generator cannot derive it from the spec'}.${notes.length ? `\n *\n${notes.map((n) => n.split('\n').map((l) => ` * ${l}`).join('\n')).join('\n *\n')}` : ''}${section.operation ? `\n *\n * Data: ${section.operation} (src/api/${section.operation.split('.')[0]}).` : ''}${section.reference?.figma ? `\n * Design: ${section.reference.figma}` : ''}
 */
`;
  const todo = 'build it from common components and variants (src/common/components/catalog.json)';
  let code;
  if (info) {
    v.use('src/common/sections/section.ts', 'Section');
    const toolbar = actionsSlot(ctx, v, section, 'actions', { info });
    const read = customReadOf(ctx.model.operations, section);
    const lines = [`<app-section${section.title ? ' [heading]="section.text.title"' : ''}>`];
    if (toolbar) lines.push(indentBlock(toolbar, '  '));
    lines.push(`  <!-- TODO(feel): ${todo} with the ${read ? (read.rows ? 'rows (and data)' : 'data') : 'texts and actions'} of ${logicName(section)}. -->`);
    if (section.empty && read?.rows) {
      v.use('src/common/components/empty-state/empty-state.ts', 'EmptyState');
      lines.push('  @if (section.rows.length === 0) {', '    <app-empty-state [message]="section.text.empty" />', '  }');
    }
    lines.push('</app-section>');
    code = sectionClass(ctx, v, section, info, lines.join('\n'), { doc });
  } else {
    v.imports.add(CORE, 'ChangeDetectionStrategy');
    v.imports.add(CORE, 'Component');
    code = component({ doc, selector: selectorOf(page, section), template: `    <!-- TODO(feel): ${todo}. -->`, name: viewName(section) });
  }
  return seed(v.file, `${v.imports.render()}\n\n${code}`);
}

/** Las vistas de una página: la página (clase y plantilla), sus secciones y sus componentes custom. */
export function pageViews(model, page, hooks) {
  const ctx = context(model, page);
  const infoOf = hooksInfo(hooks);
  for (const [section, info] of infoOf) if (section.type === 'form' && section.steps?.length) info.wizard = true;
  const sections = pageSections(page);
  const opensIn = opensModal(page);
  const routed = new Map(childRoutes(page).filter((c) => c.kind === 'modal').map((c) => [c.id, `${camelCase(c.id)}Modal`]));
  const local = localModals(page);
  const files = [];
  const v = view(pageFile(page));

  /**
   * Una sección en su sitio, dentro de la vista `at`, con su ancla: con ella la puerta de estructura comprueba que está donde
   * debe y la de fidelidad la mide. `contents` no crea caja, así que no cambia la maqueta.
   */
  const place = (section, at) => {
    const info = infoOf.get(section);
    at.use(section.type === 'custom' ? customFile(page, section) : sectionFile(page, section), viewName(section));
    const modal = sections.find((e) => e.section === section)?.modal;
    const inPage = at === v;
    const events = [];
    const closes = modal && info?.close;
    if (closes) {
      if (!inPage) at.closes = true;
      events.push(`(closed)="${!inPage ? 'closed.emit()' : routed.has(modal) ? `${routed.get(modal)}.close()` : 'modal.set(null)'}"`);
    }
    if (info && opensIn(section)) {
      if (!inPage) at.opens = true;
      events.push(`(opened)="${inPage ? 'modal.set($event)' : 'opened.emit($event)'}"`);
    }
    let markup = `<${[selectorOf(page, section), ...events].join(' ')} />`;
    if (info?.visibleHook) {
      // Con visible, la sección se crea cuando se ve: oculta, no pide sus datos.
      const shows = `shows${pascalCase(section.id)}`;
      at.imports.add(pageLogicFile(page), info.visibleHook);
      at.members.push(`  protected readonly ${shows} = ${info.visibleHook}();`);
      markup = `@if (${shows}()) {\n  ${markup}\n}`;
    }
    return `<div class="contents" data-feel-section="${section.id}">\n${indentBlock(markup, '  ')}\n</div>`;
  };

  for (const { section } of sections) {
    const info = infoOf.get(section);
    if (section.type === 'custom') {
      // El archivo sale del módulo y del id: dos páginas con el mismo id compartirían un componente que lee la ruta de una sola.
      const twin = info && model.pages.find((p) => p !== page && p.module === page.module && pageSections(p).some((e) => e.section.type === 'custom' && e.section.id === section.id));
      if (twin) throw new Error(`${page.id} y ${twin.id} tienen una sección custom "${section.id}" y al menos una lee datos: las dos irían a ${customFile(page, section)}. Cambia el id de una.`);
      files.push(customStub(ctx, section, info));
      continue;
    }
    const own = view(sectionFile(page, section));
    const markup = sectionMarkup(ctx, own, section, info, place);
    const code = sectionClass(ctx, own, section, info, markup, { doc: `/** Section "${section.id}" (${section.type}) of ${page.id}. Its logic is generated in ${logicName(section)}. */\n${notesTodo(section)}` });
    files.push(seed(own.file, `${own.imports.render()}\n\n${code}`));
  }

  v.imports.add(CORE, 'ChangeDetectionStrategy');
  v.imports.add(CORE, 'Component');
  v.imports.add(messagesFile(page.module), 'messages');
  const members = [`  protected readonly texts = messages.pages${prop(camelCase(page.name))};`];
  if (local.length) {
    v.imports.add(CORE, 'signal');
    members.push(`  /** The modal that is open. */\n  protected readonly modal = signal<${local.map((m) => str(m.id)).join(' | ')} | null>(null);`);
  }
  for (const [id, name] of routed) {
    const child = childOf(page, 'modal', id);
    members.push(`  protected readonly ${name} = ${v.imports.add(pageLogicFile(page), modalName(child))}();`);
  }
  const top = sections.filter((e) => e.modal === null && e.tab === null).map((e) => place(e.section, v));
  const modals = (page.spec.modals ?? []).map((m) => {
    const drawer = m.kind === 'drawer';
    v.use(`src/common/components/${drawer ? 'drawer/drawer' : 'modal/modal'}.ts`, drawer ? 'Drawer' : 'Modal');
    const tag = drawer ? 'app-drawer' : 'app-modal';
    const name = routed.get(m.id);
    const open = name ? `${name}.open()` : `modal() === ${str(m.id)}`;
    const inner = sections.filter((e) => e.modal === m.id && e.tab === null).map((e) => indentBlock(place(e.section, v), '    '));
    return `<${tag}${m.kind === 'sheet' ? ' position="bottom"' : ''} [open]="${open}" [heading]="texts.modals${prop(camelCase(m.id))}.title" (closed)="${name ? `${name}.close()` : 'modal.set(null)'}">
  @if (${open}) {
${inner.join('\n')}
  }
</${tag}>`;
  });
  members.push(...v.members);
  if (needsHead(model, page)) {
    v.imports.add(pageLogicFile(page), headName(page));
    members.push(`\n  constructor() {\n    ${headName(page)}();\n  }`);
  }
  const { spec } = page;
  const doc = `/**
 * Page ${page.id} — ${page.path}${spec.reference?.figma ? `\n * Design: ${spec.reference.figma}` : ''}${spec.reference?.image ? `\n * Image: specs/${model.name}/modules/${page.module}/pages/${spec.reference.image.replace(/^\.\//, '')}` : ''}
 *
 * The view is yours (this class, its template and ./sections): compose it to match the design. The logic lives in
 * ./${page.name}.logic.gen.ts (regenerated by \`feel-angular build --refresh\`); texts in ../../messages.gen.ts.
 */
`;
  const code = component({ doc, selector: `app-${page.module}-${page.name}-page`, imports: [...v.used], templateUrl: `./${page.name}-page.html`, name: pageComponent(page), body: members.join('\n') });
  files.push(
    seed(v.file, `${v.imports.render()}\n\n${code}`),
    seed(pageTemplate(page), `<section class="flex flex-col gap-6">\n  <h1 class="text-2xl font-semibold">{{ texts.title }}</h1>\n${[...top, ...modals].map((b) => `${indentBlock(b, '  ')}\n`).join('')}</section>\n`)
  );
  return files;
}

/** ¿Tiene la página un formulario que pregunta al salir con cambios (unsaved: confirm)? Su ruta lleva la guarda. */
export const asksBeforeLeaving = (page) => pageSections(page).some(({ section }) => section.type === 'form' && Boolean(section.unsaved));

/** Las librerías que usa la lógica de las páginas: cada una, si alguna la pide. */
function supportFiles(model) {
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  const fields = sections.flatMap((section) => allFields(section.fields));
  const forms = sections.some((s) => s.type === 'form');
  const actions = (s) => [...(s.actions ?? []), ...(s.rowActions ?? []), ...(s.bulkActions ?? [])];
  const lib = (when, file) => (when ? [asset(model, file)] : []);
  return [
    formSchemaFile(model),
    ...model.modules.map((m) => messagesFor(model, m)),
    // FormSection es de common y siempre está: su formulario, también.
    asset(model, FORM_FILE),
    ...(usesConditions(model) ? [conditionsFile(model)] : []),
    ...(sections.some((s) => s.type === 'table' && (s.columns ?? []).some((c) => c.toggleable)) ? [columnsLibFile(model)] : []),
    ...(sections.some((s) => infiniteOf(model, s)) ? [pagingLibFile(model)] : []),
    ...(sections.some((s) => collectionOptions(s).sort) ? [sortLibFile(model)] : []),
    ...lib(sections.some((s) => s.filters?.length), 'src/common/lib/filters.ts'),
    ...lib(sections.some((s) => actions(s).some((a) => a.kind === 'download' && a.operation)), DOWNLOAD_FILE),
    ...lib(fields.some((f) => f.options?.search), DEBOUNCE_FILE),
    ...lib(fields.some((f) => f.widget === 'file' && f.upload?.operation), UPLOAD_FILE),
    ...lib(forms && model.pages.some(asksBeforeLeaving), UNSAVED_FILE)
  ];
}

export function pageFiles(model) {
  const files = supportFiles(model);
  for (const page of model.pages) {
    const { file, hooks } = pageLogic(model, page);
    if (file) files.push(file);
    files.push(...pageViews(model, page, hooks));
  }
  // Un componente custom que comparten dos páginas sale una vez.
  return [...new Map(files.map((f) => [f.path, f])).values()];
}
