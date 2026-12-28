// Lo que en feel-react se decide una vez al cargar la app y aquí depende de la petición: idioma, flags, formatos y avisos.
// Un proceso atiende a todos los visitantes, así que en el servidor sale del contexto de la petición (AsyncLocalStorage,
// lo pone el middleware) y en el navegador, de lo que el servidor escribió en <html>: los dos lados pintan lo mismo.

import { FEATURES_FILE, I18N_FILE, multiLocale, usesFeatures } from '@feel-system/feel-core/gen/code';
import { featuresStorageKey } from '@feel-system/feel-core/gen';
import { reportsErrors } from '@feel-system/feel-react/shared';
import { LOCALE_SELECT_FILE } from '@feel-system/feel-react/web';
import { CONTEXT_FILE, HEADER, generated, patch, str } from './render.js';

const contextFile = (model) =>
  generated(
    CONTEXT_FILE,
    `${HEADER(model.name)}import type { SessionUser } from '../stores/session.store';
import type { PageData } from './page-data';

/** What the server knows of the request it is rendering. In the browser there is none. */
export interface RequestContext {
  user: SessionUser | null;
  /** The headers that carry the session to the backend. */
  credentials: Readonly<Record<string, string>> | null;
  locale: string | null;
  features: readonly string[];
  /** What it read for the page (openPage). */
  page?: PageData;
}

let read: (() => RequestContext | undefined) | null = null;

/** Registered by the middleware: code shared with the browser cannot import AsyncLocalStorage. */
export function provideRequestContext(reader: () => RequestContext | undefined): void {
  read = reader;
}

export const requestContext = (): RequestContext | null => read?.() ?? null;
`
  );

const envFile = (model) =>
  generated(
    'src/common/lib/env.ts',
    `${HEADER(model.name)}/** On the server, the environment when it starts; in development, also the .env file. */
const setting = (name: 'API_URL'${usesFeatures(model) ? " | 'FEATURES'" : ''}): string | undefined => process.env[name] ?? (import.meta.env[name] as string | undefined);

/** The environment of the app. Never read process.env or import.meta.env elsewhere. */
export const env = {
  /** The server asks the backend; the browser, the proxy of this app (src/pages/api), which adds the session. */
  apiBaseUrl: import.meta.env.SSR ? (setting('API_URL') ?? 'http://localhost:4318').replace(/\\/$/, '') : '/api',${usesFeatures(model) ? `
  /** Feature flags on in this deployment (FEATURES, comma-separated ids); null: the defaults of the spec. */
  features: import.meta.env.SSR
    ? (setting('FEATURES')
        ?.split(',')
        .map((feature) => feature.trim())
        .filter(Boolean) ?? null)
    : null,` : ''}
} as const;
`
  );

