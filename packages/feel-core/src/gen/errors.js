// Política global de errores (D9): qué hace la app con un fallo que ninguna acción del spec recoge (una acción
// sin `on.error`, una lectura que falla) y con la conexión perdida. Es la forma única de `errors` del
// app.feel.yaml, sin atajos:
//
//   unauthorized  401 sin renovación posible: cierra la sesión y va a routing.login con la vuelta (?redirect);
//                 `toast` (o null) lo dice al llegar.
//   forbidden     403: `{ navigate }` (una página; `forbidden` es routing.forbidden) o `{ toast }`.
//   server        5xx: `{ navigate }` (`error` es routing.error) o `{ toast }`.
//   offline       sin conexión: `{ banner }` (un aviso mientras dura) o `{ toast }` (al perderla).
//
// Un texto null es el común de cada generador (error, forbidden, offline). Una clave sin declarar es null: la app
// hace lo de siempre (la acción avisa con el texto común, la lectura enseña su error).

/** Las claves de `errors` en el app.feel.yaml y su nombre en la política. */
export const ERROR_KEYS = { 401: 'unauthorized', 403: 'forbidden', '5xx': 'server', offline: 'offline' };

const text = (value) => (typeof value === 'string' && value.trim() !== '' ? value : null);

/**
 * La política de `errors` (el del app.feel.yaml) con los atajos resueltos contra `routing`: null si no se declara.
 * Un `navigate` lleva el id de la página (`auth/forbidden`), que puede no existir (lo dice la validación).
 */
export function errorPolicy(errors, routing = {}) {
  if (!errors || typeof errors !== 'object') return null;
  const outcome = (value, shorthands) => {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string') return value in shorthands ? shorthands[value]() : null;
    if (value.navigate) return { navigate: value.navigate };
    if ('toast' in value) return { toast: text(value.toast) };
    if ('banner' in value) return { banner: text(value.banner) };
    return null;
  };
  return {
    unauthorized: outcome(errors[401], { signOut: () => ({ toast: null }) }),
    forbidden: outcome(errors[403], { forbidden: () => ({ navigate: routing.forbidden ?? null }), toast: () => ({ toast: null }) }),
    server: outcome(errors['5xx'], { error: () => ({ navigate: routing.error ?? null }), toast: () => ({ toast: null }) }),
    offline: outcome(errors.offline, { banner: () => ({ banner: null }), toast: () => ({ toast: null }) })
  };
}

/**
 * Qué política aplica a un fallo con este estado HTTP (null: sin respuesta, la red): `{ key, outcome }` o null si
 * la app no dice nada de él. El 401 no está: lo resuelve la sesión antes de que nadie vea el fallo.
 */
export function failurePolicy(policy, status) {
  if (!policy || status === null || status === undefined) return null;
  if (status === 403 && policy.forbidden) return { key: 'forbidden', outcome: policy.forbidden };
  if (status >= 500 && policy.server) return { key: 'server', outcome: policy.server };
  return null;
}

/** Los textos de la política (gen/texts.js): solo los que el spec escribe. */
export function errorTexts(errors) {
  const policy = errorPolicy(errors);
  if (!policy) return null;
  const out = {};
  for (const key of Object.values(ERROR_KEYS)) {
    const outcome = policy[key];
    if (outcome?.toast) out[key] = { toast: outcome.toast };
    else if (outcome?.banner) out[key] = { banner: outcome.banner };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * El `confirm` de una acción con una sola forma: `{ message, title, tone, confirmLabel, cancelLabel }` (null lo que
 * no se declara). Sigue valiendo el texto suelto: es el mensaje.
 */
export function confirmOf(action) {
  const confirm = action?.confirm;
  if (!confirm) return null;
  if (typeof confirm === 'string') return { message: confirm, title: null, tone: null, confirmLabel: null, cancelLabel: null };
  return {
    message: confirm.message,
    title: text(confirm.title),
    tone: confirm.tone ?? null,
    confirmLabel: text(confirm.confirmLabel),
    cancelLabel: text(confirm.cancelLabel)
  };
}

/**
 * Lo que una sección `form` pregunta al salir con cambios sin enviar (`unsaved`), o null si no pregunta. `own`: el
 * diseño declara su pregunta (un objeto como el `confirm` de una acción, DSL 0.3); sin ella vale el texto general.
 */
export function unsavedOf(section) {
  const unsaved = section?.unsaved;
  if (!unsaved) return null;
  if (unsaved === 'confirm') return { own: false, message: null, title: null, tone: null, confirmLabel: null, cancelLabel: null };
  return { own: true, ...confirmOf({ confirm: unsaved }) };
}

/** Los textos de un `confirm` (gen/texts.js): el mensaje suelto o un objeto con los que declara. */
export function confirmTexts(action) {
  const confirm = confirmOf(action);
  if (!confirm) return null;
  if (typeof action.confirm === 'string') return confirm.message;
  return Object.fromEntries(['title', 'message', 'confirmLabel', 'cancelLabel'].filter((k) => confirm[k]).map((k) => [k, confirm[k]]));
}
