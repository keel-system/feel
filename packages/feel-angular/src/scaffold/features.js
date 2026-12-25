// Feature flags y analítica (D10). `features.gen.ts` es de feel-core; aquí, `analytics.gen.ts`: el CustomEvent
// `feel:track` en window (lo que prueba la aceptación) y `sendEvent` de `analytics.ts`, que es del agente. La página
// registra el suyo al entrar (data.enter de su ruta), la sección al verse (trackWhenShown) y la acción al pulsarla.

import { TRACK_EVENT, trackOf } from '@feel-system/feel-core/gen';
import { generated, HEADER, str } from './render.js';
import { ANALYTICS_GEN_FILE, analyticsAdapter, featuresLib as emitFeatures, trackedNodes, usesFeatures, usesTracking } from '@feel-system/feel-core/gen/code';
export { ANALYTICS_GEN_FILE, FEATURES_FILE, featureCode, trackCall, usesFeatures, usesTracking } from '@feel-system/feel-core/gen/code';

function analyticsLib(model) {
  const events = [...new Set(trackedNodes(model).map((node) => trackOf(node).event))].sort();
  return generated(
    ANALYTICS_GEN_FILE,
    `${HEADER(model.name)}import { effect, untracked } from '@angular/core';
import { sendEvent } from './analytics';

/** The events of the spec (track). */
export type TrackEvent = ${events.map(str).join(' | ')};

export type TrackProps = Readonly<Record<string, unknown>>;

/**
 * Records an event: a ${TRACK_EVENT} CustomEvent on window ({ event, props }: tests and devtools listen to it) and
 * the project's provider (analytics.ts). Analytics never breaks the app.
 */
export function track(event: TrackEvent, props: TrackProps = {}): void {
  globalThis.dispatchEvent?.(new CustomEvent(${str(TRACK_EVENT)}, { detail: { event, props } }));
  try {
    sendEvent(event, props);
  } catch {
    // A failing provider loses the event, not the page.
  }
}

/** Records an event once, when the section that calls it shows: as soon as \`props\` gives its values (null: not yet). */
export function trackWhenShown(event: TrackEvent, props: () => TrackProps | null = () => ({})): void {
  const watcher = effect(() => {
    const values = props();
    if (values === null) return;
    watcher.destroy();
    untracked(() => track(event, values));
  });
}
`
  );
}

export function featuresFiles(model) {
  return [
    ...(usesFeatures(model) ? [emitFeatures(model, { envVar: 'environment.features' })] : []),
    ...(usesTracking(model) ? [analyticsLib(model), analyticsAdapter()] : [])
  ];
}
