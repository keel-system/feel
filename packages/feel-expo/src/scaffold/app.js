// El shell de la app móvil: el layout raíz de Expo Router (providers, splash hasta tener la sesión), el
// QueryClient, el entorno tipado, el almacenamiento (MMKV, SecureStore, memoria) y la guarda de acceso. Junto a
// ellos, lo que se comparte con feel-react (capa de API, sesión, estado declarado…) con la plataforma nativa.

import { authOf, reportsErrors } from '@feel-system/feel-react/shared';
import { STORAGE_FILE } from './platform.js';
import { pushOf } from './push.js';
import { HEADER, ROUTES_DIR, generated, seed, str } from './render.js';

export const ENV_FILE = 'src/common/lib/env.ts';
export const QUERY_CLIENT_FILE = 'src/common/lib/query-client.ts';
export const GUARD_FILE = 'src/common/navigation/guard.tsx';
export const NOT_FOUND_FILE = 'src/common/navigation/not-found.tsx';

function storageFile(model) {
  return generated(
    STORAGE_FILE,
    `${HEADER(model.name)}// Where the persisted stores live (zustand \`persist\` + createJSONStorage). Never use AsyncStorage or
// the browser's storage directly: pick one of these by what the data is.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

const mmkv = createMMKV({ id: '${model.name}' });

/** Fast, synchronous storage on the device (MMKV; the browser's storage on the web): client state that survives a restart. */
export const appStorage: StateStorage = {
  getItem: (name) => mmkv.getString(name) ?? null,
  setItem: (name, value) => mmkv.set(name, value),
  removeItem: (name) => {
    mmkv.remove(name);
  },
};

/** Encrypted storage (Keychain / Keystore) for secrets such as the session token. The web has none: appStorage. */
export const secureStorage: StateStorage =
  Platform.OS === 'web'
    ? appStorage
    : {
        getItem: (name) => SecureStore.getItemAsync(name),
        setItem: (name, value) => SecureStore.setItemAsync(name, value),
        removeItem: (name) => SecureStore.deleteItemAsync(name),
      };

const memory = new Map<string, string>();

/** Kept while the app runs: the mobile counterpart of a browser tab's session storage (on the web, that one). */
export const memoryStorage: StateStorage =
  Platform.OS === 'web'
    ? {
        getItem: (name) => globalThis.sessionStorage?.getItem(name) ?? null,
        setItem: (name, value) => globalThis.sessionStorage?.setItem(name, value),
        removeItem: (name) => globalThis.sessionStorage?.removeItem(name),
      }
    : {
        getItem: (name) => memory.get(name) ?? null,
        setItem: (name, value) => {
          memory.set(name, value);
        },
        removeItem: (name) => {
          memory.delete(name);
        },
      };
`
  );
}

