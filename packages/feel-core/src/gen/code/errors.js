// La política global de errores (D9): qué partes usa la app.
export const ERRORS_FILE = 'src/common/lib/errors.gen.ts';

/** ¿Decide la app qué hacer con un 403 o un 5xx? Entonces las acciones sin on.error llaman a reportError. */
export const reportsErrors = (model) => Boolean(model.errors?.forbidden || model.errors?.server);

/** ¿Hay un aviso mientras no hay conexión (errors.offline: banner)? */
export const offlineBanner = (model) => Boolean(model.errors?.offline && 'banner' in model.errors.offline);

/** ¿Tiene algún layout la región `source: notifications`? Entonces el aviso va en ella, no en los providers. */
export const notificationsRegion = (model) => model.layouts.some((l) => l.regions.some((r) => r.source === 'notifications'));

/** ¿Lleva http.ts el aviso de sesión caducada (errors.401)? */
export const expiresSession = (model) => Boolean(model.errors?.unauthorized && model.auth?.signIn);
