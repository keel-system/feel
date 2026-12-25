// La sesión del DSL 0.2 (D1): sus operaciones resueltas y a dónde se vuelve al cerrarla.

import { str } from './render.js';

export const AUTH_FILE = 'src/common/lib/auth.gen.ts';

/** La autenticación con sus operaciones resueltas, o null si la app no declara auth (o su signIn no existe). */
export function authOf(model) {
  const auth = model.auth;
  const signIn = auth?.signIn ? model.operations.get(auth.signIn) : null;
  if (!signIn) return null;
  const op = (ref) => (ref ? (model.operations.get(ref) ?? null) : null);
  return { ...auth, ops: { signIn, signOut: op(auth.signOut), me: op(auth.me), refresh: op(auth.refresh) } };
}

/** Rutas sin parámetros de ruta: la sesión no tiene de dónde sacarlos. */
export const callable = (op) => op.pathParams.length === 0 && !op.request?.required;

/** A dónde se vuelve al cerrar la sesión: routing.login, si no la portada. */
export function signedOutPath(model) {
  const login = model.routing.login ? model.page(model.routing.login) : null;
  const home = model.routing.home ? model.page(model.routing.home) : null;
  return login?.path ?? home?.path ?? '/';
}

export const segments = (field) => `[${String(field).split('.').map(str).join(', ')}]`;
