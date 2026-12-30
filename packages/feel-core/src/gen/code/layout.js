// La lógica de un layout: las acciones de sus regiones, con sus textos, su destino, el estado de cliente que cuentan o
// cambian y su efecto. Se escribe con la lógica de las secciones (section.js), viendo el layout como una página sin ruta
// cuyas secciones son sus regiones. Cada generador pone el archivo y la vista.

import { camelCase, trackOf } from '../index.js';
import { localizedLiteral, submenuName } from './i18n.js';
import { actionKeys, codeKeys } from './page.js';
import { sectionLogic } from './section.js';

/** ¿Hay sesión en la app: `auth`, o una página que pide haber entrado? Sin ella, la cabecera no lleva «Cerrar sesión». */
export const hasSession = (model) => Boolean(model.auth) || model.modules.some((m) => m.access === 'authenticated') || model.pages.some((p) => p.access === 'authenticated');

/** ¿Declara la región algo que pintar: acciones o textos sueltos (DSL 0.3)? */
export const regionSpeaks = (region) => region.type !== 'outlet' && Boolean(region.actions?.length || region.texts);

const speakingRegions = (layout) => layout.regions.filter(regionSpeaks);

// Un layout no tiene modales, formulario ni datos: lo que pide uno queda como acción por resolver, con lo que decía.
const OUT_OF_PLACE = new Set(['open', 'submit', 'download']);
const PAGE_ONLY = /"(route|query|item|form)\.|\b(route|query|item|form)\.\w/;

/** La región que abre una acción `open` de un layout (DSL 0.3), o null. */
const openedRegion = (layout, action) => (action.kind === 'open' ? (layout.regions.find((r) => r.id === action.to) ?? null) : null);

/** Una acción de región tal como la entiende la lógica de una sección: la de otra clase o que lee una página, `custom`. */
function regionAction(layout, action) {
  const opened = openedRegion(layout, action);
  // Abre un panel con el propio navegador (popover): no tiene lógica, solo su etiqueta y a quién abre.
  if (opened) return { id: action.id, label: action.label, style: action.style, kind: 'custom', description: '', panel: { id: panelId(opened), below: opened.collapse && !opened.collapse.into ? opened.collapse.below : null } };
  // Las filas de un submenú son suyas, no de una página.
  const { description, label, reference, menu, ...rest } = action;
  if (!OUT_OF_PLACE.has(action.kind) && !PAGE_ONLY.test(JSON.stringify(rest))) return action;
  return { id: action.id, label, style: action.style, kind: 'custom', description: description ?? `${action.kind} ${action.to ?? action.operation ?? ''} from a layout`.trim() };
}

/** El layout visto como una página: sus regiones con acciones o textos son secciones; no tiene ruta, parámetros ni modales. */
export function layoutPage(layout) {
  const sections = speakingRegions(layout).map((region) => ({ id: region.id, type: 'region', description: region.description, reference: region.reference, actions: (region.actions ?? []).map((action) => regionAction(layout, action)), ...(region.texts ? { texts: region.texts } : {}), ...(region.collapse ? { collapse: region.collapse } : {}) }));
  return { id: `${layout.scope}/${layout.name}`, name: `${layout.name}-layout`, module: layout.scope === 'app' ? null : layout.scope, path: '/', routeParams: [], queryParams: [], login: false, layout: null, spec: { sections } };
}

export const usedLayouts = (model) => {
  const used = new Set(model.pages.filter((p) => p.layout).map((p) => `${p.layout.scope}/${p.layout.name}`));
  return model.layouts.filter((l) => used.has(`${l.scope}/${l.name}`));
};

/** Los layouts en uso con acciones o textos en sus regiones, como páginas: `{ layout, page }`. */
export const layoutsWithActions = (model) => usedLayouts(model).filter((l) => speakingRegions(l).length).map((layout) => ({ layout, page: layoutPage(layout) }));

/** Los textos de un layout, por región, en un idioma y con las claves del código. */
function layoutMessages(layout, page, texts, locale) {
  const own = (layout.scope === 'app' ? texts.app : texts.modules[layout.scope]).layouts[layout.name];
  return Object.fromEntries(
    page.spec.sections.map((region) => {
      const spoken = codeKeys(own[region.id], region);
      const keys = actionKeys(region.actions);
      region.actions.forEach((action, i) => {
        if (action.menu) spoken.actions[keys[i]] = { ...spoken.actions[keys[i]], submenu: submenuName(locale, spoken.actions[keys[i]].label) };
      });
      return [camelCase(region.id), spoken];
    })
  );
}

