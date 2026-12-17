// La sesión del DSL 0.2 (D1): `src/common/lib/auth.gen.ts` abre, confirma, renueva y cierra la sesión con las
// operaciones de `auth` (signIn, me, refresh, signOut) y `src/common/hooks/use-sign-out.ts` es el único sitio
// que cierra la sesión desde la interfaz (cabecera de los layouts y acciones `kind: signOut`).

import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { HEADER, generated, str } from './render.js';

export const AUTH_FILE = 'src/common/lib/auth.gen.ts';
export const SIGN_OUT_FILE = 'src/common/hooks/use-sign-out.ts';

/** La autenticación con sus operaciones resueltas, o null si la app no declara auth (o su signIn no existe). */
export function authOf(model) {
  const auth = model.auth;
  const signIn = auth?.signIn ? model.operations.get(auth.signIn) : null;
  if (!signIn) return null;
  const op = (ref) => (ref ? (model.operations.get(ref) ?? null) : null);
  return { ...auth, ops: { signIn, signOut: op(auth.signOut), me: op(auth.me), refresh: op(auth.refresh) } };
}

/** Rutas sin parámetros de ruta: la sesión no tiene de dónde sacarlos. */
const callable = (op) => op.pathParams.length === 0 && !op.request?.required;

/** A dónde se vuelve al cerrar la sesión: routing.login, si no la portada. */
export function signedOutPath(model) {
  const login = model.routing.login ? model.page(model.routing.login) : null;
  const home = model.routing.home ? model.page(model.routing.home) : null;
  return login?.path ?? home?.path ?? '/';
}

const segments = (field) => `[${String(field).split('.').map(str).join(', ')}]`;

/** auth.gen.ts (sin router ni navegador: lo comparte feel-expo); null si la app no declara auth. */
export function authLibFile(model) {
  const auth = authOf(model);
  return auth ? authFile(model, auth) : null;
}