function envFile(model) {
  return generated(
    ENV_FILE,
    `${HEADER(model.name)}import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { z } from 'zod';

/** Port of the stateful mock server (npm run mocks). */
const MOCKS_PORT = 4318;

// EXPO_PUBLIC_* values are inlined at build time: each one must be read by its full name, never dynamically.
const schema = z.object({
  EXPO_PUBLIC_API_BASE_URL: z.string().url().optional(),
  EXPO_PUBLIC_API_MOCKS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  /** Feature flags on in this build, comma-separated ids; unset: the defaults of the spec. */
  EXPO_PUBLIC_FEATURES: z.string().optional(),
  /** The e2e build of eas.json (Maestro): always the mock server, whatever the environment says. */
  EXPO_PUBLIC_E2E: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /** Where errors and crashes are reported (Sentry); unset: nothing is sent. */
  EXPO_PUBLIC_SENTRY_DSN: z.string().url().optional(),
});

const parsed = schema.parse({
  EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || undefined,
  EXPO_PUBLIC_API_MOCKS: process.env.EXPO_PUBLIC_API_MOCKS || undefined,
  EXPO_PUBLIC_FEATURES: process.env.EXPO_PUBLIC_FEATURES || undefined,
  EXPO_PUBLIC_E2E: process.env.EXPO_PUBLIC_E2E || undefined,
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN || undefined,
});

/**
 * The mock server runs on the computer that serves the app: in development the phone reaches it through the
 * same address it uses for Metro (hostUri), and the web through the page's host. A build without Metro (e2e) runs
 * in an emulator, which sees that computer at 10.0.2.2, or in an iOS simulator, which shares its localhost.
 */
function mocksUrl(): string {
  const host =
    Platform.OS === 'web'
      ? globalThis.location?.hostname
      : (Constants.expoConfig?.hostUri?.split(':')[0] ?? (Platform.OS === 'android' ? '10.0.2.2' : 'localhost'));
  return \`http://\${host || 'localhost'}:\${MOCKS_PORT}\`;
}

function apiBaseUrl(): string {
  if (parsed.EXPO_PUBLIC_E2E) return mocksUrl();
  if (parsed.EXPO_PUBLIC_API_BASE_URL) return parsed.EXPO_PUBLIC_API_BASE_URL;
  if (parsed.EXPO_PUBLIC_API_MOCKS) return mocksUrl();
  throw new Error('EXPO_PUBLIC_API_BASE_URL is required when EXPO_PUBLIC_API_MOCKS=false.');
}

/** Typed, validated environment. Never read process.env elsewhere. */
export const env = {
  apiBaseUrl: apiBaseUrl(),
  apiMocks: parsed.EXPO_PUBLIC_E2E || (!parsed.EXPO_PUBLIC_API_BASE_URL && parsed.EXPO_PUBLIC_API_MOCKS),
  features:
    parsed.EXPO_PUBLIC_FEATURES === undefined
      ? null
      : parsed.EXPO_PUBLIC_FEATURES.split(',')
          .map((feature) => feature.trim())
          .filter(Boolean),
  sentryDsn: parsed.EXPO_PUBLIC_SENTRY_DSN ?? null,
} as const;
`
  );
}

export const OBSERVABILITY_FILE = 'src/common/lib/observability.ts';
export const ERROR_BOUNDARY_FILE = 'src/common/navigation/error-boundary.tsx';

/**
 * Errores y caídas con Sentry (E10): se inicia al cargar el layout raíz y no envía nada sin EXPO_PUBLIC_SENTRY_DSN ni
 * en desarrollo. El entorno es el canal de EAS (preview, production) y cada evento lleva la actualización que corría,
 * para distinguir una actualización mala de un build malo. Con auth, el usuario va solo por su id.
 */
