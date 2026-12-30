// Inventario de los `TODO(feel)` de un proyecto generado: dónde el generador no pudo deducir algo del spec y se lo
// deja al agente. Cada TODO cae en un TIPO estable (la tabla KINDS, una fila por cada sitio del generador que los
// emite), así una sonda puede fijar qué tipos espera y la matriz de cobertura dice qué sitios no ejercita nadie.
// Lo usan el plan del proyecto (plan.js), las redes de cada generador (--report) y su cobertura.
import fs from 'node:fs';
import path from 'node:path';

/**
 * Tipos de TODO, en orden de prueba: el primero que casa gana. `match` se aplica al texto que sigue a `TODO(feel)`;
 * `where`, al sitio del generador que lo emite (para quien vaya a arreglarlo).
 */
export const KINDS = [
  { id: 'auth-operation-args', where: 'auth.js', match: /needs path params or a body the session cannot give/ },
  { id: 'i18n-untranslated', where: 'i18n.js', match: /^translate the texts of/ },
  { id: 'region-notifications', where: 'layouts.js', match: /notifications, with nothing to show/ },
  { id: 'region-custom', where: 'layouts.js', match: /^region "/ },
  { id: 'unresolved-args', where: 'pages.js (operationArgs, targets)', match: /^resolve / },
  { id: 'action-is-read', where: 'pages.js (acciones)', match: /is a read: run it from the view/ },
  { id: 'action-needs', where: 'pages.js (acciones)', match: /^no operation yet \(needs\): wire it when/ },
  { id: 'optimistic', where: 'pages.js (optimisticChange)', match: /^optimistic:/ },
  { id: 'client-state', where: 'pages.js (acciones set/add/remove)', match: /^(to: |key: |remove en |no client state)/ },
  { id: 'download-needs', where: 'pages.js (descargas)', match: /wire the download/ },
  { id: 'upload-path-params', where: 'pages.js (subidas)', match: /takes path params: upload it from the view/ },
  { id: 'options-not-query', where: 'pages.js (opciones de select)', match: /^options from / },
  { id: 'options-no-collection', where: 'pages.js (opciones de select)', match: /returns no collection\s*$/ },
  { id: 'rows-no-collection', where: 'pages.js (lecturas)', match: /returns no collection in its example/ },
  { id: 'record-not-single', where: 'pages.js (lecturas)', match: /does not return one record/ },
  { id: 'rows-no-operation', where: 'pages.js (lecturas)', match: /the rows come from the agent/ },
  { id: 'record-no-operation', where: 'pages.js (lecturas)', match: /the record comes from the agent/ },
  { id: 'points-no-operation', where: 'pages.js (lecturas)', match: /the points come from the agent/ },
  { id: 'sort-no-param', where: 'pages.js (orden)', match: /takes no sort param/ },
  { id: 'search-no-param', where: 'pages.js (búsqueda)', match: /query param: filter the rows here/ },
  { id: 'page-no-param', where: 'pages.js (paginación)', match: /takes no page param/ },
  { id: 'page-no-count', where: 'pages.js (paginación)', match: /returns no page count/ },
  { id: 'chart-fields', where: 'pages.js (gráficas)', match: /a chart needs two fields/ },
  { id: 'body-required', where: 'pages.js (envío de formularios)', match: /^the contract requires .* and the form does not always send/ },
  { id: 'form-no-submit', where: 'pages.js (formularios)', match: /send the values when its contract arrives/ },
  { id: 'button-style', where: 'pages.js (botones)', match: /is no variant of Button/ },
  { id: 'section-notes', where: 'pages.js (notas de una sección)', match: /^build what the notes of this section say/ },
  { id: 'custom-section', where: 'pages.js (sección custom)', match: /^build it from common components/ },
  // Los botones sin cablear llevan solo el nombre de la operación, `needs` o `download`; los `kind: custom`, su
  // descripción (texto libre): por eso van los últimos, y el contexto (`() => undefined`) decide.
  { id: 'button-unwired', where: 'pages.js (botones)', match: /^(needs|download|[\w-]+\.[\w-]+)$/ },
  { id: 'custom-action', where: 'pages.js (acciones custom)', match: /.*/, context: /=>\s*undefined\s*\/\*\s*TODO\(feel\)|TODO\(feel\): custom action/ }
];

/**
 * Lo que las `notes` de una sección piden a su vista (una miniatura que cambia la foto): el generador solo sabe pintar lo declarado, y
 * sin esto se perdía sin aviso (F111). Una sección custom ya las lleva en su comentario.
 */
export function notesTodo(section) {
  if (!section.notes) return '';
  const lines = section.notes.trim().split('\n').map((line) => `// ${line.trim()}`.trimEnd());
  return `// TODO(feel): build what the notes of this section say and its view does not do yet, then remove this comment:\n${lines.join('\n')}\n`;
}

const TODO = /TODO\(feel\):?\s*(.*?)\s*(?:\*\/\s*\}?|\*\/.*|-->.*|['"`]\)+.*)?$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-accept', 'test-results', '.git', 'vendor']);

/** El tipo de un TODO por su texto y la línea donde está; `other` si ningún sitio conocido lo emite así. */
export function todoKind(text, line = '') {
  for (const kind of KINDS) {
    if (kind.context && !kind.context.test(line)) continue;
    if (kind.match.test(text)) return kind.id;
  }
  return 'other';
}

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* files(path.join(dir, entry.name));
    } else yield path.join(dir, entry.name);
  }
}

/** Los `TODO(feel)` de un archivo: `[{ file, line, kind, text }]`. */
export function todosOf(file, content) {
  return content.split(/\r?\n/).flatMap((line, index) => {
    if (!line.includes('TODO(feel)')) return [];
    const text = TODO.exec(line)?.[1] ?? '';
    return [{ file, line: index + 1, kind: todoKind(text, line), text }];
  });
}

/** El orden estable de un inventario. */
export const byPlace = (a, b) => a.file.localeCompare(b.file) || a.line - b.line;

/**
 * Los `TODO(feel)` de `src/` de un proyecto: `{ total, byKind: { <tipo>: n }, items: [{ file, line, kind, text }] }`,
 * con rutas relativas al proyecto y en orden estable.
 */
export function todoInventory(projectDir) {
  const src = path.join(projectDir, 'src');
  const items = [];
  if (fs.existsSync(src)) {
    for (const file of files(src)) {
      const content = fs.readFileSync(file, 'utf8');
      // Cualquier texto, sin lista de extensiones (cada pila tiene las suyas); un byte nulo delata una imagen o una fuente.
      if (!content.includes('\0')) items.push(...todosOf(path.relative(projectDir, file).split(path.sep).join('/'), content));
    }
  }
  items.sort(byPlace);
  const byKind = {};
  for (const item of items) byKind[item.kind] = (byKind[item.kind] ?? 0) + 1;
  return { total: items.length, byKind: Object.fromEntries(Object.entries(byKind).sort(([a], [b]) => a.localeCompare(b))), items };
}
