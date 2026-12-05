// La navegación en el móvil (D11): cómo se pasa de una página a otra dentro de un layout cuando la app se genera
// para un teléfono, y cómo se presenta un modal. Es diseño, no framework: lo leen igual la validación, `feel
// describe` y cualquier generador móvil; los generadores web lo ignoran.
//
//   - `stack`: una pila con cabecera y botón atrás; la navegación de la app no se ve en este layout.
//   - `tabs`: una barra de pestañas abajo, una por entrada de la navegación (cada una con su pila).
//   - `drawer`: un menú lateral con todas las entradas, también las que llevan a otro layout.
//
// Se declara en el layout (`mobile.navigation`) o, para todos los que tienen una región `source: navigation`, en
// la app. Sin declarar, la heurística decide (ver `mobileNavigation`).

export const MOBILE_NAVIGATIONS = ['tabs', 'drawer', 'stack'];
export const MODAL_PRESENTATIONS = ['modal', 'sheet', 'fullscreen'];

/** Más pestañas no caben: es el límite de la barra de Android (Material) y el de iOS antes del «Más». */
export const MAX_TABS = 5;

/** Clave estable de un layout: `app:main`, `admin:admin-shell`. */
export const layoutKey = (layout) => (layout ? `${layout.scope}:${layout.name}` : null);

/** El layout muestra la navegación de la app (tiene una región `source: navigation`). */
export const showsNavigation = (regions) => (regions ?? []).some((r) => r?.source === 'navigation');

/**
 * La navegación móvil de un layout.
 *
 * - `layout`: `{ key, regions, mobile }` (`mobile` es el bloque del layout, si lo declara).
 * - `appMobile`: el bloque `mobile` de la app, o null.
 * - `entries`: las entradas visibles de la navegación de la app, en orden, cada una con `layout` (la clave del
 *   layout de su página destino).
 *
 * Devuelve `{ kind, source, tabs, outside }`: `source` dice de dónde sale (`layout`, `app` o `heuristic`); `tabs`
 * son las entradas cuya página está en este layout (las pestañas posibles, o las del drawer que no salen de él) y
 * `outside`, las que llevan a otro. Un layout sin la región de navegación no tiene entradas (con `tabs` declarado,
 * queda en `stack`).
 *
 * Heurística sin declarar: sin entradas, `stack`; todas en el layout y entre 2 y MAX_TABS, `tabs`; alguna fuera
 * del layout (una barra de pestañas solo cambia entre lo suyo) o más de MAX_TABS, `drawer`; una sola, `stack`.
 */
export function mobileNavigation({ layout, appMobile = null, entries = [] }) {
  const navigable = showsNavigation(layout.regions);
  const mine = navigable ? entries : [];
  const tabs = mine.filter((e) => e.layout === layout.key);
  const outside = mine.filter((e) => e.layout !== layout.key);
  const own = layout.mobile?.navigation ?? null;
  // Pestañas sin la región de navegación no tienen qué poner en la barra: pila. Un drawer sí (su menú lleva la
  // navegación de la app aunque la web no la pinte en este layout).
  if (own) return { kind: own === 'tabs' && !navigable ? 'stack' : own, source: 'layout', tabs, outside };
  if (navigable && appMobile?.navigation) return { kind: appMobile.navigation, source: 'app', tabs, outside };
  let kind = 'stack';
  if (outside.length || tabs.length > MAX_TABS) kind = 'drawer';
  else if (tabs.length >= 2) kind = 'tabs';
  return { kind, source: 'heuristic', tabs, outside };
}

/**
 * Cómo se presenta un modal en el móvil: el que declara (`mobile.presentation`) o, si no, el de su `kind`: un
 * `sheet` o un `drawer` suben desde abajo (en un teléfono no hay sitio para un panel lateral); un `modal`, a
 * pantalla casi completa sobre la página.
 */
export function modalPresentation(modal) {
  if (modal?.mobile?.presentation) return modal.mobile.presentation;
  return modal?.kind === 'sheet' || modal?.kind === 'drawer' ? 'sheet' : 'modal';
}

/** Cuándo se pide el permiso de las notificaciones push (`mobile.push.ask`). */
export const PUSH_ASKS = ['signIn', 'launch', 'manual'];

/**
 * Las notificaciones push de la app (`mobile.push`), o null: la operación que registra el token del dispositivo,
 * la que lo borra al cerrar la sesión (o null) y cuándo se pide el permiso. Sin `ask`, al abrir la sesión si la
 * app tiene `auth` (el backend sabe de quién es el dispositivo) y al arrancar si no; `signIn` sin `auth` es
 * `launch` (no hay sesión que esperar).
 */
export function pushOf(mobile, { auth = false } = {}) {
  const push = mobile?.push;
  if (!push?.register) return null;
  const ask = push.ask ?? (auth ? 'signIn' : 'launch');
  return { register: push.register, unregister: push.unregister ?? null, ask: ask === 'signIn' && !auth ? 'launch' : ask };
}
