// La navegación. Cada página es un documento; los filtros, una pestaña o un modal de la misma página son entradas del
// historial. `router.tsx` da a los hooks y vistas de feel-react la API de TanStack Router que usan (`Link`, `getRouteApi`,
// `useNavigate`, `useMatch`, `useBlocker`) sobre eso, y `island.tsx` monta un componente como isla.

import { childRoutes } from '@feel-system/feel-core/gen';
import { WEB, pageSearch } from '@feel-system/feel-react/shared';
import { HEADER, ISLAND_FILE, ROUTER_FILE, ROUTES_FILE, bySpecificity, generated, routePattern, str } from './render.js';

/** La plataforma web de feel-react con el router de Astro: las rutas se escriben como sus patrones (/catalog/[id]). */
export const ASTRO_PLATFORM = {
  ...WEB,
  router: {
    module: ROUTER_FILE,
    path: routePattern,
    routeId: (page) => routePattern(page.path),
    childRouteId: (page, child) => routePattern(child.path)
  },
  // El getter de WEB no sobrevive a la copia si aún no se ha leído su módulo.
  get logic() {
    return WEB.logic;
  }
};

const isNumber = (schema) => schema.startsWith('z.number()');

function routesFile(model) {
  const routes = model.pages
    .flatMap((page) => {
      const search = pageSearch(page);
      const own = routePattern(page.path);
      return [own, ...childRoutes(page).map((child) => routePattern(child.path))].map((id) => ({ id, own, search }));
    })
    .sort((a, b) => bySpecificity(a.id, b.id));
  if (!routes.some((r) => r.id === '/')) routes.unshift({ id: '/', own: '/', search: [] });
  const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name));
  return generated(
    ROUTES_FILE,
    `${HEADER(model.name)}/** The search params of each address (what its filters, sort, page and tabs keep in it), by its Astro pattern. */
export interface RouteSearch {
${routes.map(({ id, search }) => `  ${str(id)}: ${search.length ? `{ ${search.map(([name, schema]) => `${key(name)}?: ${isNumber(schema) ? 'number' : 'string'}`).join('; ')} }` : 'Record<never, never>'};`).join('\n')}
}

export type RouteId = keyof RouteSearch;

interface Route {
  id: RouteId;
  /** The page it belongs to: a modal or a tab with its own address is part of another one. */
  page: RouteId;
  /** The search params that are numbers. */
  numbers: readonly string[];
}

/** Every address of the app, the most specific first. */
export const ROUTES: readonly Route[] = [
${routes.map(({ id, own, search }) => `  { id: ${str(id)}, page: ${str(own)}, numbers: [${search.filter(([, s]) => isNumber(s)).map(([name]) => str(name)).join(', ')}] },`).join('\n')}
];
`
  );
}

