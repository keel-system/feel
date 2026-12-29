// Textos visibles del diseño (D7): un árbol neutral con claves del spec (ids de módulos, páginas, secciones,
// campos y acciones) y los textos del idioma por defecto. Es la fuente de `feel i18n extract`, de la
// validación de las traducciones (`specs/<app>/i18n/<locale>.yaml` tienen su misma forma) y de los catálogos
// de mensajes de cada generador, que lo traducen con `localizeTexts` y le dan la forma de su código.
//
//   app:      { title, document?, errors?: { unauthorized|forbidden|server: { toast }, offline: { banner|toast } }, layouts? }
//   modules:  { <módulo>: { title, navigation?, layouts?, pages: { <página>: { title, document?, breadcrumb?,
//               sections: { <sección>: … }, modals?: { <modal>: { title } } } } } }
//
// Las secciones van planas por página (las de pestañas y modales también: sus ids no se repiten).

import { confirmTexts, errorTexts, unsavedOf } from './errors.js';
import { kebabCase, words } from './naming.js';

/** Texto de un identificador cuando el diseño no da uno: product-list → «Product list». */
export function humanize(name) {
  const text = words(name).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Clave de cada acción de una lista, en orden: su `id` o la que se deduce de su clase y destino
 * (`delete-product`, `go-product-detail`, `open-quick-create`, `submit`, `sign-out`, `download-export-products`,
 * `add-cart-items`).
 */
export function actionTextKeys(actions) {
  const used = new Set();
  return (actions ?? []).map((action, index) => {
    const op = action.operation ? kebabCase(action.operation.split('.')[1]) : null;
    let key =
      (action.id && kebabCase(action.id)) ||
      (action.kind === 'operation' && op) ||
      (action.kind === 'navigate' && action.to && kebabCase(`go-${action.to.split('/').pop()}`)) ||
      (action.kind === 'open' && action.to && kebabCase(`open-${action.to}`)) ||
      (action.kind === 'submit' && 'submit') ||
      (action.kind === 'signOut' && 'sign-out') ||
      (action.kind === 'download' && op && `download-${op}`) ||
      (['set', 'add', 'remove'].includes(action.kind) && /^state\./.test(action.to ?? '') && kebabCase(`${action.kind}-${action.to.slice(6).replace(/\./g, '-')}`)) ||
      `${action.kind}-${index + 1}`;
    while (used.has(key)) key = `${key}-${index + 1}`;
    used.add(key);
    return key;
  });
}

function outcomeTexts(on) {
  const pick = (outcome) => {
    if (!outcome) return null;
    const out = {};
    if (outcome.toast) out.toast = outcome.toast;
    if (outcome.alert) out.alert = outcome.alert;
    return Object.keys(out).length ? out : null;
  };
  const out = {};
  const success = pick(on?.success);
  const error = pick(on?.error);
  if (success) out.success = success;
  if (error) out.error = error;
  return out;
}

function actionTexts(actions) {
  const keys = actionTextKeys(actions);
  return Object.fromEntries(
    actions.map((action, i) => [keys[i], { label: action.label, ...(action.confirm ? { confirm: confirmTexts(action) } : {}), ...outcomeTexts(action.on) }])
  );
}

function fieldTexts(fields, { display = false } = {}) {
  return Object.fromEntries(
    fields.map((field) => {
      const out = { label: field.label ?? humanize(field.name) };
      if (!display && field.placeholder) out.placeholder = field.placeholder;
      if (field.help) out.help = field.help;
      if (Array.isArray(field.options)) out.options = Object.fromEntries(field.options.map((o) => [String(o.value), o.label]));
      if (field.fields?.length) out.fields = fieldTexts(field.fields, { display });
      return [field.name, out];
    })
  );
}

/** El texto de la segunda línea de una pestaña: el fijo o, si es un dato, el que lo envuelve (`{value}`). */
export const tabDetailText = (detail) => (typeof detail === 'string' ? detail : (detail.text ?? '{value}'));

/** Los textos de una sección: título, columnas, campos, filtros, pestañas, pasos, acciones y sus resultados. */
export function sectionTexts(section) {
  const out = {};
  if (section.title) out.title = section.title;
  if (section.type === 'chart') out.label = section.title ?? humanize(section.id);
  if (section.content) out.content = section.content;
  if (section.empty) out.empty = section.empty;
  if (section.columns?.length) out.columns = Object.fromEntries(section.columns.map((c) => [c.field, c.label ?? humanize(c.field)]));
  if (section.fields?.length) out.fields = fieldTexts(section.fields, { display: section.type !== 'form' });
  if (section.filters?.length) out.filters = fieldTexts(section.filters);
  if (section.search?.label || section.search?.placeholder) {
    out.search = Object.fromEntries(['label', 'placeholder'].filter((k) => section.search[k]).map((k) => [k, section.search[k]]));
  }
  if (section.tabs?.length) out.tabs = Object.fromEntries(section.tabs.map((t) => [t.id, t.label]));
  // La segunda línea de las pestañas que la tienen (DSL 0.3): aparte, para no cambiar la forma de `tabs`.
  if (section.tabs?.some((t) => t.detail)) out.tabDetails = Object.fromEntries(section.tabs.filter((t) => t.detail).map((t) => [t.id, tabDetailText(t.detail)]));
  if (section.steps?.length) out.steps = Object.fromEntries(section.steps.map((s) => [s.id, s.title]));
  if (section.actions?.length) out.actions = actionTexts(section.actions);
  if (section.rowActions?.length) out.rowActions = actionTexts(section.rowActions);
  if (section.bulkActions?.length) out.bulkActions = actionTexts(section.bulkActions);
  if (section.type === 'form') Object.assign(out, { on: outcomeTexts(section.on) });
  // Lo que pregunta al salir con cambios, si el diseño lo declara (DSL 0.3); si no, el texto general de la app.
  const unsaved = unsavedOf(section);
  if (unsaved?.own) out.unsaved = confirmTexts({ confirm: section.unsaved });
  // Textos sueltos de la sección (DSL 0.3): los que no son de ningún campo, columna ni acción.
  if (section.texts && typeof section.texts === 'object') out.texts = { ...section.texts };
  return out;
}

/** Las secciones de una página en orden: las de primer nivel, las de sus pestañas y las de sus modales. */
function pageSectionList(spec) {
  const out = [];
  const walk = (sections) => {
    for (const section of sections ?? []) {
      if (!section || typeof section !== 'object') continue;
      out.push(section);
      for (const tab of section.tabs ?? []) walk(tab.sections);
    }
  };
  walk(spec?.sections);
  for (const modal of spec?.modals ?? []) walk(modal?.sections);
  return out;
}

/** Los textos de una página (su spec ya expandido, con los fragmentos dentro). */
export function pageTexts(name, spec) {
  const out = { title: spec.title ?? humanize(name) };
  if (spec.document?.title) out.document = spec.document.title;
  const crumb = typeof spec.breadcrumb === 'string' ? spec.breadcrumb : spec.breadcrumb?.label;
  if (crumb) out.breadcrumb = crumb;
  out.sections = Object.fromEntries(pageSectionList(spec).filter((s) => s.id).map((s) => [s.id, sectionTexts(s)]));
  const modals = (spec.modals ?? []).filter((m) => m?.id);
  if (modals.length) out.modals = Object.fromEntries(modals.map((m) => [m.id, { title: m.title ?? humanize(m.id) }]));
  return out;
}

/** Los textos de los layouts, por layout y región: los de sus acciones y los sueltos; null si ninguno los tiene. */
function layoutTexts(layouts) {
  const out = {};
  for (const layout of layouts ?? []) {
    const regions = (layout.data?.regions ?? []).filter((r) => r?.id && r.type !== 'outlet' && (r.actions?.length || r.texts));
    if (regions.length) out[layout.name] = Object.fromEntries(regions.map((r) => [r.id, { ...(r.actions?.length ? { actions: actionTexts(r.actions) } : {}), ...(r.texts ? { texts: { ...r.texts } } : {}) }]));
  }
  return Object.keys(out).length ? out : null;
}

/**
 * El árbol de textos de una app en su idioma por defecto. `app` es la app cargada (`loadApp`): su manifiesto y
 * sus módulos con sus páginas; lo que no se pudo leer no aporta textos.
 */
export function appTexts(app) {
  const manifest = app.manifest?.data ?? {};
  const out = { app: { title: manifest.app?.title ?? app.name } };
  if (manifest.document?.title) out.app.document = manifest.document.title;
  const errors = errorTexts(manifest.errors);
  if (errors) out.app.errors = errors;
  const layouts = layoutTexts(app.layouts);
  if (layouts) out.app.layouts = layouts;
  out.modules = Object.fromEntries(
    (app.modules ?? [])
      .filter((m) => m.data)
      .map((m) => {
        const module = { title: m.data.title ?? humanize(m.name) };
        if (m.data.navigation?.label) module.navigation = m.data.navigation.label;
        const layouts = layoutTexts(m.layouts);
        if (layouts) module.layouts = layouts;
        module.pages = Object.fromEntries(m.pages.filter((p) => p.data).map((p) => [p.name, pageTexts(p.name, p.data)]));
        return [m.name, module];
      })
  );
  return out;
}

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const filled = (value) => typeof value === 'string' && value.trim() !== '';

/** El árbol en otro idioma: cada texto, el de la traducción si la tiene; si no, el del idioma por defecto. */
export function localizeTexts(texts, translation) {
  if (!isMap(translation)) return texts;
  return Object.fromEntries(
    Object.entries(texts).map(([key, value]) => {
      if (isMap(value)) return [key, localizeTexts(value, translation[key])];
      return [key, filled(translation[key]) ? translation[key] : value];
    })
  );
}

/** Los marcadores de una plantilla: «Editar {item.name}» → ['item.name']. */
export const placeholders = (text) => [...String(text).matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim());

/**
 * Lo que le falta y le sobra a una traducción frente al árbol (rutas `modules.catalog.pages.…`): `missing`, textos
 * sin traducir; `extra`, claves que el diseño ya no tiene (o un texto donde va un grupo); `placeholders`, textos que
 * usan un marcador que su original no tiene.
 */
export function translationGaps(texts, translation) {
  const gaps = { missing: [], extra: [], placeholders: [] };
  const walk = (source, target, at) => {
    for (const [key, value] of Object.entries(source)) {
      const here = [...at, key];
      const other = isMap(target) ? target[key] : undefined;
      if (isMap(value)) walk(value, other, here);
      else if (!filled(other)) gaps.missing.push(here.join('.'));
      else {
        const known = new Set(placeholders(value));
        if (placeholders(other).some((p) => !known.has(p))) gaps.placeholders.push(here.join('.'));
      }
    }
    if (!isMap(target)) return;
    for (const key of Object.keys(target)) {
      if (!(key in source) || (isMap(source[key]) && target[key] !== null && !isMap(target[key]))) gaps.extra.push([...at, key].join('.'));
    }
  };
  walk(texts, translation, []);
  return gaps;
}

/**
 * La traducción con la forma del árbol, para `feel i18n extract`: lo traducido se queda, lo que falta es null
 * (y se anota con su original) y lo que el diseño ya no tiene se va.
 */
export function mergeTranslation(texts, translation) {
  return Object.fromEntries(
    Object.entries(texts).map(([key, value]) => {
      const other = isMap(translation) ? translation[key] : undefined;
      if (isMap(value)) return [key, mergeTranslation(value, other)];
      return [key, filled(other) ? other : null];
    })
  );
}

/** ¿Hay en algún sitio del spec un valor con `format: currency`? (columnas, campos, indicadores). */
export function usesCurrency(app) {
  const visit = (value) => {
    if (Array.isArray(value)) return value.some(visit);
    if (!isMap(value)) return false;
    if (value.format === 'currency') return true;
    return Object.values(value).some(visit);
  };
  return (app.modules ?? []).some((m) => m.pages.some((p) => p.data && visit(p.data)));
}