function i18nFile(model) {
  const { locales, currency, timeZone } = model.i18n;
  return generated(
    I18N_FILE,
    `${HEADER(model.name)}import { requestContext } from './request-context';

/** The languages of the app (i18n.locales): the texts of the spec are in the first one. */
export const LOCALES = [${locales.map(str).join(', ')}] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = ${str(locales[0])};

/** Currency of the values with format: currency (i18n.currency). */
export const CURRENCY = ${str(currency ?? 'USD')};
/** Time zone of the formatted dates (i18n.timeZone)${timeZone ? '' : ': the one of the server, so that both sides write the same'}. */
export const TIME_ZONE = ${timeZone ? str(timeZone) : "'UTC'"};

/** The chosen language is a cookie: the server renders the page in it. */
const LOCALE_COOKIE = ${str(`${model.name}.locale`)};

const inBrowser = typeof document !== 'undefined';
const localeOf = (tag: string | undefined): Locale | undefined =>
  LOCALES.find((locale) => locale === tag) ?? LOCALES.find((locale) => locale === tag?.split('-')[0]);

/** The language of a request: the chosen one, else the first the browser accepts that the app offers, else the default. */
export function requestedLocale(request: Request): Locale {
  const cookies = (request.headers.get('cookie') ?? '').split(';').map((pair) => pair.trim());
  const chosen = localeOf(cookies.find((pair) => pair.startsWith(\`\${LOCALE_COOKIE}=\`))?.slice(LOCALE_COOKIE.length + 1));
  if (chosen) return chosen;
  const accepted = (request.headers.get('accept-language') ?? '')
    .split(',')
    .map((entry) => {
      const [tag = '', ...params] = entry.split(';').map((part) => part.trim());
      const weight = params.find((param) => param.startsWith('q='));
      return { tag, weight: weight ? Number(weight.slice(2)) || 0 : 1 };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);
  for (const { tag } of accepted) {
    const match = localeOf(tag);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/** The language of the page: on the server, the one of the request; in the browser, the one the server rendered. */
export const currentLocale = (): Locale => localeOf(inBrowser ? document.documentElement.lang : (requestContext()?.locale ?? undefined)) ?? DEFAULT_LOCALE;

/** An object whose texts are read when they are used: the server speaks every language at once. */
function lazily<T extends object>(current: () => T): T {
  return new Proxy(current(), {
    get(_, key) {
      const target = current();
      const value: unknown = Reflect.get(target, key, target);
      return value !== null && typeof value === 'object' ? lazily(() => Reflect.get(current(), key) as object) : value;
    },
  });
}

/**
 * The value of the current language among those of every language: localized({ es: {…}, en: {…} }). On the server a text
 * on its own is of the language in which it was read: read it inside the function that uses it.
 */
export function localized<T>(values: Readonly<Record<Locale, T>>): T {
  const value = values[currentLocale()];
  if (inBrowser || value === null || typeof value !== 'object') return value;
  return lazily(() => values[currentLocale()] as object) as T;
}

/** Switches the language: it is remembered and the page loads again in it. */
export function setLocale(locale: Locale): void {
  if (locale === currentLocale()) return;
  document.cookie = \`\${LOCALE_COOKIE}=\${locale}; Path=/; Max-Age=31536000; SameSite=Lax\`;
  window.location.reload();
}

/** The name of a language in that language: 'es' → 'español'. */
export const localeName = (locale: Locale): string => new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
`
  );
}

const localeSelect = (model) =>
  generated(
    LOCALE_SELECT_FILE,
    `${HEADER(model.name)}import { useId } from 'react';
import { LOCALES, currentLocale, localeName, setLocale } from '../../lib/i18n';
import { messages } from '../../messages';

/** Chooses the language of the app (i18n.locales). Choosing one loads the page again in it. */
export function LocaleSelect() {
  const id = useId();
  const current = currentLocale();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {messages.language}
      </label>
      <select
        id={id}
        className="select select-sm w-auto"
        value={current}
        onChange={(event) => setLocale(LOCALES.find((locale) => locale === event.target.value) ?? current)}
      >
        {LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {localeName(locale)}
          </option>
        ))}
      </select>
    </div>
  );
}
`
  );

function featuresFile(model) {
  const ids = model.features.map((f) => f.id);
  const defaults = model.features.filter((f) => f.default).map((f) => f.id);
  return generated(
    FEATURES_FILE,
    `${HEADER(model.name)}import { env } from './env';
import { requestContext } from './request-context';

/** The feature flags of the app (features in app.feel.yaml). */
export const FEATURES = [${ids.map(str).join(', ')}] as const;

export type Feature = (typeof FEATURES)[number];

/** On when nothing says otherwise (default: true). */
const DEFAULTS: readonly Feature[] = [${defaults.map(str).join(', ')}];

/** A list of flags here, joined with dots, wins over the deployment's: to try a flag in a browser (and in the acceptance tests). */
const FEATURES_COOKIE = ${str(featuresStorageKey(model.name))};

const isFeature = (value: unknown): value is Feature => FEATURES.some((feature) => feature === value);

/** The flags of a request: the cookie, else FEATURES, else the defaults. */
export function requestedFeatures(request: Request): readonly Feature[] {
  const cookies = (request.headers.get('cookie') ?? '').split(';').map((pair) => pair.trim());
  const chosen = cookies.find((pair) => pair.startsWith(\`\${FEATURES_COOKIE}=\`))?.slice(FEATURES_COOKIE.length + 1);
  if (chosen !== undefined) return chosen.split('.').filter(isFeature);
  return env.features ? env.features.filter(isFeature) : DEFAULTS;
}

/** The flags of the page: on the server, those of the request; in the browser, those the server rendered with. */
export const enabledFeatures = (): readonly string[] =>
  typeof document === 'undefined' ? (requestContext()?.features ?? DEFAULTS) : (document.documentElement.dataset.features ?? '').split(' ');

/** Whether a flag is on in this page. */
export const isOn = (feature: Feature): boolean => enabledFeatures().includes(feature);
`
  );
}

