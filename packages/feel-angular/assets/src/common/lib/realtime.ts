import { DestroyRef, inject } from '@angular/core';
import { QueryClient, type QueryKey } from '@tanstack/angular-query';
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

function leave(path: string): void {
  const stream = streams.get(path);
  if (!stream) return;
  stream.users -= 1;
  if (stream.users === 0) {
    stream.source.close();
    streams.delete(path);
  }
}

/**
 * Server-sent events on `path` (relative to the API base URL) while the section shows: each `event` marks these
 * queries stale, so the ones on screen fetch again. The event only says that something changed; the data comes from
 * the usual read.
 */
export function listenRealtime(path: string, event: string, queryKeys: readonly QueryKey[]): void {
  // Without EventSource (tests in jsdom, old browsers) the section still shows; it only misses the events.
  if (typeof EventSource === 'undefined') return;
  const queryClient = inject(QueryClient);
  const source = join(path);
  const onEvent = () => {
    for (const queryKey of queryKeys) void queryClient.invalidateQueries({ queryKey });
  };
  source.addEventListener(event, onEvent);
  inject(DestroyRef).onDestroy(() => {
    source.removeEventListener(event, onEvent);
    leave(path);
  });
}
