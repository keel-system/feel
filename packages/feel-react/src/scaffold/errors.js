// La política global de errores (D9). Con `errors` en el app.feel.yaml, `src/common/lib/errors.gen.ts` decide qué
// pasa con un fallo que ninguna acción recoge: las acciones sin `on.error` llaman a `reportError`, la caché de
// Query a `reportReadError` (una lectura que falla al cargar ya enseña su error: solo navega; al refrescar, también
// avisa) y la sesión que caduca (http.ts) revalida las guardas, que llevan al login con la vuelta. Sin conexión, un
// toast al perderla o el aviso `OfflineBanner` (del agente: se siembra) mientras dura, en la región
// `notifications` del layout o, si ningún layout la tiene, en los providers. router.gen.tsx le pasa el router.
// Sin `errors`, nada de esto se emite y todo queda como antes.

import { I18N_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { HEADER, generated, relativeImport, seed, str } from './render.js';

export const ERRORS_FILE = 'src/common/lib/errors.gen.ts';
export const ONLINE_FILE = 'src/common/hooks/use-online.ts';
export const OFFLINE_BANNER_FILE = 'src/common/components/offline-banner/offline-banner.tsx';

/** ¿Decide la app qué hacer con un 403 o un 5xx? Entonces las acciones sin on.error llaman a reportError. */
export const reportsErrors = (model) => Boolean(model.errors?.forbidden || model.errors?.server);
/** ¿Hay un aviso mientras no hay conexión (errors.offline: banner)? */
export const offlineBanner = (model) => Boolean(model.errors?.offline && 'banner' in model.errors.offline);
/** ¿Tiene algún layout la región `source: notifications`? Entonces el aviso va en ella, no en los providers. */
export const notificationsRegion = (model) => model.layouts.some((l) => l.regions.some((r) => r.source === 'notifications'));
/** ¿Lleva http.ts el aviso de sesión caducada (errors.401)? */
export const expiresSession = (model) => Boolean(model.errors?.unauthorized && model.auth?.signIn);

const pathOf = (model, id) => (id ? (model.page(id)?.path ?? null) : null);

export function errorsLib(model) {
  const policy = model.errors;
  const file = ERRORS_FILE;
  const multi = multiLocale(model);
  const own = (key, field) => Boolean(model.texts.app.errors?.[key]?.[field]);
  const textOf = (key, field, fallback) => (own(key, field) ? localizedLiteral(model, (texts) => texts.app.errors[key][field]) : fallback);
  const imports = new Set();
  const constants = [];
  const branches = [];
  // 403 y 5xx: navegar siempre; avisar, en una acción o en una lectura que ya enseñaba datos.
  const branch = (key, test, fallback) => {
    const outcome = policy[key];
    if (!outcome) return;
    const name = key === 'forbidden' ? 'FORBIDDEN' : 'SERVER_ERROR';
    if (outcome.navigate) {
      const target = pathOf(model, outcome.navigate);
      if (!target) return;
      constants.push(`/** Where a ${key === 'forbidden' ? '403' : '5xx'} leads (errors.${key === 'forbidden' ? '403' : '5xx'}). */\nconst ${name}_PATH = ${str(target)};`);
      branches.push(`  if (${test}) {\n    navigateTo(${name}_PATH);\n    return true;\n  }`);
    } else {
      imports.add('toast');
      if (!own(key, 'toast')) imports.add('common');
      constants.push(`/** What a ${key === 'forbidden' ? '403' : '5xx'} says (errors.${key === 'forbidden' ? '403' : '5xx'}). */\nconst ${name}_TEXT = ${textOf(key, 'toast', fallback)};`);
      branches.push(`  if (${test}) {\n    if (read && !background) return false;\n    useToastStore.getState().show(${name}_TEXT, 'error');\n    return true;\n  }`);
    }
  };
  branch('forbidden', 'status === 403', 'common.forbidden');
  branch('server', 'status !== undefined && status >= 500', 'common.error');
  const reports = branches.length > 0;
  if (reports) imports.add('toast').add('common').add('http');

  const blocks = [];
  if (reports) {
    blocks.push(`/** HTTP status of a failed request; undefined for network failures and timeouts. */
const statusOf = (error: unknown): number | undefined => (error instanceof ApiError ? error.status : undefined);

/** Applies the policy to a failure: true if it did something. A read that never loaded already shows its error. */
function applyPolicy(error: unknown, read: boolean, background: boolean): boolean {
  const status = statusOf(error);
${branches.join('\n')}
  return false;
}

/** An action failed and its spec says nothing (no on.error): the app's policy, else the common message. */
export function reportError(error: unknown): void {
  if (!applyPolicy(error, false, false)) useToastStore.getState().show(common.error, 'error');
}

/** A read failed (QueryCache.onError): navigations always; a toast only if it had data (a refetch failed). */
export function reportReadError(error: unknown, hadData: boolean): void {
  applyPolicy(error, true, hadData);
}`);
  }
  if (policy.unauthorized && model.auth?.signIn) {
    imports.add('expired');
    const toast = policy.unauthorized.toast;
    if (toast) {
      imports.add('toast');
      constants.push(`/** What an expired session says (errors.401). */\nconst EXPIRED_TEXT = ${textOf('unauthorized', 'toast', 'null')};`);
    }
    blocks.push(`// errors.401: a session that could not be renewed is gone; the guards run again and send the user of an
// authenticated page to the login page, back here afterwards.
onSessionExpired(() => {${toast ? "\n  useToastStore.getState().show(EXPIRED_TEXT, 'warning');" : ''}
  void router?.invalidate();
});`);
  }
  const offline = policy.offline;
  if (offline) {
    const field = 'banner' in offline ? 'banner' : 'toast';
    if (!own('offline', field)) imports.add('common');
    constants.push(`/** The notice without a connection (errors.offline). */\nexport const OFFLINE_TEXT = ${textOf('offline', field, 'common.offline')};`);
    if (field === 'toast') {
      imports.add('toast');
      blocks.push(`// errors.offline: toast: losing the connection says so once.
globalThis.addEventListener?.('offline', () => useToastStore.getState().show(OFFLINE_TEXT, 'warning'));`);
    }
  }

  const header = [
    imports.has('common') ? `import { messages as common } from ${str(relativeImport(file, 'src/common/messages.ts'))};` : null,
    imports.has('toast') ? `import { useToastStore } from ${str(relativeImport(file, 'src/common/stores/toast.store.ts'))};` : null,
    imports.has('http') || imports.has('expired')
      ? `import { ${[imports.has('http') ? 'ApiError' : null, imports.has('expired') ? 'onSessionExpired' : null].filter(Boolean).join(', ')} } from './http';`
      : null,
    multi && constants.some((c) => c.includes('localized(')) ? `import { localized } from ${str(relativeImport(file, I18N_FILE))};` : null
  ].filter(Boolean);

  const navigates = branches.some((b) => b.includes('navigateTo('));
  const navigateTo = navigates ? '\n/** Leaves for a page of the policy, replacing the one that failed. */\nconst navigateTo = (href: string): void => void router?.navigate(href);\n' : '';
  return generated(
    file,
    `${HEADER(model.name)}${header.join('\n')}${header.length ? '\n\n' : ''}/** What the policy needs of the router, registered by router.gen.tsx (no import: the router imports the app). */
export interface ErrorRouter {
  navigate: (href: string) => Promise<void>;
  invalidate: () => Promise<void>;
}

let router: ErrorRouter | null = null;

export function routeErrorsWith(value: ErrorRouter): void {
  router = value;
}
${navigateTo}${constants.length ? `\n${constants.join('\n\n')}\n` : ''}${blocks.length ? `\n${blocks.join('\n\n')}\n` : ''}`
  );
}

const onlineHook = (model) =>
  generated(
    ONLINE_FILE,
    `${HEADER(model.name)}import { useSyncExternalStore } from 'react';

const subscribe = (change: () => void) => {
  window.addEventListener('online', change);
  window.addEventListener('offline', change);
  return () => {
    window.removeEventListener('online', change);
    window.removeEventListener('offline', change);
  };
};

/** Whether the browser has a connection, updated when it is lost or comes back. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
`
  );

const bannerView = () =>
  seed(
    OFFLINE_BANNER_FILE,
    `import { useOnline } from '../../hooks/use-online';
import { OFFLINE_TEXT } from '../../lib/errors.gen';

/** The notice while there is no connection (errors.offline: banner): in the notifications region of the layout. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="alert" className="alert alert-warning sticky top-0 z-40 justify-center rounded-none">
      {OFFLINE_TEXT}
    </div>
  );
}
`
  );

export function errorsFiles(model) {
  if (!model.errors) return [];
  return [errorsLib(model), ...(offlineBanner(model) ? [onlineHook(model), bannerView()] : [])];
}