const queryClientFile = (model) => {
  const reports = reportsErrors(model);
  return generated(
    'src/common/lib/query-client.ts',
    `${HEADER(model.name)}import { ${reports ? 'QueryCache, ' : ''}QueryClient } from '@tanstack/react-query';
${reports ? "import { reportReadError } from './errors.gen';\n" : ''}import { ApiError } from './http';

/** HTTP status of a failed request; undefined for network failures and timeouts. */
const statusOf = (error: unknown): number | undefined => (error instanceof ApiError ? error.status : undefined);

/** A cache: one for the page in the browser, one for each render on the server. */
export const createQueryClient = () =>
  new QueryClient({${reports ? `
    // A read that fails follows the error policy of the app (errors): it may leave for a page or, after a refetch, say so.
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (typeof document !== 'undefined') reportReadError(error, query.state.data !== undefined);
      },
    }),` : ''}
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx will not fix itself: retry only network failures and 5xx, and never while a visitor waits for the page.
        retry: (failureCount, error) => {
          const status = statusOf(error);
          return typeof document !== 'undefined' && failureCount < 2 && (status === undefined || status >= 500);
        },
        refetchOnWindowFocus: false,
      },
    },
  });
`
  );
};

const uiStoreFile = (model) =>
  generated(
    'src/common/stores/ui.store.ts',
    `${HEADER(model.name)}import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { THEMES, type ThemeMode } from '../lib/themes.gen';

export interface UiState {
  theme: ThemeMode;
  /** Columns the user chose to show, per table ("<module>/<page>#<section>"). */
  columns: Record<string, string[]>;
  setTheme: (theme: ThemeMode) => void;
  setColumns: (table: string, fields: string[]) => void;
}

/** Interface preferences. Select single fields: useUiStore((s) => s.theme). The document applies the theme before it paints. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      columns: {},
      setTheme: (theme) => {
        if (theme === 'system') delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = THEMES[theme];
        set({ theme });
      },
      setColumns: (table, fields) => set((state) => ({ columns: { ...state.columns, [table]: fields } })),
    }),
    { name: '${model.name}.ui', partialize: (state) => ({ theme: state.theme, columns: state.columns }) },
  ),
);
`
  );

const cnFile = (model) =>
  generated(
    'src/common/lib/cn.ts',
    `${HEADER(model.name)}import { clsx, type ClassValue } from 'clsx';

/** Joins class names. Classes must be literal strings so Tailwind can see them. */
export const cn = (...values: ClassValue[]): string => clsx(values);
`
  );

export const libFiles = (model) => [
  contextFile(model),
  envFile(model),
  cnFile(model),
  queryClientFile(model),
  uiStoreFile(model),
  ...(model.i18n ? [i18nFile(model)] : []),
  ...(multiLocale(model) ? [localeSelect(model)] : []),
  ...(usesFeatures(model) ? [featuresFile(model)] : [])
];