/**
 * La lógica de las regiones de un layout: `{ hooks, texts }`. `hooks` son los de `sectionLogic` y `texts`, el literal con sus
 * textos en cada idioma (los declara el archivo como `texts`).
 */
export function layoutLogic(ctx, layout, imports) {
  const { page, model } = ctx;
  const hooks = page.spec.sections.map((section) => {
    const entry = { section, modal: null, tab: null };
    return { entry, ...sectionLogic(ctx, entry, imports) };
  });
  return { hooks, texts: localizedLiteral(model, (texts, locale) => layoutMessages(layout, page, texts, locale)) };
}

/**
 * Lo que declara el archivo de un layout con submenús, null si no tiene: uno abierto se cierra con Escape o al pulsar fuera, y no se sale
 * de la ventana aunque la cabecera se parta en filas (F59).
 * Es del navegador y no de una librería: vale para todo `details.dropdown`, lo componga quien lo componga (F51).
 */
export const menuDismissal = (page) =>
  page.spec.sections.some((region) => region.actions.some((a) => a.menu))
    ? `/** An open submenu (\`details.dropdown\`) closes with Escape or a press outside it, and is moved in when it would leave the window. */
if (typeof document !== 'undefined') {
  const closeMenus = (pressed: EventTarget | null) => {
    document.querySelectorAll<HTMLDetailsElement>('details.dropdown[open]').forEach((menu) => {
      if (pressed instanceof Node && menu.contains(pressed)) return;
      if (menu.contains(document.activeElement)) menu.querySelector('summary')?.focus();
      menu.open = false;
    });
  };
  document.addEventListener('pointerdown', (event) => closeMenus(event.target));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenus(null);
  });
  document.addEventListener(
    'toggle',
    ({ target }) => {
      if (!(target instanceof HTMLDetailsElement) || !target.open || !target.matches('.dropdown')) return;
      const panel = target.querySelector<HTMLElement>('.dropdown-content');
      if (!panel) return;
      panel.style.transform = '';
      // From its center: while it opens it is drawn smaller.
      const { left, width } = panel.getBoundingClientRect();
      const start = left + width / 2 - panel.offsetWidth / 2;
      const room = document.documentElement.clientWidth - panel.offsetWidth;
      const shift = Math.max(0, Math.min(start, room)) - start;
      if (Math.abs(shift) >= 1) panel.style.transform = \`translateX(\${Math.round(shift)}px)\`;
    },
    true, // a toggle does not bubble
  );
}`
    : null;

/** El id del panel de una región. */
export const panelId = (region) => `${region.id}-panel`;

const BREAKPOINTS = { 640: 'sm', 768: 'md', 1024: 'lg', 1280: 'xl' };
const PANEL = 'inset-x-0 top-16 bottom-auto m-0 hidden max-h-screen w-full max-w-none flex-col gap-2 overflow-y-auto border-0 bg-base-100 p-4 text-base-content shadow-lg open:flex';

/**
 * Las clases de un panel (`popover`): cerrado no se ve; abierto, bajo la cabecera. Con `below`, desde ese ancho deja de serlo
 * y se ve en su sitio: en fila (`row`) o como columna lateral (`aside`).
 */
export function panelClasses(below = null, shape = 'row') {
  if (!below) return PANEL;
  const at = BREAKPOINTS[below];
  const wide = {
    row: 'static flex h-auto w-auto flex-row flex-wrap items-center overflow-visible bg-transparent p-0 text-inherit shadow-none',
    aside: 'static block h-auto max-h-none w-64 shrink-0 bg-base-200 p-0 shadow-none'
  }[shape];
  // Un submenú se despliega dentro del panel, no por encima: el panel recorta lo que se sale.
  return `${PANEL} ${wide.split(' ').map((c) => `${at}:${c}`).join(' ')}${shape === 'row' ? ` max-${at}:[&_.dropdown-content]:static` : ''}`;
}

/** Las clases de lo que solo se ve plegado (`narrow`) o sin plegar (`wide`). */
export const narrowOnly = (below) => `${BREAKPOINTS[below]}:hidden`;
export const wideOnly = (below, display) => `hidden ${BREAKPOINTS[below]}:${display}`;

/**
 * Qué es una región de cara a los paneles: `{ kind, below }` o null. `region`: ella entera es el panel (siempre, o por debajo de
 * `below`); `navigation`: lo es la navegación que pinta; `actions`: lo son sus acciones, menos las de `keep`.
 */
