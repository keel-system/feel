// Lo que comparten las vistas del visor (preview.js y preview-project.js).

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const pageHash = (module, page) => `#/${module}/${page}`;
export const PROJECT_HASH = '#/proyecto';
