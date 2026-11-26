// Paginación de las colecciones (D4): el scroll infinito lee con useSuspenseInfiniteQuery sobre unas
// infiniteQueryOptions de src/api (`<op>InfiniteQuery`), las mismas en el hook y en el loader de la ruta, y
// common/lib/paging.ts sabe pedir una página y encontrar la siguiente (por número o por cursor).

import { camelCase, paginationOf } from '@feel-system/feel-core/gen';
import { HEADER, generated, str } from './render.js';

export const PAGING_FILE = 'src/common/lib/paging.ts';
export const infiniteQueryName = (op) => `${camelCase(op.operationId)}InfiniteQuery`;

/** Las secciones de una página (también en pestañas y modales). */
function sectionsOf(spec) {
  const out = [];
  const walk = (sections) => {
    for (const section of sections ?? []) {
      out.push(section);
      for (const tab of section.tabs ?? []) walk(tab.sections);
    }
  };
  walk(spec.sections);
  for (const modal of spec.modals ?? []) walk(modal.sections);
  return out;
}

/**
 * La paginación infinita de una sección, o null: solo si su lectura tiene dónde recibir la página (si no, la
 * sección carga una página y deja un TODO).
 */
export function infiniteOf(model, section) {
  const op = section.operation ? model.operations.get(section.operation) : null;
  if (!op || op.kind !== 'query') return null;
  const paging = paginationOf(section, op);
  return paging?.mode === 'infinite' && paging.param ? { op, paging } : null;
}

/** Las operaciones que alguna sección lee página a página. */
export function infiniteOperations(model) {
  const ops = new Map();
  for (const page of model.pages) {
    for (const section of sectionsOf(page.spec)) {
      const infinite = infiniteOf(model, section);
      if (infinite) ops.set(infinite.op.ref, infinite.op);
    }
  }
  return ops;
}

/** El objeto `Paging` de una sección como literal de TypeScript (forma parte de la clave de caché). */
export function pagingLiteral(paging) {
  const parts = [`param: ${str(paging.param)}`, `first: ${paging.cursor ? 'null' : '1'}`];
  if (paging.pageSize) parts.push(`pageSize: ${paging.pageSize}`);
  if (paging.sizeParam && paging.pageSize) parts.push(`sizeParam: ${str(paging.sizeParam)}`);
  if (paging.cursor) parts.push(`next: ${str(paging.cursor.next)}`);
  if (paging.total) parts.push(`total: ${str(paging.total)}`);
  parts.push(`items: ${str(paging.items ?? '')}`);
  return `{ ${parts.join(', ')} }`;
}

export function pagingLibFile(model) {
  return generated(
    PAGING_FILE,
    `${HEADER(model.name)}import { fieldValue } from './record';

/** How a collection read asks for its pages (pagination: infinite). It is part of the cache key. */
export interface Paging {
  /** Query param of the page number, or of the cursor. */
  param: string;
  /** The first page: 1, or no cursor (null). */
  first: number | null;
  /** Rows per page, sent in sizeParam when the contract has one. */
  pageSize?: number;
  sizeParam?: string;
  /** Cursor paging: where the next cursor is in a response. */
  next?: string;
  /** Page numbers: where the page count is in a response. */
  total?: string;
  /** Where the rows are in a response ('' when the response is the list). */
  items: string;
}

/** The params of a read with one page (and its size) in the query. */
export function withPage<P extends { query?: object }>(params: P, paging: Paging, page: number | string | null): P {
  const query: Record<string, unknown> = { ...params.query };
  if (page !== null) query[paging.param] = page;
  if (paging.sizeParam && paging.pageSize) query[paging.sizeParam] = paging.pageSize;
  return { ...params, query };
}

/** The page after the current one, or undefined when the last response was the last page. */
export function nextPage(last: unknown, paging: Paging, current: number | string | null): number | string | undefined {
  const response = last !== null && typeof last === 'object' ? last : {};
  if (paging.next !== undefined) {
    const next = fieldValue(response, paging.next);
    return (typeof next === 'string' && next !== '') || typeof next === 'number' ? next : undefined;
  }
  const page = typeof current === 'number' ? current : 1;
  if (paging.total) return page < Number(fieldValue(response, paging.total)) ? page + 1 : undefined;
  const rows = paging.items ? fieldValue(response, paging.items) : last;
  const count = Array.isArray(rows) ? rows.length : 0;
  return count === 0 || (paging.pageSize !== undefined && count < paging.pageSize) ? undefined : page + 1;
}
`
  );
}