function observabilityFiles(model) {
  const auth = Boolean(authOf(model));
  const lib = generated(
    OBSERVABILITY_FILE,
    `${HEADER(model.name)}// Errors and crashes (Sentry): docs/expo/11-observability.md. Nothing is sent without EXPO_PUBLIC_SENTRY_DSN.
import * as Sentry from '@sentry/react-native';
import { useNavigationContainerRef } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Platform } from 'react-native';
${auth ? "import { useSessionStore } from '../stores/session.store';\n" : ''}import { env } from './env';

const navigation = Sentry.reactNavigationIntegration({ enableTimeToInitialDisplay: Platform.OS !== 'web' });

Sentry.init({
  dsn: env.sentryDsn ?? undefined,
  enabled: Boolean(env.sentryDsn) && !__DEV__,
  // The channel of the build: preview or production (EAS Update); a development build has none.
  environment: Updates.channel || 'development',
  // No personal data by default (IP, cookies, request bodies)${auth ? ': the signed-in user goes by id only' : ''}.
  sendDefaultPii: false,
  // A sample of the screens and requests, for their timings (Performance in Sentry).
  tracesSampleRate: 0.2,
  integrations: [navigation],
});

// Which JavaScript was running, the one inside the build or an update: a bad update is rolled back, a bad build is not.
Sentry.setTags({
  'expo.update': Updates.isEmbeddedLaunch ? 'embedded' : (Updates.updateId ?? 'unknown'),
  'expo.runtime': Updates.runtimeVersion ?? 'unknown',
});
${
  auth
    ? `
// Who had the error, by id: enough to find their events, nothing else about them.
useSessionStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) Sentry.setUser(state.user ? { id: state.user.id } : null);
});
`
    : ''
}
/** Wraps the root layout: touches and the render of the whole tree reach Sentry. */
export const withErrorReporting = Sentry.wrap;

/** Reports an error that the app caught and handled (a screen that failed to render, a failed background task). */
export function reportError(error: unknown): void {
  Sentry.captureException(error);
}

/** Called once by the root layout: every screen change becomes a breadcrumb and a timing in Sentry. */
export function useNavigationTracing(): void {
  const ref = useNavigationContainerRef();
  useEffect(() => {
    if (ref) navigation.registerNavigationContainer(ref);
  }, [ref]);
}
`
  );
  const boundary = generated(
    ERROR_BOUNDARY_FILE,
    `${HEADER(model.name)}import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ThemeProvider } from '../../theme/theme-provider';
import { reportError } from '../lib/observability';
import { messages } from '../messages';

/**
 * What the app shows when a screen fails to render (the ErrorBoundary of the root layout, Expo Router): the error goes
 * to Sentry and the user can try again. It replaces the whole tree, so it brings its own theme.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return (
    <ThemeProvider>
      <View className="flex-1 items-center justify-center gap-4 bg-base-100 p-6">
        <Text role="alert" className="text-center text-lg font-semibold text-base-content">
          {messages.error}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => void retry()} className="rounded-field bg-primary px-4 py-3">
          <Text className="font-semibold text-primary-content">{messages.retry}</Text>
        </Pressable>
      </View>
    </ThemeProvider>
  );
}
`
  );
  return [lib, boundary];
}

export const UPDATES_FILE = 'src/common/lib/updates.ts';

/**
 * EAS Update: además de al arrancar (lo que hace expo-updates solo), la app busca una actualización al volver al
 * primer plano, como mucho cada 15 minutos. La descarga y la aplica en el siguiente arranque: nunca recarga la
 * pantalla con el usuario dentro.
 */
function updatesFile(model) {
  return generated(
    UPDATES_FILE,
    `${HEADER(model.name)}// Over-the-air updates (EAS Update): docs/expo/08-updates.md.
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** At most one check every 15 minutes: coming back to the app is frequent, an update is not. */
const INTERVAL = 15 * 60_000;
let lastCheck = 0;

/**
 * Downloads the update of this build's channel, if there is one. It is applied on the next launch (expo-updates
 * also checks on every launch): the screen is never reloaded while the user is in it.
 */
export async function fetchUpdate(): Promise<boolean> {
  // Development builds load the code from Metro and the web has no updates.
  if (__DEV__ || !Updates.isEnabled || Date.now() - lastCheck < INTERVAL) return false;
  lastCheck = Date.now();
  try {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (!isAvailable) return false;
    await Updates.fetchUpdateAsync();
    return true;
  } catch {
    // Offline, or the update server did not answer: the next time the app comes back.
    return false;
  }
}

/** Mounted once in the root layout: looks for an update every time the app comes back to the foreground. */
export function AppUpdates(): null {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void fetchUpdate();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
`
  );
}

export const ONLINE_FILE = 'src/common/hooks/use-online.ts';
export const OFFLINE_BANNER_FILE = 'src/common/components/offline-banner/offline-banner.tsx';

/** El aviso sin conexión del diseño (errors.offline): 'banner', 'toast' o null. */
const offlineNotice = (model) => {
  const offline = model.errors?.offline;
  if (!offline) return null;
  return 'banner' in offline ? 'banner' : 'toast';
};

