// Lo que comparten las vistas del visor (preview.js y preview-project.js).

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const pageHash = (module, page) => `#/${module}/${page}`;
export const PROJECT_HASH = '#/proyecto';

/**
 * Una pieza por su nombre en el código (`catalog`), que es el de su carpeta, su archivo o su ancla en el proyecto
 * generado; su título, lo que lee quien usa la app, va detrás y entre comillas. Nunca el título solo.
 */
export const named = (name, title) => `<b class="fp-name">${esc(name)}</b>${title && title !== name ? ` <small class="fp-title">«${esc(title)}»</small>` : ''}`;

/** Las carpetas de un módulo en los proyectos planeados, sin repetir (React y Angular usan la misma). */
export const moduleFolders = (plans, module) => [...new Set((plans ?? []).map((p) => p.modules?.[module]).filter(Boolean))];
