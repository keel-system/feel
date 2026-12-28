// La política global de errores (D9). Con `errors` en el app.feel.yaml, `src/common/lib/errors.gen.ts` (ErrorPolicy)
// decide qué pasa con un fallo que ninguna acción recoge: las acciones sin `on.error` llaman a `reportError`, la caché de
// Query a `reportReadError` (una lectura que falla al cargar ya enseña su error: solo navega; al refrescar, también avisa) y
// la sesión que caduca (sessionInterceptor) a `sessionExpired`, que vuelve a pasar las guardas. Sin conexión, un toast o el
// aviso `OfflineBanner` (del agente), en la región `notifications` del layout o, si no la hay, en la raíz.

import { I18N_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { HEADER, asset, generated, relativeImport, str } from './render.js';
import { ERRORS_FILE, offlineBanner, reportsErrors } from '@feel-system/feel-core/gen/code';
export { ERRORS_FILE, expiresSession, notificationsRegion, offlineBanner, reportsErrors } from '@feel-system/feel-core/gen/code';
export const OFFLINE_BANNER_FILE = 'src/common/components/offline-banner/offline-banner.ts';

/** ¿Avisa un toast al perder la conexión (errors.offline: toast)? Entonces la raíz crea ErrorPolicy al arrancar. */
export const offlineToast = (model) => Boolean(model.errors?.offline && 'toast' in model.errors.offline);

function errorsLib(model) {
  const policy = model.errors;
  const own = (key, field) => Boolean(model.texts.app.errors?.[key]?.[field]);
  const textOf = (key, field, fallback) => (own(key, field) ? localizedLiteral(model, (texts) => texts.app.errors[key][field]) : fallback);
  const uses = new Set();
  const constants = [];
  const branches = [];
  // 403 y 5xx: navegar siempre; avisar, en una acción o en una lectura que ya enseñaba datos.
  const branch = (key, label, test, fallback) => {
    const outcome = policy[key];
    if (!outcome) return;
    const name = key === 'forbidden' ? 'FORBIDDEN' : 'SERVER_ERROR';
    if (outcome.navigate) {
      const target = model.page(outcome.navigate)?.path;
      if (!target) return;
      uses.add('router');
      constants.push(`/** Where a ${label} leads (errors.${label}). */\nconst ${name}_PATH = ${str(target)};`);
      branches.push(`    if (${test}) {\n      void this.#router.navigateByUrl(${name}_PATH, { replaceUrl: true });\n      return true;\n    }`);
    } else {
      uses.add('toast');
      if (!own(key, 'toast')) uses.add('common');
      constants.push(`/** What a ${label} says (errors.${label}). */\nconst ${name}_TEXT = ${textOf(key, 'toast', fallback)};`);
      branches.push(`    if (${test}) {\n      if (read && !background) return false;\n      this.#toasts.show(${name}_TEXT, 'error');\n      return true;\n    }`);
    }
  };
  branch('forbidden', '403', 'status === 403', 'common.forbidden');
  branch('server', '5xx', 'status !== undefined && status >= 500', 'common.error');

  // Solo un aviso distingue la lectura que ya enseñaba datos: si todo navega, esos parámetros sobran (F62).
  const asks = branches.some((lines) => lines.includes('background'));

  const members = [];
  if (reportsErrors(model)) {
    uses.add('toast').add('common');
    members.push(`  /** An action failed and its spec says nothing (no on.error): the app's policy, else the common message. */
  readonly reportError = (error: unknown): void => {
    if (!this.#apply(error${asks ? ', false, false' : ''})) this.#toasts.show(common.error, 'error');
  };

  /** A read failed (QueryCache.onError): navigations always; a toast only if it had data (a refetch failed). */
  readonly reportReadError = (error: unknown, ${asks ? 'hadData' : '_hadData'}: boolean): void => {
    this.#apply(error${asks ? ', true, hadData' : ''});
  };

  /** Applies the policy to a failure: true if it did something. A read that never loaded already shows its error. */
  #apply(error: unknown${asks ? ', read: boolean, background: boolean' : ''}): boolean {
    const status = statusOf(error);
${branches.join('\n')}
    return false;
  }`);
  }
  if (policy.unauthorized && model.auth?.signIn) {
    uses.add('router');
    const toast = policy.unauthorized.toast;
    if (toast) {
      uses.add('toast');
      constants.push(`/** What an expired session says (errors.401). */\nconst EXPIRED_TEXT = ${textOf('unauthorized', 'toast', "''")};`);
    }
    members.push(`  /** errors.401: a session that could not be renewed is gone. The guards run again and send the user of an authenticated page to the login page, back here afterwards. */
  readonly sessionExpired = (): void => {${toast ? "\n    this.#toasts.show(EXPIRED_TEXT, 'warning');" : ''}
    // Its reads start before the page shows: the address may still be the previous one.
    const target = this.#router.currentNavigation()?.finalUrl ?? this.#router.url;
    void this.#router.navigateByUrl(target, { onSameUrlNavigation: 'reload', replaceUrl: true, info: 'session-expired' });
  };`);
  }
  const offline = policy.offline;
  let constructor = '';
  if (offline) {
    const field = 'banner' in offline ? 'banner' : 'toast';
    if (!own('offline', field)) uses.add('common');
    constants.push(`/** The notice without a connection (errors.offline). */\nexport const OFFLINE_TEXT = ${textOf('offline', field, 'common.offline')};`);
    if (field === 'toast') {
      uses.add('toast').add('offline');
      constructor = `  constructor() {
    // errors.offline: toast: losing the connection says so once.
    fromEvent(window, 'offline')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#toasts.show(OFFLINE_TEXT, 'warning'));
  }`;
    }
  }

  const fields = [uses.has('router') ? '  readonly #router = inject(Router);' : null, uses.has('toast') ? '  readonly #toasts = inject(ToastStore);' : null].filter(Boolean);
  const imports = [
    `import { Injectable${fields.length ? ', inject' : ''} } from '@angular/core';`,
    uses.has('offline') ? "import { takeUntilDestroyed } from '@angular/core/rxjs-interop';" : null,
    uses.has('router') ? "import { Router } from '@angular/router';" : null,
    uses.has('offline') ? "import { fromEvent } from 'rxjs';" : null,
    uses.has('common') ? `import { messages as common } from ${str(relativeImport(ERRORS_FILE, 'src/common/messages.ts'))};` : null,
    uses.has('toast') ? `import { ToastStore } from ${str(relativeImport(ERRORS_FILE, 'src/common/stores/toast.store.ts'))};` : null,
    reportsErrors(model) ? "import { statusOf } from './http';" : null,
    multiLocale(model) && constants.some((c) => c.includes('localized(')) ? `import { localized } from ${str(relativeImport(ERRORS_FILE, I18N_FILE))};` : null
  ].filter(Boolean);
  return generated(
    ERRORS_FILE,
    `${HEADER(model.name)}${imports.join('\n')}
${constants.length ? `\n${constants.join('\n\n')}\n` : ''}
/** What the app does with a failure nothing else handles (errors in app.feel.yaml). */
@Injectable({ providedIn: 'root' })
export class ErrorPolicy {
${[fields.join('\n'), constructor, ...members].filter(Boolean).join('\n\n')}
}
`
  );
}

export function errorsFiles(model) {
  if (!model.errors) return [];
  return [
    errorsLib(model),
    ...(offlineBanner(model) ? [asset(model, 'src/common/lib/online.ts'), asset(model, OFFLINE_BANNER_FILE, { owner: 'agent' })] : [])
  ];
}
