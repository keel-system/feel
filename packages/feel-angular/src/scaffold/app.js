// El shell de la app: arranque, configuración, componente raíz, QueryClient, entorno, guardas de acceso y los stores
// globales. Es lo único que carga la primera vista: el código de los módulos llega en sus propios chunks.

import { motionOf } from '@feel-system/feel-core/gen';
import { authFiles, authOf } from './auth.js';
import { NOT_FOUND_URL } from './router.js';
import { ERRORS_FILE, OFFLINE_BANNER_FILE, notificationsRegion, offlineBanner, offlineToast, reportsErrors } from './errors.js';
import { usesFeatures, usesTracking } from './features.js';
import { commonMessagesContent, i18nFiles } from './i18n.js';
import { SESSION_STORE_FILE, asset, component, generated, seed, str } from './render.js';

const noExt = (file) => file.replace(/^src\//, '').replace(/\.ts$/, '');

/** Conecta las transiciones de página (D19) con el router: decide pageMotion, y Angular captura y cambia la página. */
const viewTransitions = (header) => `${header}import type { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';
import { pageMotion } from '../common/lib/motion.gen';

/** The address of a route tree, down to the subroute shown. */
function addressOf(route: ActivatedRouteSnapshot): string {
  const leaf = (at: ActivatedRouteSnapshot): ActivatedRouteSnapshot => (at.firstChild ? leaf(at.firstChild) : at);
  return '/' + leaf(route).pathFromRoot.flatMap((at) => at.url.map((segment) => segment.path)).join('/');
}

/** Runs in every navigation: the page changes the way the design says (motion), or at once. */
export function animatePage({ transition, from, to }: ViewTransitionInfo) {
  const motion = pageMotion(addressOf(from.root), addressOf(to.root));
  if (motion) (transition as { types?: Set<string> }).types?.add(\`feel-\${motion}\`);
  else transition.skipTransition();
}
`;

export function appFiles(model, { header }) {
  const auth = authOf(model);
  const moves = Boolean(motionOf(model)?.outlets.length);
  const main = `${header}import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { environment } from './environments/environment';

// The MSW mocks (development environment) answer before the first request; a production build does not contain them.
if (environment.startMocks) await environment.startMocks();

await bootstrapApplication(App, appConfig);
`;

  const reads = reportsErrors(model);
  // errors.offline: banner (D9): sin región notifications en ningún layout, el aviso va encima de todo.
  const banner = offlineBanner(model) && !notificationsRegion(model);
  const events = usesTracking(model);
  const toast = offlineToast(model);
  const app = `${header}import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { ConfirmDialog } from '../common/components/confirm-dialog/confirm-dialog';
${banner ? `import { OfflineBanner } from '../${noExt(OFFLINE_BANNER_FILE)}';\n` : ''}import { PendingView } from '../common/components/route-fallbacks';
import { Toaster } from '../common/components/toaster/toaster';
${toast ? `import { ErrorPolicy } from '../${noExt(ERRORS_FILE)}';\n` : ''}import { syncTheme } from '../common/lib/theme-sync';
${events ? "import { watchPageEvents } from './page-events';\n" : ''}
${component({
  selector: 'app-root',
  name: 'App',
  imports: ['ConfirmDialog', 'PendingView', 'RouterOutlet', 'Toaster', ...(banner ? ['OfflineBanner'] : [])],
  template: `${banner ? '    <app-offline-banner />\n' : ''}    @if (!router.lastSuccessfulNavigation()) {
      <app-pending-view />
    }
    <router-outlet class="hidden" />
    <app-toaster />
    <app-confirm-dialog />`,
  body: `  protected readonly router = inject(Router);

  constructor() {
    syncTheme();${events ? '\n    watchPageEvents();' : ''}${toast ? '\n    // Listens to the connection from the start (errors.offline: toast).\n    inject(ErrorPolicy);' : ''}
  }`
})}`;

  const config = `${header}import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { type ApplicationConfig, ${auth?.ops.me ? 'inject, provideAppInitializer, ' : ''}provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withNavigationErrorHandler${moves ? ', withViewTransitions' : ''} } from '@angular/router';
import { provideTanStackQuery } from '@tanstack/angular-query';
${auth?.ops.me ? "import { AuthService } from '../common/lib/auth.gen';\n" : ''}import { sessionInterceptor } from '../common/lib/session.interceptor';
import { routes } from './app.routes.gen';
import { navigationFailed } from './guards';
import { createQueryClient } from './query-client';
${moves ? "import { animatePage } from './view-transitions';\n" : ''}
/** Zoneless (the default since Angular 21): signals say what to render again. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }), withNavigationErrorHandler(navigationFailed)${moves ? ', withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: animatePage })' : ''}),
    provideHttpClient(withInterceptors([sessionInterceptor])),
    provideTanStackQuery(createQueryClient),${
      auth?.ops.me
        ? `
    // The stored session is confirmed (and its roles refreshed) before the guards read it.
    provideAppInitializer(() => inject(AuthService).restoreSession()),`
        : ''
    }
  ],
};
`;

  const queryClient = `${header}${reads ? "import { inject } from '@angular/core';\n" : ''}import { ${reads ? 'QueryCache, ' : ''}QueryClient } from '@tanstack/angular-query';
${reads ? `import { ErrorPolicy } from '../${noExt(ERRORS_FILE)}';\n` : ''}import { statusOf } from '../common/lib/http';

/** The cache of the server data, created by provideTanStackQuery in an injection context. */
export function createQueryClient(): QueryClient {${reads ? '\n  const errors = inject(ErrorPolicy);' : ''}
  return new QueryClient({${reads ? `
    // A read that fails follows the error policy of the app (errors): it may leave for a page or, after a refetch, say so.
    queryCache: new QueryCache({
      onError: (error, query) => errors.reportReadError(error, query.state.data !== undefined),
    }),` : ''}
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx will not fix itself: retry only network failures and 5xx.
        retry: (failureCount, error) => {
          const status = statusOf(error);
          return failureCount < 2 && (status === undefined || status >= 500);
        },
        refetchOnWindowFocus: false,
      },
    },
  });
}
`;

  const env = `${header}import { environment } from '../../environments/environment';

/** The configuration of this build (src/environments). Never read the environment elsewhere. */
export const env = {
  apiBaseUrl: environment.apiBaseUrl,${usesFeatures(model) ? '\n  features: environment.features,' : ''}
} as const;
`;

  const pathOf = (ref) => (ref ? (model.page(ref)?.path ?? null) : null);
  const loginPath = pathOf(model.routing.login);
  const forbiddenPath = pathOf(model.routing.forbidden);
  const errorPath = pathOf(model.routing.error);
  const guards = `${header}import { inject } from '@angular/core';
import { type CanActivateFn, type NavigationError, RedirectCommand, Router } from '@angular/router';
import { type Access, SessionStore, canAccess } from '../common/stores/session.store';

/** Where an anonymous visitor of an authenticated page is sent (routing.login). */
export const LOGIN_PATH: string | null = ${loginPath ? str(loginPath) : 'null'};

/** Where a signed-in user without the role or the permissions of a page is sent (routing.forbidden). */
export const FORBIDDEN_PATH: string | null = ${forbiddenPath ? str(forbiddenPath) : 'null'};

/** An address no page has: it shows the not-found page. */
const NOT_FOUND_URL = '${NOT_FOUND_URL}';

/** What shows when a route cannot be entered (${errorPath ? 'routing.error' : 'a chunk that did not load'}). */
const ERROR_URL = ${str(errorPath && !errorPath.includes(':') ? errorPath : '/__error')};

/**
 * Route guard (canActivate). Anonymous users go to the login page with a return URL; signed-in users without one of
 * the roles or all the permissions go to the forbidden page (403) or, without one, get a not-found, so the page does not
 * reveal it exists.
 */
export const requireAccess =
  (access: Access & { authenticated: boolean }): CanActivateFn =>
  (_route, state) => {
    if (!access.authenticated) return true;
    const router = inject(Router);
    const user = inject(SessionStore).user();
    // The address stays: only what shows changes.
    const notFound = () => new RedirectCommand(router.parseUrl(NOT_FOUND_URL), { browserUrl: state.url });
    if (!user) return LOGIN_PATH ? router.createUrlTree([LOGIN_PATH], { queryParams: { redirect: state.url } }) : notFound();
    if (!canAccess(user, access)) return FORBIDDEN_PATH ? router.parseUrl(FORBIDDEN_PATH) : notFound();
    return true;
  };

/** A navigation that fails (a chunk that does not load) shows the error page at the same address. */
export function navigationFailed(event: NavigationError): RedirectCommand | undefined {
  console.error(event.error);
  // The error page itself failed: nothing else to show.
  if (event.url.startsWith(ERROR_URL)) return undefined;
  return new RedirectCommand(inject(Router).parseUrl(ERROR_URL), { browserUrl: event.url });
}
`;

  const testSetup = `${header}import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/dom';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

// Pages load lazily: the first render of a route transforms its chunk, which can exceed the default 1 s.
configure({ asyncUtilTimeout: 5000 });

// Every test runs against the mocked backend; a request nobody mocks fails the test.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// jsdom has no scrolling; the router restores the scroll position on every navigation.
window.scrollTo = () => {};
`;

  return [
    generated('src/main.ts', main),
    generated('src/app/app.ts', app),
    generated('src/app/app.config.ts', config),
    generated('src/app/query-client.ts', queryClient),
    ...(moves ? [generated('src/app/view-transitions.ts', viewTransitions(header))] : []),
    generated('src/app/guards.ts', guards),
    asset(model, 'src/app/start-mocks.ts'),
    ...(events ? [asset(model, 'src/app/page-events.ts')] : []),
    generated('src/common/lib/env.ts', env),
    sessionStoreFile(model, { header }),
    ...authFiles(model),
    ...['stores/ui.store.ts', 'stores/toast.store.ts', 'stores/confirm.store.ts', 'lib/theme-sync.ts', 'lib/cn.ts', 'lib/storage.ts', 'lib/navigation.ts', 'components/route-fallbacks.ts'].map((file) =>
      asset(model, `src/common/${file}`)
    ),
    seed('src/common/messages.ts', commonMessagesContent(model)),
    ...i18nFiles(model),
    generated('src/test/setup.ts', testSetup)
  ];
}

/** El store de la sesión (usuario y token), guardado según auth.token.storage. */
function sessionStoreFile(model, { header }) {
  // local sobrevive a cerrar el navegador; session y cookie (solo el usuario: el token no llega al cliente), hasta cerrar la pestaña.
  const storage = authOf(model)?.token.storage === 'local' ? 'localStorage' : 'sessionStorage';
  return generated(
    SESSION_STORE_FILE,
    `${header}import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { withStorage } from '../lib/storage';

export interface SessionUser {
  id: string;
  name: string;
  roles: string[];
  permissions: string[];
}

export interface SessionState {
  user: SessionUser | null;
  /** Bearer token; null with a cookie session (httpOnly) or before signing in. */
  token: string | null;
}

/** What a page, a navigation entry or an action asks for: one of the roles and all the permissions. */
export interface Access {
  roles: readonly string[];
  permissions: readonly string[];
}

/** Whether the user may see something that needs these roles (any of them) and permissions (all of them). */
export function canAccess(user: SessionUser | null, { roles, permissions }: Access): boolean {
  if (!user) return roles.length === 0 && permissions.length === 0;
  const hasRole = roles.length === 0 || roles.some((role) => user.roles.includes(role));
  return hasRole && permissions.every((permission) => user.permissions.includes(permission));
}

const signedOut: SessionState = { user: null, token: null };

/** Client session. Server data never lives here: it belongs to TanStack Query. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(signedOut),
  withStorage<SessionState>('${model.name}.session', () => ${storage}),
  withMethods((store) => ({
    signIn: (user: SessionUser, token: string | null) => patchState(store, { user, token }),
    setToken: (token: string | null) => patchState(store, { token }),
    signOut: () => patchState(store, signedOut),
  })),
);
`
  );
}
