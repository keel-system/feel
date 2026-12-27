// Lo que el servidor lee para una página antes de pintarla y cómo llega al navegador:
//   - src/common/lib/page-data.ts: la caché de la petición. El documento la escribe una sola vez y todas las islas la comparten.
//   - read-<página>.gen.ts (en el módulo): las lecturas de la página, el título y la miga que salen de su registro.
//   - <página>-head.gen.tsx: la isla que mantiene título y miga cuando cambian en el navegador y registra la entrada (track).
//   - src/common/lib/document.ts: la cabecera que usan los hooks de feel-react (`usePageHead`), aquí sobre un documento.

import { allFields, breadcrumbOf, camelCase, collectionOf, pageRecord, parseExpression, pascalCase, templateParts, trackOf } from '@feel-system/feel-core/gen';
import { conditionCode, conditionUses, dependsOn, featureCode, importConditionHelpers, localizedLiteral, multiLocale, needsHead, operationArgs, pageReads, pageSearch, pageSections, prop, readCall, readOf, trackCall } from '@feel-system/feel-core/gen/code';
import { ANALYTICS_GEN_FILE, DOCUMENT_FILE, FEATURES_FILE, Imports, headHookName, literal, pageHookFile } from '@feel-system/feel-react/shared';
import { ASTRO_PLATFORM } from './router.js';
import { CONTEXT_FILE, HEADER, ISLAND_FILE, PAGE_DATA_FILE, ROUTER_FILE, generated, messagesFile, pageDir, routePattern, str } from './render.js';

const SESSION_STORE = 'src/common/stores/session.store.ts';

const pageDataFile = (model) =>
  generated(
    PAGE_DATA_FILE,
    `${HEADER(model.name)}import { type DehydratedState, type QueryClient, dehydrate } from '@tanstack/react-query';
import { ApiError } from './http';
import { createQueryClient } from './query-client';
import { requestContext } from './request-context';

/** What the server read for a page. Every island of the page renders with it, on the server and in the browser. */
export interface PageData {
  /** The address of the request. */
  href: string;
  client: QueryClient;
  /** A read did not answer: its block needs the browser to say so and to offer Retry. */
  failed: boolean;
  /** The backend refused a read (403). */
  forbidden: boolean;
}

/** What travels to the browser, once per page (document.astro). */
export interface PageStart {
  href: string;
  state: DehydratedState;
}

/** The id of the <script> that carries it. */
export const PAGE_START = 'feel-page';

/** Reads what a page shows. A read that fails does not stop the page: only its block says so. */
export async function openPage(url: URL, reads: (client: QueryClient) => readonly Promise<unknown>[] = () => []): Promise<PageData> {
  const client = createQueryClient();
  const answers = await Promise.allSettled(reads(client));
  const errors = answers.flatMap((answer): unknown[] => (answer.status === 'rejected' ? [answer.reason] : []));
  const page: PageData = {
    href: url.pathname + url.search,
    client,
    failed: errors.length > 0,
    forbidden: errors.some((error) => error instanceof ApiError && error.status === 403),
  };
  const context = requestContext();
  if (context) context.page = page;
  return page;
}

/** Whether a read of this page failed on the server. */
export const pageFailed = (): boolean => requestContext()?.page?.failed ?? false;

/** What the browser starts from, as the text of a <script type="application/json">. */
export function pageStart(): string {
  const page = requestContext()?.page;
  const start: PageStart = { href: page?.href ?? '/', state: page ? dehydrate(page.client) : { mutations: [], queries: [] } };
  // "<" escaped: no text of the backend can close the script.
  return JSON.stringify(start).replace(/</g, '\\\\u003c');
}
`
  );

const documentLib = (model) =>
  generated(
    DOCUMENT_FILE,
    `${HEADER(model.name)}import { useEffect } from 'react';
${multiLocale(model) ? "import { localized } from './i18n';\n" : ''}
/** A template of the spec with its values: fillTemplate('Order {item.number}', { 'item.number': '42' }). */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\\{([^{}]+)\\}/g, (_, key: string) => values[key.trim()] ?? '');
}

/** The title of the document for a page (document.title of the app). */
export const documentTitle = (page: string): string => fillTemplate(${localizedLiteral(model, (texts) => texts.app.document ?? '{page}', '  ')}, { page });

/**
 * Keeps the title of the document and the current breadcrumb as the page shown says. The server already wrote them: this is
 * for what changes afterwards in the browser.
 */
export function usePageHead(title: string, crumb: string | null = null): void {
  useEffect(() => {
    document.title = documentTitle(title);
  }, [title]);
  useEffect(() => {
    const current = document.querySelector('[data-feel-region="breadcrumbs"] [aria-current="page"]');
    if (crumb && current) current.textContent = crumb;
  }, [crumb]);
}
`
  );

export const readFile = (page) => `${pageDir(page)}/read-${page.name}.gen.ts`;
export const readName = (page) => `read${pascalCase(page.name)}`;
export const headFile = (page) => `${pageDir(page)}/${page.name}-head.gen.tsx`;