const routerFile = (model) =>
  generated(
    ROUTER_FILE,
    `${HEADER(model.name)}// The router of the generated hooks and views, over plain documents: another page is another document; the search params,
// a modal or a tab of the same page are entries of its history. It keeps the API of TanStack Router that they use.
import { type AnchorHTMLAttributes, createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { ROUTES, type RouteId, type RouteSearch } from './routes.gen';

type SearchValue = string | number | boolean | null | undefined;
type Search = Record<string, SearchValue>;
/** The params of a pattern: '/catalog/[id]/reviews' → 'id'. */
type ParamNames<Pattern extends string> = Pattern extends \`\${string}[\${infer Name}]\${infer Rest}\` ? Name | ParamNames<Rest> : never;
export type RouteParams<Pattern extends string> = { [Name in ParamNames<Pattern>]: string };

/** A place of the app: the pattern of its route, its params and its search params. */
export interface LinkOptions {
  to?: RouteId;
  params?: Readonly<Record<string, string>>;
  /** true: the search params of the address it comes from (a modal or a tab with its own address). */
  search?: Readonly<Search> | true;
  /** An address of this app as text (the ?redirect of the login page). */
  href?: string;
  replace?: boolean;
}

interface Compiled {
  id: RouteId;
  page: RouteId;
  numbers: readonly string[];
  regex: RegExp;
  names: string[];
}

const compiled: readonly Compiled[] = ROUTES.map((route) => {
  const names: string[] = [];
  const source = route.id
    .split('/')
    .map((segment) => {
      const name = /^\\[(.+)\\]$/.exec(segment)?.[1];
      if (name === undefined) return segment.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
      names.push(name);
      return '([^/]+)';
    })
    .join('/');
  return { ...route, names, regex: new RegExp(\`^\${source}/?$\`) };
});

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

interface Place {
  route: Compiled;
  params: Record<string, string>;
}

function placeAt(path: string): Place | null {
  for (const route of compiled) {
    const match = route.regex.exec(path);
    if (match) return { route, params: Object.fromEntries(route.names.map((name, i) => [name, decoded(match[i + 1] ?? '')])) };
  }
  return null;
}

/** The same page with the same record: moving between the two needs no new document. */
function samePage(a: string, b: string): boolean {
  const [from, to] = [placeAt(a), placeAt(b)];
  if (!from || !to || from.route.page !== to.route.page) return false;
  const names = compiled.find((route) => route.id === from.route.page)?.names ?? [];
  return names.every((name) => from.params[name] === to.params[name]);
}

function split(href: string): [path: string, query: string] {
  const [address = ''] = href.split('#');
  const at = address.indexOf('?');
  return at < 0 ? [address, ''] : [address.slice(0, at), address.slice(at)];
}

/** The search params of an address; a page number that is not one is as if it were not there. */
function readSearch(href: string): Search {
  const [path, query] = split(href);
  const numbers = placeAt(path)?.route.numbers ?? [];
  const entries = [...new URLSearchParams(query)].map(([key, value]): [string, SearchValue] => {
    if (!numbers.includes(key)) return [key, value];
    const number = Number(value);
    return [key, Number.isInteger(number) && number > 0 ? number : undefined];
  });
  return Object.fromEntries(entries);
}

/** The params of a route in the address of a request. */
export const paramsAt = <Id extends RouteId>(_id: Id, url: URL): RouteParams<Id> => (placeAt(url.pathname)?.params ?? {}) as RouteParams<Id>;

/** The search params of a route in the address of a request. */
export const searchAt = <Id extends RouteId>(_id: Id, url: URL): RouteSearch[Id] => readSearch(url.pathname + url.search) as RouteSearch[Id];

function writeSearch(search: Readonly<Search>): string {
  const entries = Object.entries(search).filter(([, value]) => value !== undefined && value !== null && value !== '');
  const query = new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString();
  return query && \`?\${query}\`;
}

/** The address of a place, seen from another one. */
export function hrefOf({ to, params, search, href }: LinkOptions, from: string): string {
  if (href !== undefined) return href;
  const [path, query] = split(from);
  const target = to ? to.replace(/\\[([^\\]]+)\\]/g, (_, name: string) => encodeURIComponent(params?.[name] ?? '')) : path;
  return target + (search === true ? query : writeSearch(search ?? {}));
}

/** The address of the request, for the render on the server and the first one in the browser. */
export const AddressContext = createContext('/');

const here = (): string => window.location.pathname + window.location.search;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

function useAddress(): string {
  const rendered = useContext(AddressContext);
  return useSyncExternalStore(subscribe, here, () => rendered);
}

interface Blocker {
  /** Whether to stay instead of leaving for this path. */
  stays: (next: string) => Promise<boolean>;
  /** Whether closing the tab has to be confirmed. */
  guardsTab: () => boolean;
}

const blockers = new Set<Blocker>();
/** The user already said yes: the browser does not ask again. */
let leaving = false;

/** Goes to an address of this app: an entry of the history within the page, or another document. */
export async function go(href: string, { replace = false }: { replace?: boolean } = {}): Promise<void> {
  const target = new URL(href, window.location.href);
  // An address that came in the URL (?redirect) must not take the user to another site: "/\\\\evil.com" is one.
  const path = target.origin === window.location.origin ? target.pathname : '/';
  const address = target.origin === window.location.origin ? path + target.search + target.hash : '/';
  if (samePage(window.location.pathname, path)) {
    window.history[replace || address === here() ? 'replaceState' : 'pushState'](null, '', address);
    for (const listener of [...listeners]) listener();
    return;
  }
  for (const blocker of [...blockers]) if (await blocker.stays(path)) return;
  leaving = true;
  window.location[replace ? 'replace' : 'assign'](address);
}

if (typeof document !== 'undefined') {
  window.addEventListener('beforeunload', (event) => {
    if (!leaving && [...blockers].some((blocker) => blocker.guardsTab())) event.preventDefault();
  });
  // Back to a page the browser kept alive: its data and its session are from before.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload();
  });
  // Every link of the page, also the plain ones of the layouts: within the page there is no new document, and unsaved work asks.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if ((link.target && link.target !== '_self') || link.hasAttribute('download') || link.origin !== window.location.origin || link.hash) return;
    if (!samePage(window.location.pathname, link.pathname) && blockers.size === 0 && link.dataset.replace === undefined) return;
    event.preventDefault();
    void go(link.pathname + link.search, { replace: link.dataset.replace !== undefined });
  });
}

export type LinkProps = LinkOptions & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>;

/** A link to a place of the app. It is a plain <a>: it works before (and without) JavaScript. */
export function Link({ to, params, search, href, replace, children, ...props }: LinkProps) {
  const address = useAddress();
  return (
    <a {...props} href={hrefOf({ to, params, search, href }, address)} data-replace={replace ? '' : undefined}>
      {children}
    </a>
  );
}

const navigateTo = (options: LinkOptions): Promise<void> => go(hrefOf(options, here()), { replace: options.replace });

export const useNavigate = () => navigateTo;

interface SearchChange<S> {
  search: S | ((previous: S) => S);
  replace?: boolean;
}

/** The params and search params of a route, read by the page that shows it. */
export function getRouteApi<Id extends RouteId>(_id: Id) {
  const changeSearch = ({ search, replace }: SearchChange<RouteSearch[Id]>): Promise<void> => {
    const next = typeof search === 'function' ? search(readSearch(here()) as RouteSearch[Id]) : search;
    return go(window.location.pathname + writeSearch(next as Search), { replace });
  };
  return {
    useParams: (): RouteParams<Id> => {
      const [path] = split(useAddress());
      return useMemo(() => (placeAt(path)?.params ?? {}) as RouteParams<Id>, [path]);
    },
    useSearch: (): RouteSearch[Id] => {
      const address = useAddress();
      return useMemo(() => readSearch(address) as RouteSearch[Id], [address]);
    },
    /** Changes the search params of this page in place (filters, sort, page, tab, step). */
    useNavigate: () => changeSearch,
  };
}

/** Whether the address shown is \`from\` (a modal or a tab of the page), with its params. */
export function useMatch({ from }: { from: RouteId; shouldThrow?: boolean }): { params: Record<string, string> } | undefined {
  const [path] = split(useAddress());
  const place = placeAt(path);
  return place?.route.id === from ? { params: place.params } : undefined;
}

export interface BlockerOptions {
  /** Asked before leaving for another page: true stays. */
  shouldBlockFn: (location: { current: { pathname: string }; next: { pathname: string } }) => boolean | Promise<boolean>;
  /** Whether closing the tab or loading the page again asks too. */
  enableBeforeUnload?: () => boolean;
}

/** Asks before the user leaves the page while it holds unsaved work. */
export function useBlocker({ shouldBlockFn, enableBeforeUnload }: BlockerOptions): void {
  useEffect(() => {
    const blocker: Blocker = {
      stays: async (pathname) => shouldBlockFn({ current: { pathname: window.location.pathname }, next: { pathname } }),
      guardsTab: () => enableBeforeUnload?.() ?? true,
    };
    blockers.add(blocker);
    return () => {
      blockers.delete(blocker);
    };
  });
}
`
  );

