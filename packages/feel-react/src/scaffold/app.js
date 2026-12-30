// El shell de la app: bootstrap, providers, contexto del router, QueryClient, entorno tipado,
// guardas de acceso y los stores globales (sesión y preferencias de interfaz). Es lo único que
// carga la primera vista: el código de los módulos llega en sus propios chunks.

import { motionOf } from '@feel-system/feel-core/gen';
import { authFiles, authOf } from './auth.js';
import { OFFLINE_BANNER_FILE, notificationsRegion, offlineBanner, reportsErrors } from './errors.js';
import { usesFeatures } from './features.js';
import { commonMessagesContent, i18nFiles } from './i18n.js';
import { WEB, storageImport } from './platform.js';
import { generated, relativeImport, seed } from './render.js';

export function appFiles(model, { header }) {
  const auth = authOf(model);
  // Con auth.me, la sesión guardada se confirma antes de pintar; con solo auth.refresh, auth.gen.ts se carga
  // al arrancar para que el primer 401 ya sepa renovarla.
  const authImport = auth?.ops.me
    ? "\nimport { restoreSession } from './common/lib/auth.gen';"
    : auth?.ops.refresh
      ? "\nimport './common/lib/auth.gen';"
      : '';
  const restore = auth?.ops.me ? '\n// The stored session is confirmed (and its roles refreshed) before the guards read it.\nawait restoreSession();\n' : '';
  const main = `${header}import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Providers } from './app/providers';
import './app/theme/theme.css';${motionOf(model) ? "\nimport './app/theme/motion.gen.css';" : ''}${authImport}
import { env } from './common/lib/env';

// The backend answers from MSW mocks (VITE_API_MOCKS=true): loaded on demand, never in the shell chunk.
// virtual:msw comes from the msw() Vite plugin, which also emits the worker script into the build.
if (env.apiMocks) {
  const [{ network }, { handlers }] = await Promise.all([import('virtual:msw'), import('./app/mocks.gen')]);
  network.configure({ handlers: [...handlers], onUnhandledFrame: 'bypass' });
  await network.enable();
}
${restore}
const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element in index.html');

createRoot(container).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
);
`;

  // errors.offline: banner (D9): sin región notifications en ningún layout, el aviso va encima de todo.
  const banner = offlineBanner(model) && !notificationsRegion(model);
  const providers = `${header}import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { ConfirmDialog } from '../common/components/confirm-dialog/confirm-dialog';${banner ? `\nimport { OfflineBanner } from '../${OFFLINE_BANNER_FILE.slice(4, -4)}';` : ''}
import { Toaster } from '../common/components/toaster/toaster';
import { useThemeSync } from '../common/hooks/use-theme-sync';
import { queryClient } from './query-client';
import { router } from './router.gen';

export function Providers() {
  useThemeSync();
  return (
    <QueryClientProvider client={queryClient}>${banner ? '\n      <OfflineBanner />' : ''}
      <RouterProvider router={router} />
      <Toaster />
      <ConfirmDialog />
    </QueryClientProvider>
  );
}
`;

  const routerContext = `${header}import type { QueryClient } from '@tanstack/react-query';
import type { SessionState } from '../common/stores/session.store';

/** Dependencies every route receives: loaders prefetch with queryClient, guards read the session. */
export interface RouterContext {
  queryClient: QueryClient;
  session: () => SessionState;
}
`;

  // errors (D9): una lectura que falla pasa por la política (navegar o, si ya tenía datos, avisar).
  const reads = reportsErrors(model);
  const queryClientFile = `${header}import { ${reads ? 'QueryCache, ' : ''}QueryClient } from '@tanstack/react-query';${reads ? "\nimport { reportReadError } from '../common/lib/errors.gen';" : ''}
import { ApiError } from '../common/lib/http';

/** HTTP status of a failed request; undefined for network failures and timeouts. */
const statusOf = (error: unknown): number | undefined => (error instanceof ApiError ? error.status : undefined);

export const queryClient = new QueryClient({${reads ? `
  // A read that fails follows the error policy of the app (errors): it may leave for a page or, after a refetch, say so.
  queryCache: new QueryCache({
    onError: (error, query) => reportReadError(error, query.state.data !== undefined),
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
`;

  // features (D10): VITE_FEATURES, las flags encendidas en este build (sin declarar, las de por defecto).
  const flags = usesFeatures(model);
  const env = `${header}import { z } from 'zod';

const schema = z.object({
  VITE_API_BASE_URL: z.string().default('/api'),
  VITE_API_MOCKS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),${flags ? `
  /** Feature flags on in this build, comma-separated ids; unset: the defaults of the spec. */
  VITE_FEATURES: z.string().optional(),` : ''}
});

const parsed = schema.parse(import.meta.env);

/** Typed, validated environment. Never read import.meta.env elsewhere. */
export const env = {
  apiBaseUrl: parsed.VITE_API_BASE_URL,
  apiMocks: parsed.VITE_API_MOCKS,${flags ? `
  features:
    parsed.VITE_FEATURES === undefined
      ? null
      : parsed.VITE_FEATURES.split(',')
          .map((feature) => feature.trim())
          .filter(Boolean),` : ''}
} as const;
`;

  const pathOf = (ref) => (ref ? (model.page(ref)?.path ?? null) : null);
  const loginPath = pathOf(model.routing.login);
  const forbiddenPath = pathOf(model.routing.forbidden);
  const guards = `${header}import { notFound, redirect, type ParsedLocation } from '@tanstack/react-router';
import { type Access, canAccess } from '../common/stores/session.store';
import type { RouterContext } from './router-context';

/** Where an anonymous visitor of an authenticated page is sent (routing.login). */
export const LOGIN_PATH: string | null = ${loginPath ? `'${loginPath}'` : 'null'};

/** Where a signed-in user without the role or the permissions of a page is sent (routing.forbidden). */
export const FORBIDDEN_PATH: string | null = ${forbiddenPath ? `'${forbiddenPath}'` : 'null'};

/**
 * Route guard (beforeLoad). Anonymous users go to the login page with a return URL; signed-in users
 * without one of the roles or all the permissions go to the forbidden page (403) or, without one, get a
 * not-found, so the page does not reveal it exists.
 */
export function requireAccess(context: RouterContext, location: ParsedLocation, access: Access & { authenticated: boolean }): void {
  if (!access.authenticated) return;
  const { user } = context.session();
  if (!user) {
    if (!LOGIN_PATH) throw notFound();
    throw redirect({ href: \`\${LOGIN_PATH}?redirect=\${encodeURIComponent(location.href)}\` });
  }
  if (!canAccess(user, access)) {
    if (!FORBIDDEN_PATH) throw notFound();
    throw redirect({ href: FORBIDDEN_PATH });
  }
}
`;

  const uiStore = `${header}import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeMode } from '../lib/themes.gen';

export interface UiState {
  theme: ThemeMode;
  sidebarOpen: boolean;
  /** Columns the user chose to show, per table ("<module>/<page>#<section>"). */
  columns: Record<string, string[]>;
  setTheme: (theme: ThemeMode) => void;
  toggleSidebar: () => void;
  setColumns: (table: string, fields: string[]) => void;
}

/** Interface preferences. Select single fields: useUiStore((s) => s.theme). */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      sidebarOpen: false,
      columns: {},
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setColumns: (table, fields) => set((state) => ({ columns: { ...state.columns, [table]: fields } })),
    }),
    { name: '${model.name}.ui', partialize: (state) => ({ theme: state.theme, columns: state.columns }) },
  ),
);
`;

  const themeSync = `${header}import { useEffect } from 'react';
import { THEMES } from '../lib/themes.gen';
import { useUiStore } from '../stores/ui.store';

/** Applies the selected theme to <html data-theme>. 'system' leaves it to prefers-color-scheme. */
export function useThemeSync(): void {
  const theme = useUiStore((state) => state.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = THEMES[theme];
  }, [theme]);
}
`;

  const cn = `${header}import { clsx, type ClassValue } from 'clsx';

/** Joins class names. Classes must be literal strings so Tailwind can see them. */
export const cn = (...values: ClassValue[]): string => clsx(values);
`;

  const rootLayout = `${header}import { Outlet } from '@tanstack/react-router';

export function RootLayout() {
  return <Outlet />;
}
`;

  const fallbacks = `${header}import type { ErrorComponentProps } from '@tanstack/react-router';
import { messages } from '../messages';

export function PendingView() {
  return (
    <div className="flex justify-center p-8" role="status" aria-live="polite">
      <span className="loading loading-spinner loading-lg" />
      <span className="sr-only">{messages.loading}</span>
    </div>
  );
}

export function ErrorView({ reset }: ErrorComponentProps) {
  return (
    <div role="alert" className="alert alert-error m-4">
      <span>{messages.error}</span>
      <button type="button" className="btn btn-sm" onClick={reset}>
        {messages.retry}
      </button>
    </div>
  );
}

export function NotFoundView() {
  return (
    <div className="hero min-h-96">
      <div className="hero-content text-center">
        <h1 className="text-2xl font-bold">{messages.notFound}</h1>
      </div>
    </div>
  );
}
`;

  const commonMessages = commonMessagesContent(model);

  const testSetup = `${header}import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

// Pages load lazily: the first render of a route transforms its chunk, which can exceed the default 1 s.
configure({ asyncUtilTimeout: 5000 });

// Every test runs against the mocked backend; a request nobody mocks fails the test.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  // Without the globals of Vitest, Testing Library does not unmount by itself: a page would outlive its test.
  cleanup();
  server.resetHandlers();
});
afterAll(async () => {
  server.close();
  // The work React had already scheduled runs while there is still a window.
  await new Promise((resolve) => setTimeout(resolve, 0));
});

// jsdom has no scrolling; the router restores the scroll position on every navigation.
window.scrollTo = () => {};
`;

  return [
    generated('src/main.tsx', main),
    generated('src/app/providers.tsx', providers),
    generated('src/app/router-context.ts', routerContext),
    generated('src/app/query-client.ts', queryClientFile),
    generated('src/common/lib/env.ts', env),
    generated('src/app/guards.ts', guards),
    generated('src/app/root-layout.tsx', rootLayout),
    sessionStoreFile(model, { header }),
    ...authFiles(model),
    generated('src/common/stores/ui.store.ts', uiStore),
    generated('src/common/hooks/use-theme-sync.ts', themeSync),
    generated('src/common/lib/cn.ts', cn),
    generated('src/common/components/route-fallbacks.tsx', fallbacks),
    seed('src/common/messages.ts', commonMessages),
    ...i18nFiles(model),
    generated('src/test/setup.ts', testSetup)
  ];
}

export const SESSION_STORE_FILE = 'src/common/stores/session.store.ts';

/** El store de la sesión (usuario y token), persistido en el almacenamiento de la plataforma. */
export function sessionStoreFile(model, { header, platform = WEB }) {
  const auth = authOf(model);
  // auth.token.storage: local sobrevive a cerrar el navegador; session y cookie (solo el usuario: el token no
  // llega al cliente), hasta cerrar la pestaña.
  const storage = platform.storage(auth?.token.storage === 'local' ? 'local' : 'session', 'session');
  return generated(
    SESSION_STORE_FILE,
    `${header}import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';${storageImport(storage, relativeImport, SESSION_STORE_FILE)}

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
  signIn: (user: SessionUser, token: string | null) => void;
  setToken: (token: string | null) => void;
  signOut: () => void;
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

/** Client session. Server data never lives here: it belongs to TanStack Query. */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      signIn: (user, token) => set({ user, token }),
      setToken: (token) => set({ token }),
      signOut: () => set({ user: null, token: null }),
    }),
    { name: '${model.name}.session', storage: createJSONStorage(() => ${storage.expression}) },
  ),
);
`
  );
}