/** Las expresiones del título y de la miga de una página que salen de su dirección o de su registro. */
function headExpressions(page) {
  const from = breadcrumbOf(page.spec).from;
  return {
    title: templateParts(page.spec.document?.title).filter((part) => part.expr).map((part) => part.parsed),
    crumb: from ? parseExpression(from) : null
  };
}

/** ¿Cambian el título o la miga con los datos? Entonces los dice la lectura de la página, y una isla los mantiene. */
const hasLiveHead = (model, page) => {
  const { title, crumb } = headExpressions(page);
  return needsHead(model, page) && (title.length > 0 || crumb !== null);
};

export const hasHeadIsland = (model, page) => hasLiveHead(model, page) || Boolean(trackOf(page.spec));

/** ¿Lleva la miga de esta página el texto de su registro, y la enseña su layout? */
export const hasCrumb = (model, page) =>
  Boolean(breadcrumbOf(page.spec).from && model.layouts.find((l) => l.scope === page.layout?.scope && l.name === page.layout.name)?.regions.some((r) => r.type === 'breadcrumbs'));

const contextOf = (model, page) => ({ model, page, platform: ASTRO_PLATFORM, search: new Map(pageSearch(page)), uses: { params: false, search: false, state: new Set() } });

/**
 * Cuándo lee el servidor una sección: null si siempre; una expresión si depende de su flag, de la sesión o de la dirección; o
 * `false` si solo lo sabe el navegador (estado de cliente). Lo que no se ve no se pide: el backend podría negarlo.
 */
function shownCode(ctx, section, imports) {
  const conditions = [];
  const flag = featureCode(section);
  if (flag) {
    imports.add(FEATURES_FILE, 'isOn');
    conditions.push(flag);
  }
  if (section.visible !== undefined) {
    const uses = conditionUses();
    const code = conditionCode(section.visible, { session: 'user', route: 'params', query: 'search' }, uses);
    if (code === null) return false;
    importConditionHelpers(imports, uses);
    if (uses.roots.has('session')) ctx.uses.session = true;
    if (uses.roots.has('route')) ctx.uses.params = true;
    if (uses.roots.has('query')) ctx.uses.search = true;
    conditions.push(code);
  }
  return conditions.length ? conditions.join(' && ') : null;
}

/** Las lecturas de las opciones de un formulario que no dependen de lo escrito: sin ellas esperaría al navegador. */
function optionReads(ctx, section, imports) {
  if (section.type !== 'form') return [];
  return allFields(section.fields).flatMap((field) => {
    const ref = field.options?.operation;
    const op = ref ? ctx.model.operations.get(ref) : null;
    if (!op || op.kind !== 'query' || field.options.search || dependsOn(field).length || !collectionOf(op.success.body).found) return [];
    const args = operationArgs(ctx, op, field.options.params, {});
    return [{ call: `${ctx.platform.logic.queryCall(op, imports, { infinite: false })}(${args.params ?? ''})`, todo: args.todo, infinite: false }];
  });
}

/** Las lecturas de la página que el servidor puede hacer: `client.query(…)`, cada una con su condición. */
function readsOf(ctx, imports) {
  const lines = new Set();
  const add = (section, calls) => {
    const usable = calls.filter((c) => c.todo.length === 0);
    if (!usable.length) return;
    const shown = shownCode(ctx, section, imports);
    if (shown === false) return;
    for (const { call, infinite } of usable) {
      // Un estado de cliente en los parámetros: solo lo sabe el navegador.
      if (/State\b/.test(call) && ctx.uses.state.size) continue;
      const read = `client.${infinite ? 'infiniteQuery' : 'query'}(${call})`;
      lines.add(shown === null ? read : `...(${shown} ? [${read}] : [])`);
    }
  };
  for (const { section, read } of pageReads(ctx)) add(section, [readCall(ctx, section, read, imports)]);
  for (const { section, modal } of pageSections(ctx.page)) if (modal === null) add(section, optionReads(ctx, section, imports));
  return [...lines];
}

/**
 * read-<página>.gen.ts como `{ file, title, crumb }`, o null si la página no lee nada ni saca su título de un registro.
 * `title` y `crumb`: si la lectura los devuelve.
 */
