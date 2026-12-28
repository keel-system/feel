// La lógica de un layout: las acciones de sus regiones, con sus textos, su destino, el estado de cliente que cuentan o
// cambian y su efecto. Se escribe con la lógica de las secciones (section.js), viendo el layout como una página sin ruta
// cuyas secciones son sus regiones. Cada generador pone el archivo y la vista.

import { camelCase, trackOf } from '../index.js';
import { localizedLiteral } from './i18n.js';
import { codeKeys } from './page.js';
import { sectionLogic } from './section.js';

/** Las regiones de un layout que declaran acciones. */
const actionRegions = (layout) => layout.regions.filter((region) => region.type !== 'outlet' && region.actions?.length);

// Un layout no tiene modales, formulario ni datos: lo que pide uno queda como acción por resolver, con lo que decía.
const OUT_OF_PLACE = new Set(['open', 'submit', 'download']);
const PAGE_ONLY = /"(route|query|item|form)\.|\b(route|query|item|form)\.\w/;

/** Una acción de región tal como la entiende la lógica de una sección: la de otra clase o que lee una página, `custom`. */
function regionAction(action) {
  // Las filas de un submenú son suyas, no de una página.
  const { description, label, reference, menu, ...rest } = action;
  if (!OUT_OF_PLACE.has(action.kind) && !PAGE_ONLY.test(JSON.stringify(rest))) return action;
  return { id: action.id, label, style: action.style, kind: 'custom', description: description ?? `${action.kind} ${action.to ?? action.operation ?? ''} from a layout`.trim() };
}

/** El layout visto como una página: sus regiones con acciones son secciones; no tiene ruta, parámetros ni modales. */
export function layoutPage(layout) {
  const sections = actionRegions(layout).map((region) => ({ id: region.id, type: 'region', description: region.description, reference: region.reference, actions: region.actions.map(regionAction) }));
  return { id: `${layout.scope}/${layout.name}`, name: `${layout.name}-layout`, module: layout.scope === 'app' ? null : layout.scope, path: '/', routeParams: [], queryParams: [], login: false, layout: null, spec: { sections } };
}

export const usedLayouts = (model) => {
  const used = new Set(model.pages.filter((p) => p.layout).map((p) => `${p.layout.scope}/${p.layout.name}`));
  return model.layouts.filter((l) => used.has(`${l.scope}/${l.name}`));
};

/** Los layouts en uso con acciones en sus regiones, como páginas: `{ layout, page }`. */
export const layoutsWithActions = (model) => usedLayouts(model).filter((l) => actionRegions(l).length).map((layout) => ({ layout, page: layoutPage(layout) }));

/** Los textos de las acciones de un layout, por región, en un idioma y con las claves del código. */
function layoutMessages(layout, page, texts) {
  const own = (layout.scope === 'app' ? texts.app : texts.modules[layout.scope]).layouts[layout.name];
  return Object.fromEntries(page.spec.sections.map((region) => [camelCase(region.id), codeKeys(own[region.id], region)]));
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
  return { hooks, texts: localizedLiteral(model, (texts) => layoutMessages(layout, page, texts)) };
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

/** ¿Lleva ya una región, con sus propias acciones, a todo lo que ofrece la navegación de la app? Entonces no se repite (F44). */
export function coversNavigation(model, region) {
  const visible = model.navigation.filter((n) => n.path && !n.path.includes(':'));
  const reached = new Set((region.actions ?? []).filter((a) => a.kind === 'navigate').map((a) => model.page(a.to)?.path));
  return visible.length > 0 && visible.every((n) => reached.has(n.path));
}

/** ¿Bastan enlaces para una región? Un submenú no: se cierra con el teclado. Nada en ella responde en el navegador ni depende de él. */
export const onlyLinks = (region) =>
  region.actions.every((a) => ['navigate', 'link'].includes(a.kind) && !trackOf(a) && !a.badge && !a.total && !a.menu && a.visible === undefined && a.disabled === undefined && !/\bstate\.\w/.test(JSON.stringify(a.params ?? {})));
