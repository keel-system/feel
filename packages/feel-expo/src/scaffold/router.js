// El router que usan los hooks de página compartidos con feel-react (E5): `getRouteApi`, `useNavigate`, `useMatch` y
// `useBlocker` con la API de TanStack Router, implementados sobre Expo Router en src/common/navigation/router.ts. El
// registro de rutas (routes.gen.ts) da a cada ruta sus search params tipados (los de pageSearch de feel-react, que en
// la URL de Expo llegan siempre como texto).

import { childRoutes } from '@feel-system/feel-core/gen';
import { pageSearch } from '@feel-system/feel-react/shared';
import { HEADER, generated, hrefPattern, str } from './render.js';

export const ROUTER_FILE = 'src/common/navigation/router.ts';
export const ROUTES_FILE = 'src/common/navigation/routes.gen.ts';

/**
 * El router de la plataforma Expo para los hooks de página (`platform.router` de feel-react/shared): las rutas se
 * escriben como sus patrones de Expo Router (/catalog/[id]) y ese patrón es también el id de la ruta.
 */
export const EXPO_ROUTER = {
  module: ROUTER_FILE,
  path: hrefPattern,
  routeId: (page) => hrefPattern(page.path),
  childRouteId: (page, child) => hrefPattern(child.path)
};

/** En la URL de Expo todo search param es texto: los números se convierten al leerlos. */
const fromText = (schema) => schema.replace(/^z\.number\(\)/, 'z.coerce.number()');

function routesFile(model) {
  const entries = [];
  for (const page of model.pages) {
    const search = pageSearch(page);
    const schema = search.length ? `z.object({\n${search.map(([key, s]) => `    ${key}: ${fromText(s)},`).join('\n')}\n  })` : 'z.object({})';
    entries.push(`  /** ${page.id} */\n  ${str(hrefPattern(page.path))}: ${schema},`);
    // Una subruta (D5: modal con route, pestaña routed) lee los search params de su página.
    for (const child of childRoutes(page)) entries.push(`  /** ${page.id}: ${child.kind} "${child.id}" */\n  ${str(hrefPattern(child.path))}: ${schema},`);
  }
  return generated(
    ROUTES_FILE,
    `${HEADER(model.name)}import { z } from 'zod';

/**
 * Every route of the app by its Expo Router pattern, with the search params it reads (validated: the address can be
 * shared). Route params (/catalog/[id]) come from the pattern itself.
 */
export const ROUTES = {
${entries.join('\n')}
} as const;

export type RouteId = keyof typeof ROUTES;
`
  );
}