export function pageRead(model, page) {
  const file = readFile(page);
  const imports = new Imports(file);
  const ctx = contextOf(model, page);
  const reads = readsOf(ctx, imports);
  const live = hasLiveHead(model, page);
  if (!reads.length && !live) return null;
  imports.add(PAGE_DATA_FILE, 'openPage');
  const after = [];
  const result = [];
  if (live) {
    const { title, crumb } = headExpressions(page);
    const exprs = [...title, ...(crumb ? [crumb] : [])];
    const record = pageRecord(page.spec);
    const read = record && exprs.some((e) => e.source === 'item') ? readOf(ctx, record.section) : null;
    if (read) {
      const { call } = readCall(ctx, record.section, read, imports);
      after.push(`  const record = page.client.getQueryData(${call}.queryKey);`);
    }
    const valueOf = (expr) => {
      if (expr.source === 'item' && read) {
        imports.add('src/common/lib/record.ts', 'fieldValue');
        imports.add('src/common/lib/record.ts', 'textOf');
        return `textOf(fieldValue(record ?? {}, ${str(expr.name)}))`;
      }
      if (expr.source === 'route' && page.routeParams.includes(expr.name)) {
        ctx.uses.params = true;
        return `params.${expr.name}`;
      }
      if (expr.source === 'query') {
        ctx.uses.search = true;
        return `search${prop(expr.name)} ?? ''`;
      }
      return "''";
    };
    const texts = `messages.pages${prop(camelCase(page.name))}`;
    const entries = [...new Map(exprs.map((e) => [`${e.source}.${e.name}`, e])).entries()];
    after.push(`  const values = { ${entries.map(([key, e]) => `${str(key)}: ${valueOf(e)}`).join(', ')} };`);
    if (title.length) {
      imports.add(messagesFile(page.module), 'messages');
      imports.add(DOCUMENT_FILE, 'documentTitle');
      imports.add(DOCUMENT_FILE, 'fillTemplate');
      result.push(`title: documentTitle(fillTemplate(${texts}.document, values))`);
    }
    if (crumb) result.push(`crumb: values[${str(`${crumb.source}.${crumb.name}`)}] || null`);
  }
  const head = [];
  if (ctx.uses.params) {
    imports.add(ROUTER_FILE, 'paramsAt');
    head.push(`  const params = paramsAt(${str(routePattern(page.path))}, url);`);
  }
  if (ctx.uses.search) {
    imports.add(ROUTER_FILE, 'searchAt');
    head.push(`  const search = searchAt(${str(routePattern(page.path))}, url);`);
  }
  if (ctx.uses.session) {
    imports.add(CONTEXT_FILE, 'requestContext');
    head.push('  const user = requestContext()?.user ?? null;');
  }
  const open = reads.length ? `openPage(url, (client) => [\n${reads.map((r) => `    ${r},`).join('\n')}\n  ])` : 'openPage(url)';
  const body = after.length || result.length ? `  const page = await ${open};\n${after.join('\n')}\n  return { ...page, ${result.join(', ')} };` : `  return ${open};`;
  const named = live ? headExpressions(page) : null;
  const content = generated(
    file,
    `${HEADER(model.name)}${imports.render()}

/** Reads on the server what ${page.id} shows, with the same queries as its sections${result.length ? ', and names the page after its record' : ''}. */
export async function ${readName(page)}(url: URL) {
${[...head, body].join('\n')}
}
`
  );
  return { file: content, title: Boolean(named?.title.length), crumb: Boolean(named?.crumb) };
}

/** <página>-head.gen.tsx: la isla sin aspecto de la página, o null si no le hace falta. */
export function pageHeadFile(model, page) {
  if (!hasHeadIsland(model, page)) return null;
  const file = headFile(page);
  const imports = new Imports(file);
  imports.add(ISLAND_FILE, 'island');
  const lines = [];
  const head = [];
  if (hasLiveHead(model, page)) {
    imports.add(pageHookFile(page), headHookName(page));
    lines.push(`  ${headHookName(page)}();`);
  }
  const uses = new Set();
  const searchKeys = new Set(pageSearch(page).map(([key]) => key));
  const call = trackCall(page.spec, (raw) => {
    const expr = parseExpression(raw);
    if (expr.source === 'literal') return literal(expr.value);
    if (expr.source === 'route' && page.routeParams.includes(expr.name)) return uses.add('params') && `params.${expr.name}`;
    if (expr.source === 'query' && searchKeys.has(expr.name)) return uses.add('search') && `search${prop(expr.name)}`;
    if (expr.source === 'session' && expr.path.length === 1) return uses.add('user') && `user?.${expr.name}`;
    return null;
  });
  if (call) {
    imports.add(ANALYTICS_GEN_FILE, 'useTrackOnce');
    if (uses.has('params')) head.push('  const params = route.useParams();');
    if (uses.has('search')) head.push('  const search = route.useSearch();');
    if (uses.has('user')) head.push(`  const user = ${imports.add(SESSION_STORE, 'useSessionStore')}((state) => state.user);`);
    lines.push(`  useTrackOnce(${call});`);
  }
  const route = uses.has('params') || uses.has('search') ? `\nconst route = ${imports.add(ROUTER_FILE, 'getRouteApi')}(${str(routePattern(page.path))});\n` : '';
  const name = `${pascalCase(page.name)}Head`;
  return generated(
    file,
    `${HEADER(model.name)}${imports.render()}
${route}
function ${name}() {
${[...head, ...lines].join('\n')}
  return null;
}

/** What ${page.id} does without showing it: ${[hasLiveHead(model, page) ? 'its title and breadcrumb follow its data' : null, call ? 'its event is recorded on entering (track)' : null].filter(Boolean).join('; ')}. */
export const PageHead = island(${name});
`
  );
}

export function dataFiles(model) {
  return [
    pageDataFile(model),
    ...(model.pages.some((page) => needsHead(model, page)) ? [documentLib(model)] : []),
    ...model.pages.flatMap((page) => [pageRead(model, page)?.file, pageHeadFile(model, page)]).filter(Boolean)
  ];
}