export function panelOf(model, layout, region) {
  const { collapse } = region;
  if (!collapse) return layout.regions.some((r) => (r.actions ?? []).some((a) => openedRegion(layout, a) === region)) ? { kind: 'region', below: null } : null;
  if (region.type === 'sidebar') return { kind: 'region', below: collapse.below };
  if (!collapse.into && listsNavigation(model, layout, region)) return { kind: 'navigation', below: collapse.below };
  return region.actions?.length ? { kind: 'actions', below: collapse.below } : null;
}

/** ¿Pinta una región la navegación de los módulos? La que la declara y una cabecera, si nadie más la enseña. */
export function listsNavigation(model, layout, region) {
  if (region.source === 'navigation') return true;
  const shown = layout.regions.some((r) => (r.type === 'sidebar' && r.source === 'navigation') || (r.type === 'header' && coversNavigation(model, r)));
  return region.type === 'header' && !region.source && !shown;
}

/**
 * Cómo se reparten las acciones de una región que se pliega: `{ before, folded, after }`, listas de acciones (lo que queda a la
 * vista antes y después de lo plegado). null si no se pliegan.
 */
export function foldedActions(model, layout, region) {
  const own = layout.regions.find((r) => r.id === region.id);
  if (panelOf(model, layout, own)?.kind !== 'actions') return null;
  const inMenu = new Set(region.actions.flatMap((a) => (Array.isArray(a.menu) ? a.menu : [])));
  const loose = region.actions.filter((a) => !inMenu.has(a.id));
  const kept = (a) => Boolean(a.panel) || (own.collapse.keep ?? []).includes(a.id);
  const first = loose.findIndex((a) => !kept(a));
  if (first < 0) return null;
  return { below: own.collapse.below, into: own.collapse.into ?? null, before: loose.slice(0, first), folded: loose.filter((a) => !kept(a)), after: loose.slice(first).filter(kept) };
}

/**
 * Lo que declara el archivo de un layout con paneles, null si no tiene. Abrir, cerrar con Escape y cerrar al pulsar fuera lo hace
 * el navegador (`popover`); esto lo cierra al seguir un enlace suyo, que en una SPA no cambia de documento, y al ensanchar la ventana.
 */
export function panelDismissal(page) {
  if (!page.spec.sections.some((region) => region.actions.some((a) => a.panel))) return null;
  const widths = [...new Set(page.spec.sections.flatMap((region) => region.actions.flatMap((a) => a.panel?.below ?? [])).concat(page.spec.sections.flatMap((region) => region.collapse?.below ?? [])))].sort((a, b) => a - b);
  return `/** An open panel (\`popover\`) of the layout closes when one of its links or its search is followed${widths.length ? ', and when the window grows past the width it folds under' : ''}. */
if (typeof document !== 'undefined') {
  const closePanels = () => document.querySelectorAll<HTMLElement>('[popover]:popover-open').forEach((panel) => panel.hidePopover());
  document.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest('a')?.closest('[popover]')) closePanels();
  });
  document.addEventListener('submit', ({ target }) => {
    if (target instanceof Element && target.closest('[popover]')) closePanels();
  });${widths.map((w) => `\n  window.matchMedia?.('(min-width: ${w}px)').addEventListener('change', closePanels);`).join('')}
}`;
}

/** ¿Lleva ya una región, con sus propias acciones, a todo lo que ofrece la navegación de la app? Entonces no se repite (F44). */
export function coversNavigation(model, region) {
  const visible = model.navigation.filter((n) => n.path && !n.path.includes(':'));
  const reached = new Set((region.actions ?? []).filter((a) => a.kind === 'navigate').map((a) => model.page(a.to)?.path));
  return visible.length > 0 && visible.every((n) => reached.has(n.path));
}

/** ¿Bastan enlaces para una región? Un submenú no: se cierra con el teclado. Nada en ella responde en el navegador ni depende de él. */
export const onlyLinks = (region) =>
  (region.actions ?? []).every((a) => ['navigate', 'link'].includes(a.kind) && !trackOf(a) && !a.badge && !a.total && !a.menu && a.visible === undefined && a.disabled === undefined && !/\bstate\.\w/.test(JSON.stringify(a.params ?? {})));

/** Los atributos del `nav` de una cabecera: un panel por debajo de `collapse.below` (`attr`: cómo se llama la clase en el dialecto). */
export function navAttrs(nav, region, attr) {
  const panel = panelOf(nav.model, nav.layout, region);
  return panel?.kind === 'navigation' ? `id="${panelId(region)}" popover="auto" ${attr}="${panelClasses(panel.below)}"` : `${attr}="flex-none"`;
}
