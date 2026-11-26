// Datos vivos (D6): la política de datos de una sección son opciones de su query (refetchInterval,
// refetchOnWindowFocus, staleTime); common/lib/realtime.ts escucha un flujo SSE y deja viejas sus lecturas, y
// common/lib/optimistic.ts cambia las filas en caché antes de que responda el servidor (y sabe deshacerlo).

import { liveDataOf } from '@feel-system/feel-core/gen';
import { HEADER, generated } from './render.js';

export const REALTIME_FILE = 'src/common/lib/realtime.ts';
export const OPTIMISTIC_FILE = 'src/common/lib/optimistic.ts';

/** Milisegundos como literal legible: 30_000. */
const msLiteral = (ms) => String(ms).replace(/\B(?=(\d{3})+(?!\d))/g, '_');

/** Las opciones de la query de una sección por su `refresh` y su `cache`, o [] si no declara ninguna. */
export function liveQueryOptions(section) {
  const live = liveDataOf(section);
  if (!live) return [];
  const options = [];
  if (live.every) options.push(`refetchInterval: ${msLiteral(live.every)}`);
  if (live.onFocus) options.push('refetchOnWindowFocus: true');
  if (live.fresh) options.push(`staleTime: ${msLiteral(live.fresh)}`);
  return options;
}

/** La llamada a las queryOptions de una lectura con la política de datos de la sección encima. */
export function withLiveOptions(call, section) {
  const options = liveQueryOptions(section);
  return options.length ? `{ ...${call}, ${options.join(', ')} }` : call;
}

/** Las secciones (también en pestañas y modales) de todas las páginas. */
function allSections(model) {
  const out = [];
  const walk = (sections) => {
    for (const section of sections ?? []) {
      out.push(section);
      for (const tab of section.tabs ?? []) walk(tab.sections);
    }
  };
  for (const page of model.pages) {
    walk(page.spec.sections);
    for (const modal of page.spec.modals ?? []) walk(modal.sections);
  }
  return out;
}

export const usesRealtime = (model) => allSections(model).some((section) => section.realtime?.sse);
export const usesOptimistic = (model) =>
  allSections(model).some((section) => (section.rowActions ?? []).some((action) => action.kind === 'operation' && action.optimistic));

export function realtimeLibFile(model) {
  return generated(
    REALTIME_FILE,
    `${HEADER(model.name)}import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { apiUrl } from './http';

/** One EventSource per stream, shared by the sections that listen to it and closed when the last one leaves. */
const streams = new Map<string, { source: EventSource; users: number }>();

function join(path: string): EventSource {
  const stream = streams.get(path);
  if (stream) {
    stream.users += 1;
    return stream.source;
  }
  // EventSource sends cookies, never an Authorization header: a stream behind a bearer token needs the backend
  // to accept the session cookie (or a token in the URL, added here).
  const source = new EventSource(apiUrl(path), { withCredentials: true });
  streams.set(path, { source, users: 1 });
  return source;
}

function leave(path: string) {
  const stream = streams.get(path);
  if (!stream) return;
  stream.users -= 1;
  if (stream.users === 0) {
    stream.source.close();
    streams.delete(path);
  }
}

/**
 * Server-sent events on \`path\` (relative to the API base URL): each \`event\` marks these queries stale, so the
 * ones on screen fetch again. The event only says that something changed; the data comes from the usual read.
 */
export function useRealtime(path: string, event: string, queryKeys: readonly QueryKey[]): void {
  const queryClient = useQueryClient();
  const keys = useRef(queryKeys);
  useEffect(() => {
    keys.current = queryKeys;
  });
  useEffect(() => {
    // Without EventSource (tests in jsdom, old browsers) the section still shows; it only misses the events.
    if (typeof EventSource === 'undefined') return;
    const source = join(path);
    const onEvent = () => {
      for (const queryKey of keys.current) void queryClient.invalidateQueries({ queryKey });
    };
    source.addEventListener(event, onEvent);
    return () => {
      source.removeEventListener(event, onEvent);
      leave(path);
    };
  }, [path, event, queryClient]);
}
`
  );
}

export function optimisticLibFile(model) {
  return generated(
    OPTIMISTIC_FILE,
    `${HEADER(model.name)}import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { fieldValue, textOf } from './record';

/** A change to the rows of a collection. */
export type RowsChange = (rows: readonly object[]) => object[];

/** The rows of a cached response changed: the whole list, the list at \`items\` of an envelope, or every page. */
function withRows(data: unknown, items: string, change: RowsChange): unknown {
  if (Array.isArray(data)) return items ? data : change(data as object[]);
  if (!data || typeof data !== 'object') return data;
  const record = data as Record<string, unknown>;
  if (Array.isArray(record.pages) && Array.isArray(record.pageParams)) {
    return { ...record, pages: record.pages.map((page: unknown) => withRows(page, items, change)) };
  }
  const rows = items ? record[items] : undefined;
  return Array.isArray(rows) ? { ...record, [items]: change(rows as object[]) } : data;
}

/**
 * Changes the cached rows of every query under \`queryKey\` at once (an optimistic update) and returns how to undo
 * it. Their pending fetches are cancelled first, so a late answer does not overwrite the change.
 */
export async function changeRows(queryClient: QueryClient, queryKey: QueryKey, items: string, change: RowsChange): Promise<() => void> {
  await queryClient.cancelQueries({ queryKey });
  const before = queryClient.getQueriesData({ queryKey });
  queryClient.setQueriesData({ queryKey }, (data: unknown) => withRows(data, items, change));
  return () => {
    for (const [key, data] of before) queryClient.setQueryData(key, data);
  };
}

/** Without the row whose \`field\` is \`id\`. */
export const withoutRow =
  (field: string, id: string): RowsChange =>
  (rows) =>
    rows.filter((row) => textOf(fieldValue(row, field)) !== id);

/** The row whose \`field\` is \`id\`, with these values. */
export const patchRow =
  (field: string, id: string, values: object): RowsChange =>
  (rows) =>
    rows.map((row) => (textOf(fieldValue(row, field)) === id ? { ...row, ...values } : row));
`
  );
}
