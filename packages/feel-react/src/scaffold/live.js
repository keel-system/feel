// Datos vivos (D6): la política de datos de una sección son opciones de su query (refetchInterval,
// refetchOnWindowFocus, staleTime); common/lib/realtime.ts escucha un flujo SSE y deja viejas sus lecturas, y
// common/lib/optimistic.ts cambia las filas en caché antes de que responda el servidor (y sabe deshacerlo).

import { generated, HEADER } from './render.js';
import { optimisticLibFile as emitOptimistic, REALTIME_FILE } from '@feel-system/feel-core/gen/code';
export { OPTIMISTIC_FILE, REALTIME_FILE, liveQueryOptions, usesOptimistic, usesRealtime, withLiveOptions } from '@feel-system/feel-core/gen/code';

export const optimisticLibFile = (model) => emitOptimistic(model, { queryModule: '@tanstack/react-query' });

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