function routerFile(model) {
  return generated(
    ROUTER_FILE,
    `${HEADER(model.name)}// The router surface of the generated page hooks (use-<page>.gen.ts): the API of TanStack Router that feel-react
// uses, over Expo Router. Views use Expo Router directly (Link, router); hrefOf turns a link of a hook into an Href.
import { router, useLocalSearchParams, usePathname, usePreventRemove, useSegments, type Href } from 'expo-router';
import { useCallback, useMemo } from 'react';
import type { z } from 'zod';
import { ROUTES, type RouteId } from './routes.gen';

/** The params of a route pattern: '/catalog/[id]/reviews' → 'id'. */
type ParamNames<Pattern extends string> = Pattern extends \`\${string}[\${infer Name}]\${infer Rest}\` ? Name | ParamNames<Rest> : never;
export type RouteParams<Pattern extends string> = { [Name in ParamNames<Pattern>]: string };
export type RouteSearch<Id extends RouteId> = z.output<(typeof ROUTES)[Id]>;
type SearchValue = string | number | boolean | null | undefined;

/** A place of the app as the hooks write it: the route pattern, its params and its search params. */
export interface LinkOptions {
  to: string;
  params?: Readonly<Record<string, string>>;
  /** true: the search params of the page it comes from (a modal or tab with its own address). */
  search?: Readonly<Record<string, SearchValue>> | true;
}

export interface NavigateOptions extends Partial<LinkOptions> {
  /** A path of this app as text (the ?redirect of the login page). */
  href?: string;
  replace?: boolean;
}

const queryOf = (search: LinkOptions['search']): Record<string, string> =>
  search === true || !search
    ? {}
    : Object.fromEntries(Object.entries(search).flatMap(([key, value]) => (value === undefined || value === null || value === '' ? [] : [[key, String(value)]])));

/** The Href of a link of a hook: <Link href={hrefOf(section.rowLink(row))} asChild>. */
export function hrefOf({ to, params, search }: LinkOptions): Href {
  return { pathname: to, params: { ...params, ...queryOf(search) } } as Href;
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** The search params of this screen, read with the schema of its route; unreadable ones fall back to none. */
function useRouteSearch<Id extends RouteId>(id: Id): RouteSearch<Id> {
  const raw = useLocalSearchParams();
  const key = JSON.stringify(raw);
  return useMemo(() => {
    const schema: z.ZodType = ROUTES[id];
    const values = Object.fromEntries(Object.entries(JSON.parse(key) as Record<string, string | string[]>).map(([name, value]) => [name, first(value)]));
    const parsed = schema.safeParse(values);
    return (parsed.success ? parsed.data : schema.parse({})) as RouteSearch<Id>;
  }, [id, key]);
}

export interface NavigateSearchOptions<Search> {
  search: Search | ((prev: Search) => Search);
  replace?: boolean;
}

/** The params and search params of one route, read by the screen that shows it. */
export function getRouteApi<Id extends RouteId>(id: Id) {
  return {
    useParams: () => useLocalSearchParams() as unknown as RouteParams<Id>,
    useSearch: () => useRouteSearch(id),
    /** Changes the search params of this screen in place (filters, sort, page, tab, step): no new screen. */
    useNavigate: () => {
      const current = useRouteSearch(id);
      return useCallback(
        async ({ search }: NavigateSearchOptions<RouteSearch<Id>>) => {
          const next = (typeof search === 'function' ? search(current) : search) as Record<string, SearchValue>;
          const names = new Set([...Object.keys(current), ...Object.keys(next)]);
          const params = Object.fromEntries(
            [...names].map((name) => {
              const value = next[name];
              return [name, value === undefined || value === null || value === '' ? undefined : String(value)];
            }),
          );
          router.setParams(params);
        },
        [current],
      );
    },
  };
}

/**
 * Goes to another place: a new screen on the stack. With \`search: true\` it moves within the same page (a routed
 * tab), so it replaces the screen; \`href\` (a path as text, after signing in) replaces it too.
 */
export function useNavigate() {
  return useCallback(async (options: NavigateOptions) => {
    if (options.href !== undefined) {
      router.replace(options.href as Href);
      return;
    }
    if (!options.to) return;
    const href = hrefOf({ to: options.to, params: options.params, search: options.search });
    if (options.search === true || options.replace) router.replace(href);
    else router.push(href);
  }, []);
}

/** The pattern of the route on screen, without groups: /catalog/[id]/reviews. */
function usePattern(): string {
  const segments = useSegments() as string[];
  return \`/\${segments.filter((segment) => !/^\\(.*\\)$/.test(segment) && segment !== 'index').join('/')}\`;
}

/** Whether the route on screen is \`from\` (a routed tab or modal of the page): true, or undefined. */
export function useMatch({ from }: { from: RouteId; shouldThrow?: boolean }): true | undefined {
  return usePattern() === from ? true : undefined;
}

export interface BlockerOptions {
  /** Asked when the screen is about to close (back, swipe): true keeps it. */
  shouldBlockFn: (location: { current: { pathname: string }; next: { pathname: string } }) => boolean | Promise<boolean>;
  /** Whether to ask at all; read on every render. */
  enableBeforeUnload?: () => boolean;
}

/** Asks before this screen closes while it holds unsaved work (on the web, also before leaving the page). */
export function useBlocker({ shouldBlockFn, enableBeforeUnload }: BlockerOptions): void {
  const pathname = usePathname();
  usePreventRemove(enableBeforeUnload?.() ?? true, ({ repeat }) => {
    void Promise.resolve(shouldBlockFn({ current: { pathname }, next: { pathname: '' } })).then((block) => {
      if (!block) repeat();
    });
  });
}

/**
 * Closes a screen shown over its page (a modal with its own address): back to the page, or to \`to\` when it was
 * opened from a link with nothing behind it.
 */
export function useCloseScreen(to: RouteId): () => void {
  const params = useLocalSearchParams();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(hrefOf({ to, params: params as Record<string, string> }));
  }, [to, params]);
}
`
  );
}

export function routerFiles(model) {
  return [routerFile(model), routesFile(model)];
}