const islandFile = (model) =>
  generated(
    ISLAND_FILE,
    `${HEADER(model.name)}import { type QueryClient, QueryClientProvider, hydrate } from '@tanstack/react-query';
import { type ComponentType, useState } from 'react';
${model.errors ? "import { routeErrorsWith } from '../lib/errors.gen';\n" : ''}import { PAGE_START, type PageStart } from '../lib/page-data';
import { createQueryClient } from '../lib/query-client';
import { requestContext } from '../lib/request-context';
import { AddressContext${model.errors ? ', go' : ''} } from './router';

interface Page {
  href: string;
  client: QueryClient;
}

const inBrowser = typeof document !== 'undefined';

/** The page as the server left it in the document: its address and what it read. */
function pageOfDocument(): Page {
  const client = createQueryClient();
  const text = document.getElementById(PAGE_START)?.textContent;
  if (!text) return { href: '/', client };
  const start = JSON.parse(text) as PageStart;
  hydrate(client, start.state);
  return { href: start.href, client };
}

/** The islands of a page share one cache; on the server it is the one of the request. */
const pageInBrowser = inBrowser ? pageOfDocument() : null;
const currentPage = (): Page => pageInBrowser ?? requestContext()?.page ?? { href: '/', client: createQueryClient() };
${model.errors ? `
// The error policy (errors) leaves for its pages with this router, and runs the guards again by asking for the page.
if (inBrowser) {
  routeErrorsWith({
    navigate: (href) => go(href, { replace: true }),
    invalidate: () => Promise.resolve(window.location.reload()),
  });
}
` : ''}
/** A component as an island: <CartBlock client:load />. Without client:load it is only its HTML. */
export function island<Props extends object>(Component: ComponentType<Props>) {
  return function Island(props: Props) {
    const [{ href, client }] = useState(currentPage);
    return (
      <AddressContext value={href}>
        <QueryClientProvider client={client}>
          <Component {...props} />
        </QueryClientProvider>
      </AddressContext>
    );
  };
}
`
  );

export const routerFiles = (model) => [routesFile(model), routerFile(model), islandFile(model)];
