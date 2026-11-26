// Feature flags y analítica (D10), sin proveedor. Las flags se declaran en la app (`features`) y una página, una
// sección o una acción se ve solo con la suya encendida (`feature: <id>`) o apagada (`feature: { not: <id> }`). Los
// eventos (`track`) se emiten al entrar en una página, al verse una sección y al pulsar una acción.
//
// Contrato de cualquier generador (lo prueba la aceptación):
//   · las flags encendidas son la lista JSON de localStorage['<app>.features'] si existe; si no, las de la
//     configuración del build; si no, las que declaran `default: true`. Se leen una vez por carga.
//   · cada evento es un CustomEvent `feel:track` en window con `detail: { event, props }`, además de lo que el
//     proyecto envíe a su proveedor.

/** El evento que escucha quien quiera ver lo que la app registra (la aceptación, una extensión). */
export const TRACK_EVENT = 'feel:track';

/** La clave de localStorage con las flags encendidas (lista JSON): manda sobre el build. */
export const featuresStorageKey = (app) => `${app}.features`;

/** Las flags de la app: `{ id, description, default }` (apagadas por defecto). */
export function declaredFeatures(manifest) {
  return (manifest?.features ?? [])
    .map((f) => (typeof f === 'string' ? { id: f, description: null, default: false } : { id: f?.id, description: f?.description ?? null, default: f?.default === true }))
    .filter((f) => typeof f.id === 'string');
}

/** La flag de una página, sección o acción: `{ id, on }` (on: se ve con ella encendida) o null. */
export function featureOf(node) {
  const raw = node?.feature;
  if (typeof raw === 'string') return { id: raw, on: true };
  if (raw && typeof raw.not === 'string') return { id: raw.not, on: false };
  return null;
}

/** ¿Se ve con estas flags encendidas? */
export function featureShows(node, enabled) {
  const feature = featureOf(node);
  return !feature || enabled.has(feature.id) === feature.on;
}

/** Las flags encendidas por defecto (sin configuración ni localStorage). */
export const defaultFeatures = (features) => new Set((features ?? []).filter((f) => f.default).map((f) => f.id));

const ACTION_LISTS = ['actions', 'rowActions', 'bulkActions'];

/** Una página tal como se ve con estas flags: sin las secciones (también de pestañas y modales) ni acciones apagadas. */
export function withFeatures(spec, enabled) {
  const sections = (list) =>
    (list ?? [])
      .filter((section) => featureShows(section, enabled))
      .map((section) => {
        const out = { ...section };
        for (const key of ACTION_LISTS) if (section[key]) out[key] = section[key].filter((a) => featureShows(a, enabled));
        if (section.tabs) out.tabs = section.tabs.map((tab) => ({ ...tab, sections: sections(tab.sections) }));
        return out;
      });
  return { ...spec, sections: sections(spec.sections), ...(spec.modals ? { modals: spec.modals.map((m) => ({ ...m, sections: sections(m.sections) })) } : {}) };
}

/** El `track` de una página, sección o acción: `{ event, props }` (props: expresiones, como params) o null. */
export function trackOf(node) {
  const raw = node?.track;
  if (typeof raw === 'string') return { event: raw, props: {} };
  if (raw && typeof raw.event === 'string') return { event: raw.event, props: raw.props ?? {} };
  return null;
}
