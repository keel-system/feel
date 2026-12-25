// La sesión del DSL 0.2 (D1): `src/common/lib/auth.gen.ts` abre, confirma, renueva y cierra la sesión con las operaciones
// de `auth` (signIn, me, refresh, signOut) y `src/common/lib/sign-out.ts` es el único sitio que cierra la sesión desde la
// interfaz (cabecera de los layouts y acciones `kind: signOut`).

import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { HEADER, generated, str } from './render.js';
import { AUTH_FILE, authOf, callable, segments, signedOutPath } from '@feel-system/feel-core/gen/code';
import { serviceApi } from './api.js';
export { AUTH_FILE, authOf } from '@feel-system/feel-core/gen/code';
export const SIGN_OUT_FILE = 'src/common/lib/sign-out.ts';

function authFile(model, auth) {
  const { signIn, signOut, me, refresh } = auth.ops;
  const ops = Object.values(auth.ops).filter(Boolean);
  const services = [...new Set(ops.map((op) => op.service))].sort();
  const bodyType = signIn.request ? `${pascalCase(signIn.operationId)}Body` : null;
  const cookie = auth.token.storage === 'cookie';
  const call = (op, args = '') => {
    const todo = args || callable(op) ? '' : ` /* TODO(feel): ${op.ref} needs path params or a body the session cannot give */`;
    return `this.#${camelCase(op.service)}.${camelCase(op.operationId)}(${args || (todo ? '{} as never' : '')})${todo}`;
  };
  const tokenOf = (data) => (cookie ? 'null' : `text(read(${data}, ${segments(auth.token.from)})) || null`);
  const readsData = (code) => /\bdata\b/.test(code);
  const members = [];

  const signInCall = `await ${call(signIn, bodyType ? '{ body }' : '')};`;
  members.push(`  /** Opens the session with the values of the sign-in form (${auth.signIn})${me ? `, then asks who the user is (${auth.me})` : ''}. */
  readonly signIn = async (${bodyType ? `body: ${bodyType}` : ''}): Promise<SessionUser> => {
    ${readsData(tokenOf('data')) || !me ? `const data = ${signInCall}` : signInCall}
    const token = ${tokenOf('data')};
${me ? `    this.#session.setToken(token);\n    const user = toUser(await ${call(me)});` : '    const user = toUser(data);'}
    this.#session.signIn(user, token);
    return user;
  };`);

  members.push(
    signOut
      ? `  /** Closes the session on the server (${auth.signOut}) and forgets it here, even when the server fails. */
  readonly signOut = async (): Promise<void> => {
    try {
      await ${call(signOut)};
    } catch {
      // The local session goes anyway: the user asked to leave.
    } finally {
      this.#session.signOut();
    }
  };`
      : `  /** Forgets the session (the design declares no auth.signOut: the server is not told). */
  readonly signOut = (): Promise<void> => {
    this.#session.signOut();
    return Promise.resolve();
  };`
  );

  if (me) {
    members.push(`  /** At start-up: confirms the stored session with the server (${auth.me}). A 401 ends it; offline, it stays. */
  readonly restoreSession = async (): Promise<void> => {
    if (!this.#session.token() && !this.#session.user()) return;
    try {
      this.#session.signIn(toUser(await ${call(me)}), this.#session.token());
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) this.#session.signOut();
    }
  };`);
  }

  if (refresh) {
    members.push(`  /** Renews the token after a 401 (${auth.refresh}): several requests can fail at once and share one renewal. */
  readonly renew = (): Promise<boolean> => {
    this.#renewing ??= this.#refresh().finally(() => {
      this.#renewing = null;
    });
    return this.#renewing;
  };

  async #refresh(): Promise<boolean> {
    try {
      ${readsData(tokenOf('data')) ? `const data = await ${call(refresh)};` : `await ${call(refresh)};`}
      this.#session.setToken(${tokenOf('data')});
      return true;
    } catch {
      return false;
    }
  }`);
  }

  return generated(
    AUTH_FILE,
    `${HEADER(model.name)}import { Injectable, inject } from '@angular/core';
${services.map((service) => `import { ${serviceApi(service)} } from '../../api/${service}/client.gen';`).join('\n')}${bodyType ? `\nimport type { ${bodyType} } from '../../api/${signIn.service}/types.gen';` : ''}
import { type SessionUser, SessionStore } from '../stores/session.store';${[me ? 'ApiError' : null, refresh ? 'apiUrl' : null].filter(Boolean).length ? `\nimport { ${[me ? 'ApiError' : null, refresh ? 'apiUrl' : null].filter(Boolean).join(', ')} } from './http';` : ''}

/** A field of a response by its path in the contract (auth.token, auth.user). */
const read = (data: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((value, key) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), data);
const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(text) : []);

/** The session user out of a response of ${auth.me ?? auth.signIn} (auth.user). */
function toUser(data: unknown): SessionUser {
  return {
    id: text(read(data, ${segments(auth.user.id)})),
    name: text(read(data, ${segments(auth.user.name)})),
    roles: list(read(data, ${segments(auth.user.roles)})),
    permissions: ${auth.user.permissions ? `list(read(data, ${segments(auth.user.permissions)}))` : '[]'},
  };
}

/** Safe return path of the login page (?redirect): only a path of this app. */
export const safeRedirect = (href: string | undefined): string | null => (href?.startsWith('/') && !href.startsWith('//') ? href : null);
${refresh ? `
/** The session's own requests: a 401 there is final, it does not renew the token (sessionInterceptor). */
export const SESSION_URLS: readonly string[] = [${[signIn, refresh].map((op) => `apiUrl(${str(op.path)})`).join(', ')}];
` : ''}
/** The session of the design (auth): the only place that opens, confirms, renews and closes it. */
@Injectable({ providedIn: 'root' })
export class AuthService {
${services.map((service) => `  readonly #${camelCase(service)} = inject(${serviceApi(service)});`).join('\n')}
  readonly #session = inject(SessionStore);${refresh ? '\n  #renewing: Promise<boolean> | null = null;' : ''}

${members.join('\n\n')}
}
`
  );
}

function signOutFile(model, auth) {
  return generated(
    SIGN_OUT_FILE,
    `${HEADER(model.name)}import { inject } from '@angular/core';
import { QueryClient } from '@tanstack/angular-query';
${auth ? "import { AuthService } from './auth.gen';\nimport { injectNavigate } from './navigation';" : "import { SessionStore } from '../stores/session.store';\nimport { injectNavigate } from './navigation';"}

/** Where signing out lands: ${model.routing.login ? 'routing.login' : 'the home page'}. */
const SIGNED_OUT_PATH = ${str(signedOutPath(model))};

/** Signs out${auth?.ops.signOut ? ` (${auth.signOut})` : ''}, drops the cached data of that user and leaves the page. */
export function injectSignOut(): () => Promise<void> {
  const session = inject(${auth ? 'AuthService' : 'SessionStore'});
  const queryClient = inject(QueryClient);
  const navigate = injectNavigate();
  return async () => {
    ${auth ? 'await ' : ''}session.signOut();
    queryClient.clear();
    await navigate({ href: SIGNED_OUT_PATH });
  };
}
`
  );
}

export function authFiles(model) {
  const auth = authOf(model);
  return [...(auth ? [authFile(model, auth)] : []), signOutFile(model, auth)];
}