function queryClientFile(model) {
  const reports = reportsErrors(model);
  const offline = Boolean(model.errors?.offline);
  return generated(
    QUERY_CLIENT_FILE,
    `${HEADER(model.name)}${offline ? "import NetInfo from '@react-native-community/netinfo';\n" : ''}import { focusManager, ${offline ? 'onlineManager, ' : ''}${reports ? 'QueryCache, ' : ''}QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
${reports ? "import { reportReadError } from './errors.gen';\n" : ''}import { ApiError } from './http';

// On a phone "focus" is the app coming back to the foreground: queries marked stale refetch then.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (state) => handleFocus(state === 'active'));
    return () => subscription.remove();
  });
}
${
  offline
    ? `
// errors.offline: without a connection queries wait (and refetch when it comes back) instead of failing. On a phone
// NetInfo tells; on the web, the browser's online / offline events (Query's own listener; NetInfo's web module only
// follows navigator.connection, which does not change when the browser goes offline).
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)));
}
`
    : ''
}
/** HTTP status of a failed request; undefined for network failures and timeouts. */
const statusOf = (error: unknown): number | undefined => (error instanceof ApiError ? error.status : undefined);

/** The cache of server data. Server data never lives in a Zustand store. */
export const queryClient = new QueryClient({${
      reports
        ? `
  // A read that fails follows the error policy of the app (errors): it may leave for a page or, after a refetch, say so.
  queryCache: new QueryCache({
    onError: (error, query) => reportReadError(error, query.state.data !== undefined),
  }),`
        : ''
    }
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx will not fix itself: retry only network failures and 5xx.
      retry: (failureCount, error) => {
        const status = statusOf(error);
        return failureCount < 2 && (status === undefined || status >= 500);
      },
    },
  },
});
`
  );
}

function rootLayout(model) {
  const auth = Boolean(authOf(model));
  const errors = Boolean(model.errors);
  const notice = offlineNotice(model);
  const push = Boolean(pushOf(model));
  const imports = [
    "import { QueryClientProvider } from '@tanstack/react-query';",
    `import { ${errors ? 'router, ' : ''}Stack${errors ? ', type Href' : ''} } from 'expo-router';`,
    "import * as SplashScreen from 'expo-splash-screen';",
    "import { StatusBar } from 'expo-status-bar';",
    `import { useEffect, ${auth ? 'useState, ' : ''}useSyncExternalStore } from 'react';`,
    "import { ConfirmDialog } from '../common/components/confirm-dialog/confirm-dialog';",
    notice === 'banner' ? "import { OfflineBanner } from '../common/components/offline-banner/offline-banner';" : null,
    "import { Toaster } from '../common/components/toaster/toaster';",
    notice === 'toast' ? "import { useOnline } from '../common/hooks/use-online';" : null,
    auth ? "import { restoreSession } from '../common/lib/auth.gen';" : null,
    errors ? `import { ${notice === 'toast' ? 'OFFLINE_TEXT, ' : ''}routeErrorsWith } from '../common/lib/errors.gen';` : null,
    "import { useNavigationTracing, withErrorReporting } from '../common/lib/observability';",
    "import { queryClient } from '../common/lib/query-client';",
    "import { AppUpdates } from '../common/lib/updates';",
    "import { useSessionStore } from '../common/stores/session.store';",
    push ? "import { PushNotifications } from '../notifications/push.gen';" : null,
    notice === 'toast' ? "import { useToastStore } from '../common/stores/toast.store';" : null,
    "import { ThemeProvider } from '../theme/theme-provider';"
  ].filter(Boolean);
  const blocks = [];
  if (errors) {
    blocks.push(`// The error policy (errors) leaves for its pages replacing the one that failed. The guards are components that read
// the session, so an expired session needs nothing else: the screen shows the login page.
routeErrorsWith({
  navigate: async (href) => router.replace(href as Href),
  invalidate: async () => undefined,
});`);
  }
  const offlineToast =
    notice === 'toast'
      ? `
/** errors.offline: toast: losing the connection says so once. */
function OfflineToast() {
  const online = useOnline();
  useEffect(() => {
    if (!online) useToastStore.getState().show(OFFLINE_TEXT, 'warning');
  }, [online]);
  return null;
}
`
      : '';
  const ready = auth
    ? `  const hydrated = useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
  // Then the stored session is confirmed with the server (and its roles refreshed) before the guards read it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (hydrated) void restoreSession().finally(() => setReady(true));
  }, [hydrated]);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;`
    : `  const hydrated = useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
  useEffect(() => {
    if (hydrated) void SplashScreen.hideAsync();
  }, [hydrated]);
  if (!hydrated) return null;`;
  return generated(
    `${ROUTES_DIR}/_layout.tsx`,
    `${HEADER(model.name)}import '../global.css';
import '../common/lib/interop';

${imports.join('\n')}

void SplashScreen.preventAutoHideAsync();
${blocks.length ? `\n${blocks.join('\n\n')}\n` : ''}
/** The stored session is read (SecureStore is asynchronous) before the first screen: the guards need it. */
const subscribeHydration = (onChange: () => void) => useSessionStore.persist.onFinishHydration(onChange);
const isHydrated = () => useSessionStore.persist.hasHydrated();
${offlineToast}
// A screen that fails to render is reported and offers to try again.
export { ErrorBoundary } from '../common/navigation/error-boundary';

function RootLayout() {
  useNavigationTracing();
${ready}
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <StatusBar style="auto" />${notice === 'banner' ? '\n        <OfflineBanner />' : ''}${notice === 'toast' ? '\n        <OfflineToast />' : ''}
        <Stack screenOptions={{ headerShown: false }} />${push ? '\n        <PushNotifications />' : ''}
        <AppUpdates />
        <Toaster />
        <ConfirmDialog />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default withErrorReporting(RootLayout);
`
  );
}

