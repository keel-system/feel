// Feature flags y analítica (D10): qué flags y eventos usa la app, y common/lib/features.gen.ts.

import { TRACK_EVENT, featureOf, featuresStorageKey, trackOf } from '../index.js';
import { HEADER, generated, seed, str } from './render.js';

export const FEATURES_FILE = 'src/common/lib/features.gen.ts';

export const ANALYTICS_GEN_FILE = 'src/common/lib/analytics.gen.ts';

export const ANALYTICS_FILE = 'src/common/lib/analytics.ts';

/** ¿Declara la app flags? Entonces hay features.gen.ts y VITE_FEATURES. */
export const usesFeatures = (model) => (model.features?.length ?? 0) > 0;

/** Cada sitio que registra un evento: la página, sus secciones (también de pestañas y modales) y sus acciones, y las de los layouts. */
export function trackedNodes(model) {
  const nodes = [];
  const walk = (sections) => {
    for (const section of sections ?? []) {
      nodes.push(section);
      for (const list of ['actions', 'rowActions', 'bulkActions']) nodes.push(...(section[list] ?? []));
      for (const tab of section.tabs ?? []) walk(tab.sections);
    }
  };
  for (const page of model.pages) {
    nodes.push(page.spec);
    walk(page.spec.sections);
    for (const modal of page.spec.modals ?? []) walk(modal.sections);
  }
  for (const layout of model.layouts) for (const region of layout.regions) nodes.push(...(region.actions ?? []));
  return nodes.filter((node) => trackOf(node));
}

/** ¿Registra la app algún evento? Entonces hay analytics.gen.ts y analytics.ts. */
export const usesTracking = (model) => trackedNodes(model).length > 0;

/** La condición de la flag de una página, sección o acción (`isOn('promo')`, `!isOn('promo')`), o null. */
export function featureCode(node) {
  const feature = featureOf(node);
  return feature ? `${feature.on ? '' : '!'}isOn(${str(feature.id)})` : null;
}

/** `envVar`: la variable de entorno de las flags del build; `override`: cómo se nombra la lista que las sustituye. */
export function featuresLib(model, { envVar = 'VITE_FEATURES', override = 'localStorage' } = {}) {
  const ids = model.features.map((f) => f.id);
  const defaults = model.features.filter((f) => f.default).map((f) => f.id);
  return generated(
    FEATURES_FILE,
    `${HEADER(model.name)}import { env } from './env';

/** The feature flags of the app (features in app.feel.yaml). */
export const FEATURES = [${ids.map(str).join(', ')}] as const;

export type Feature = (typeof FEATURES)[number];

/** On when nothing says otherwise (default: true). */
const DEFAULTS: readonly Feature[] = [${defaults.map(str).join(', ')}];

/** A JSON list of flags here wins over the build's: to try a flag in a browser (and in the acceptance tests). */
const STORAGE_KEY = ${str(featuresStorageKey(model.name))};

const isFeature = (value: unknown): value is Feature => FEATURES.some((feature) => feature === value);

/** The flags on for this load: ${override}, else ${envVar}, else the defaults. */
function enabledFeatures(): ReadonlySet<Feature> {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    if (Array.isArray(parsed)) return new Set(parsed.filter(isFeature));
  } catch {
    // An unreadable list is no list.
  }
  return new Set(env.features ? env.features.filter(isFeature) : DEFAULTS);
}

const enabled = enabledFeatures();

/** Whether a flag is on. Read once per load: changing a flag takes a reload. */
export const isOn = (feature: Feature): boolean => enabled.has(feature);
`
  );
}

export const analyticsAdapter = () =>
  seed(
    ANALYTICS_FILE,
    `/**
 * Where the tracked events go (track in the spec): connect your analytics provider here, e.g.
 * \`posthog.capture(event, props)\` or \`window.gtag('event', event, props)\`. analytics.gen.ts calls it for every
 * event; until you connect one, events only reach the ${TRACK_EVENT} CustomEvent on window.
 */
export function sendEvent(event: string, props: Readonly<Record<string, unknown>>): void {
  void event;
  void props;
}
`
  );

/** Las props de un evento como objeto de TypeScript, con `code(raw)` para cada valor (null: no se puede leer aquí). */
export function trackCall(node, code) {
  const track = trackOf(node);
  if (!track) return null;
  const props = Object.entries(track.props)
    .map(([key, raw]) => {
      const value = code(raw);
      return value === null ? null : `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : str(key)}: ${value}`;
    })
    .filter(Boolean);
  return `${str(track.event)}${props.length ? `, { ${props.join(', ')} }` : ''}`;
}