/** Los formatos se construyen por idioma, y cada uno una vez. */
const perLocale = (content) =>
  patch(
    content,
    [
      ["import { CURRENCY, LOCALE, TIME_ZONE } from './i18n';", "import { CURRENCY, type Locale, TIME_ZONE, currentLocale } from './i18n';"],
      [
        /const number = (.*);\nconst currency = (.*);\nconst percent = (.*);\nconst date = (.*);\nconst dateTime = (.*);\n/,
        (_, number, currency, percent, date, dateTime) => `const formatsIn = (locale: Locale) => ({
  number: ${number},
  currency: ${currency},
  percent: ${percent},
  date: ${date},
  dateTime: ${dateTime},
});

const built = new Map<Locale, ReturnType<typeof formatsIn>>();

/** The formats of the current language; building one is slow, so each is built once. */
function formats() {
  const locale = currentLocale();
  const found = built.get(locale) ?? formatsIn(locale);
  built.set(locale, found);
  return found;
}
`.replaceAll('(LOCALE', '(locale')
      ],
      [/\b(number|currency|percent|date|dateTime)\.format\(/g, 'formats().$1.format(']
    ].map(([from, to]) => [from, typeof to === 'string' && to.includes('$1') ? (_, name) => to.replace('$1', name) : to]),
    'format.ts'
  );

/** Otra página es otro documento: lo que aún está en pantalla sigue en ella. */
const acrossPages = (model) => (content) =>
  `${patch(
    content,
    [["show: (message, tone = 'success') => {\n", "show: (message, tone = 'success') => {\n    // The server has no screen of its own, and this store is of every visitor there.\n    if (typeof document === 'undefined') return;\n"]],
    'toast.store.ts'
  )}
const KEPT = ${str(`${model.name}.toasts`)};

interface KeptToast {
  message: string;
  tone: ToastTone;
  until: number;
}

function keptToasts(): KeptToast[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? '[]') as KeptToast[];
  } catch {
    return [];
  }
}

// Another page is another document: a toast still on screen when the user leaves goes on in the next one.
if (typeof document !== 'undefined') {
  const kept = keptToasts();
  const until = new Map<number, number>();
  useToastStore.subscribe(({ toasts }) => {
    const now = Date.now();
    for (const { id } of toasts) if (!until.has(id)) until.set(id, now + TOAST_MS);
    try {
      sessionStorage.setItem(KEPT, JSON.stringify(toasts.map(({ id, message, tone }) => ({ message, tone, until: until.get(id) ?? now }))));
    } catch {
      // Storage blocked: the toast ends with its page.
    }
  });
  for (const toast of kept) {
    const left = toast.until - Date.now();
    if (left <= 0) continue;
    // It keeps the time it had left: a page after another would never let it end.
    until.set(nextId, toast.until);
    const id = nextId;
    useToastStore.getState().show(toast.message, toast.tone);
    setTimeout(() => useToastStore.getState().dismiss(id), left);
  }
}
`;

/** Cada cliente de la API pregunta con la sesión de la petición: en el servidor va directo al backend, sin el proxy. */
const onServer = (content) =>
  patch(
    content,
    [
      ["import { env } from './env';\n", "import { env } from './env';\nimport { requestContext } from './request-context';\n"],
      ["  onRequest({ request, id }) {\n", "  onRequest({ request, id }) {\n    // On the server, the session of the visitor (never the one of the process); in the browser, the proxy adds it.\n    for (const [name, value] of Object.entries(requestContext()?.credentials ?? {})) request.headers.set(name, value);\n"],
      ['  onResponse({ response }) {\n', "  onResponse({ response }) {\n    // On the server there is no session of the app to end: the middleware already asked whose this one is.\n    if (typeof document === 'undefined') return undefined;\n"]
    ],
    'http.ts'
  );

/** Los archivos de feel-react que aquí cambian, por ruta: el resto se emite igual. */
export const overrides = (model) => ({
  ...(model.i18n ? { 'src/common/lib/format.ts': perLocale } : {}),
  'src/common/lib/http.ts': onServer,
  'src/common/stores/toast.store.ts': acrossPages(model)
});