/** Si hay conexión (errors.offline): lo que sabe el onlineManager de Query (NetInfo en el teléfono, el navegador en la web). */
function onlineFiles(model) {
  const notice = offlineNotice(model);
  if (!notice) return [];
  const hook = generated(
    ONLINE_FILE,
    `${HEADER(model.name)}import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

const online = () => onlineManager.isOnline();

/**
 * Whether the device has a connection, as the query client knows it (src/common/lib/query-client.ts: NetInfo on a
 * phone, the browser on the web), so the notice and the queries never disagree.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(onlineManager.subscribe.bind(onlineManager), online, online);
}
`
  );
  if (notice !== 'banner') return [hook];
  return [
    hook,
    seed(
      OFFLINE_BANNER_FILE,
      `import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnline } from '../../hooks/use-online';
import { OFFLINE_TEXT } from '../../lib/errors.gen';

/** The notice while there is no connection (errors.offline: banner), over the top of every screen. */
export function OfflineBanner() {
  const online = useOnline();
  const { top } = useSafeAreaInsets();
  if (online) return null;
  return (
    <View role="alert" className="bg-warning px-4 pb-2" style={{ paddingTop: top + 8 }}>
      <Text className="text-center text-sm font-semibold text-warning-content">{OFFLINE_TEXT}</Text>
    </View>
  );
}
`
    )
  ];
}

