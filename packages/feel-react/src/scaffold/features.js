// Feature flags y analítica (D10). Con `features` en el app.feel.yaml, `src/common/lib/features.gen.ts` fija al cargar
// las flags encendidas (localStorage['<app>.features'], si no VITE_FEATURES, si no las de default: true) e `isOn`
// las lee: la ruta de una página con su flag apagada da notFound, su entrada de la navegación no sale y una sección o
// una acción no se ve. Con algún `track`, `src/common/lib/analytics.gen.ts` registra los eventos: un CustomEvent
// `feel:track` en window (lo que prueba la aceptación) y `sendEvent` de `analytics.ts`, que es del agente: ahí se
// conecta el proveedor. La página registra el suyo al entrar (onEnter de su ruta), la sección al verse
// (useTrackOnce) y la acción al pulsarla.

import { TRACK_EVENT, trackOf } from '@feel-system/feel-core/gen';
import { generated, HEADER, str } from './render.js';
import { ANALYTICS_GEN_FILE, analyticsAdapter, featuresLib, trackedNodes, usesFeatures, usesTracking } from '@feel-system/feel-core/gen/code';
export { ANALYTICS_FILE, ANALYTICS_GEN_FILE, FEATURES_FILE, featureCode, featuresLib, trackCall, usesFeatures, usesTracking } from '@feel-system/feel-core/gen/code';

export function analyticsLib(model) {
  const events = [...new Set(trackedNodes(model).map((node) => trackOf(node).event))].sort();
  return generated(
    ANALYTICS_GEN_FILE,
    `${HEADER(model.name)}import { useEffect } from 'react';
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

/** Records an event once, when the component that calls it shows (a section's impression). */
export function useTrackOnce(event: TrackEvent, props: TrackProps = {}): void {
  useEffect(() => {
    track(event, props);
    // Once per mount, with the props of the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);
}
`
  );
}


export function featuresFiles(model) {
  return [...(usesFeatures(model) ? [featuresLib(model)] : []), ...(usesTracking(model) ? [analyticsLib(model), analyticsAdapter()] : [])];
}
