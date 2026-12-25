// Documento y migas (D5): qué páginas llevan cabecera y el texto de cada miga.

import { breadcrumbOf } from '../index.js';
import { I18N_FILE, multiLocale } from './i18n.js';
import { relativeImport, str } from './render.js';

/** `import { localized } …` si la app ofrece varios idiomas (los textos de abajo son `localized({ … })`). */
export const localizedImport = (model, file) => (multiLocale(model) ? `\nimport { localized } from ${str(relativeImport(file, I18N_FILE))};` : '');

/** El texto de la miga de una página en un idioma: su breadcrumb, si no su título (como breadcrumbOf). */
export function crumbLabel(page, texts) {
  const own = texts.modules[page.module].pages[page.name];
  const raw = page.spec.breadcrumb;
  if (typeof raw === 'string' || raw?.label) return own.breadcrumb;
  return page.spec.title ? own.title : breadcrumbOf(page.spec).label;
}

/** ¿Lleva la página un hook de cabecera? Si la app tiene plantilla de título, o la página título propio o miga con valor. */
export const needsHead = (model, page) => Boolean(model.document || page.spec.document?.title || breadcrumbOf(page.spec).from);

/** ¿Pinta migas el layout de alguna página? */
export function usesBreadcrumbs(model) {
  return model.layouts.some((layout) => layout.regions.some((r) => r.type === 'breadcrumbs'));
}
