import { type Signal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, merge } from 'rxjs';

/** Whether the browser has a connection, updated when it is lost or comes back. Call it in an injection context. */
export function injectOnline(): Signal<boolean> {
  const online = signal(navigator.onLine);
  merge(fromEvent(window, 'online'), fromEvent(window, 'offline'))
    .pipe(takeUntilDestroyed())
    .subscribe(() => online.set(navigator.onLine));
  return online.asReadonly();
}