function guardFile(model) {
  const login = model.routing.login ? model.page(model.routing.login)?.path : null;
  const forbidden = model.routing.forbidden ? model.page(model.routing.forbidden)?.path : null;
  const literal = (value) => (value ? `'${value}'` : 'null');
  return generated(
    GUARD_FILE,
    `${HEADER(model.name)}import { Redirect, usePathname, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { canAccess, useSessionStore, type Access } from '../stores/session.store';
import { NotFound } from './not-found';

/** Where an anonymous user signs in (routing.login) and where a user without access goes (routing.forbidden). */
const LOGIN_PATH: string | null = ${literal(login)};
const FORBIDDEN_PATH: string | null = ${literal(forbidden)};

/** What a page asks for: a signed-in user, one of the roles and all the permissions. */
export interface PageAccess extends Access {
  authenticated: boolean;
}

/** Shows the page only to who may see it; the others go to the login (and back) or to the forbidden page. */
export function Guard({ access, children }: { access: PageAccess; children: ReactNode }) {
  const user = useSessionStore((state) => state.user);
  const pathname = usePathname();
  if (access.authenticated && !user) {
    if (!LOGIN_PATH) return <NotFound />;
    return <Redirect href={\`\${LOGIN_PATH}?redirect=\${encodeURIComponent(pathname)}\` as Href} />;
  }
  if (!canAccess(user, access)) {
    if (!FORBIDDEN_PATH) return <NotFound />;
    return <Redirect href={FORBIDDEN_PATH as Href} />;
  }
  return children;
}
`
  );
}

function notFoundFiles(model) {
  const component = generated(
    NOT_FOUND_FILE,
    `${HEADER(model.name)}import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { messages } from '../messages';

/** What an unknown address (or a page nobody may see, without a forbidden page) shows. */
export function NotFound() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-base-100 p-6">
      <Text accessibilityRole="header" className="text-2xl font-bold text-base-content">
        {messages.notFound}
      </Text>
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" className="rounded-field bg-primary px-4 py-3">
          <Text className="font-semibold text-primary-content">{messages.goHome}</Text>
        </Pressable>
      </Link>
    </View>
  );
}
`
  );
  const route = generated(
    `${ROUTES_DIR}/+not-found.tsx`,
    `${HEADER(model.name)}import { NotFound } from '../common/navigation/not-found';

export default function NotFoundRoute() {
  return <NotFound />;
}
`
  );
  return [component, route];
}

export const I18N_FILE = 'src/common/lib/i18n.ts';

/**
 * Los idiomas de la app (i18n del diseño): el de la carga es el primero del teléfono que la app ofrece. Lo leen los
 * formatos (format.ts) y los textos comunes (messages.ts), igual que en feel-react.
 */
function i18nFiles(model) {
  if (!model.i18n) return [];
  const { locales, currency, timeZone } = model.i18n;
  return [
    generated(
      I18N_FILE,
      `${HEADER(model.name)}import { getLocales } from 'expo-localization';

/** The languages of the app (i18n.locales): the texts of the spec are in the first one. */
export const LOCALES = [${locales.map(str).join(', ')}] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = ${str(locales[0])};

/** Currency of the values with format: currency (i18n.currency). */
export const CURRENCY = ${str(currency ?? 'USD')};
/** Time zone of the formatted dates (i18n.timeZone); undefined: the one of the phone. */
export const TIME_ZONE: string | undefined = ${timeZone ? str(timeZone) : 'undefined'};

/** The first language of the phone's settings that the app offers, else the default. */
function deviceLocale(): Locale {
  for (const { languageTag, languageCode } of getLocales()) {
    const match = LOCALES.find((locale) => locale === languageTag) ?? LOCALES.find((locale) => locale === languageCode);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/** The language of this launch: every text and format is read in it once. */
export const LOCALE: Locale = deviceLocale();

/** The value of the current language among those of every language: localized({ es: …, en: … }). */
export function localized<T>(values: Readonly<Record<Locale, T>>): T {
  return values[LOCALE];
}
`
    )
  ];
}

export function appFiles(model) {
  return [
    storageFile(model),
    envFile(model),
    queryClientFile(model),
    rootLayout(model),
    guardFile(model),
    ...notFoundFiles(model),
    ...onlineFiles(model),
    ...i18nFiles(model),
    updatesFile(model),
    ...observabilityFiles(model)
  ];
}