function authFile(model, auth) {
  const { signIn, signOut, me, refresh } = auth.ops;
  const api = (op) => `${camelCase(op.service)}Api`;
  const services = [...new Set(Object.values(auth.ops).filter(Boolean).map((op) => op.service))].sort();
  const bodyType = signIn.request ? `${pascalCase(signIn.operationId)}Body` : null;
  const cookie = auth.token.storage === 'cookie';
  const call = (op, init = '') => {
    const todo = init || callable(op) ? '' : ` /* TODO(feel): ${op.ref} needs path params or a body the session cannot give */`;
    return `request(${api(op)}.${op.method}(${str(op.path)}${init ? `, ${init}` : todo ? ', {} as never' : ''}))${todo}`;
  };
  const tokenOf = (data) => (cookie ? 'null' : `text(read(${data}, ${segments(auth.token.from)})) || null`);

  const imports = [
    ...services.map((service) => `import { ${camelCase(service)}Api } from '../../api/${service}/client.gen';`),
    ...(bodyType ? [`import type { ${bodyType} } from '../../api/${signIn.service}/types.gen';`] : []),
    `import { type SessionUser, useSessionStore } from '../stores/session.store';`,
    `import { ${[me ? 'ApiError' : null, refresh ? 'apiUrl' : null, refresh ? 'onUnauthorized' : null, 'request'].filter(Boolean).join(', ')} } from './http';`
  ];

  const blocks = [];
  blocks.push(`/** A field of a response by its path in the contract (auth.token, auth.user). */
const read = (data: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((value, key) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), data);
const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(text) : []);`);

  blocks.push(`/** The session user out of a response of ${auth.me ?? auth.signIn} (auth.user). */
function toUser(data: unknown): SessionUser {
  return {
    id: text(read(data, ${segments(auth.user.id)})),
    name: text(read(data, ${segments(auth.user.name)})),
    roles: list(read(data, ${segments(auth.user.roles)})),
    permissions: ${auth.user.permissions ? `list(read(data, ${segments(auth.user.permissions)}))` : '[]'},
  };
}`);

  blocks.push(`/** Safe return path of the login page (?redirect): only a path of this app. */
export const safeRedirect = (href: string | undefined): string | null => (href?.startsWith('/') && !href.startsWith('//') ? href : null);`);

  const signInBody = me
    ? `  useSessionStore.getState().setToken(token);
  const user = toUser(await ${call(me)});`
    : '  const user = toUser(data);';
  // Con la sesión en una cookie (token.storage: cookie) el token no viaja en el cuerpo: si nada más lo lee, la
  // respuesta no se guarda (una variable sin leer no compila con noUnusedLocals).
  const readsData = (code) => /\bdata\b/.test(code);
  const signInCall = `await ${call(signIn, bodyType ? '{ body }' : '')};`;
  blocks.push(`/** Opens the session with the values of the sign-in form (${auth.signIn})${me ? `, then asks who the user is (${auth.me})` : ''}. */
export async function signIn(${bodyType ? `body: ${bodyType}` : ''}): Promise<SessionUser> {
  ${readsData(tokenOf('data')) || !me ? `const data = ${signInCall}` : signInCall}
  const token = ${tokenOf('data')};
${signInBody}
  useSessionStore.getState().signIn(user, token);
  return user;
}`);

  blocks.push(
    signOut
      ? `/** Closes the session on the server (${auth.signOut}) and forgets it here, even when the server fails. */
export async function signOut(): Promise<void> {
  try {
    await ${call(signOut)};
  } catch {
    // The local session goes anyway: the user asked to leave.
  } finally {
    useSessionStore.getState().signOut();
  }
}`
      : `/** Forgets the session (the design declares no auth.signOut: the server is not told). */
export function signOut(): Promise<void> {
  useSessionStore.getState().signOut();
  return Promise.resolve();
}`
  );

  if (me) {
    blocks.push(`/** At start-up: confirms the stored session with the server (${auth.me}). A 401 ends it; offline, it stays. */
export async function restoreSession(): Promise<void> {
  const { token, user } = useSessionStore.getState();
  if (!token && !user) return;
  try {
    useSessionStore.getState().signIn(toUser(await ${call(me)}), useSessionStore.getState().token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) useSessionStore.getState().signOut();
  }
}`);
  }

  if (refresh) {
    blocks.push(`// A 401 renews the token once (${auth.refresh}) and repeats the request; if that fails, the session ends.
onUnauthorized({
  skip: [${[signIn, refresh].map((op) => `apiUrl(${str(op.path)})`).join(', ')}],
  refresh: async () => {
    try {
      ${readsData(tokenOf('data')) ? `const data = await ${call(refresh)};` : `await ${call(refresh)};`}
      useSessionStore.getState().setToken(${tokenOf('data')});
      return true;
    } catch {
      return false;
    }
  },
});`);
  }

  return generated(
    AUTH_FILE,
    `${HEADER(model.name)}${imports.join('\n')}

${blocks.join('\n\n')}
`
  );
}

function signOutHook(model, auth) {
  return generated(
    SIGN_OUT_FILE,
    `${HEADER(model.name)}import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
${auth ? "import { signOut } from '../lib/auth.gen';" : "import { useSessionStore } from '../stores/session.store';"}

/** Where signing out lands: ${model.routing.login ? 'routing.login' : 'the home page'}. */
const SIGNED_OUT_PATH = ${str(signedOutPath(model))};

/** Signs out${auth?.ops.signOut ? ` (${auth.signOut})` : ''}, drops the cached data of that user and leaves the page. */
export function useSignOut(): () => Promise<void> {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return async () => {
    ${auth ? 'await signOut();' : 'useSessionStore.getState().signOut();'}
    queryClient.clear();
    await navigate({ href: SIGNED_OUT_PATH });
  };
}
`
  );
}

export function authFiles(model) {
  const auth = authOf(model);
  return [...(auth ? [authFile(model, auth)] : []), signOutHook(model, auth)];
}
