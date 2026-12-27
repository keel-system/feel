// Las rutas (src/pages, generadas): una por dirección del diseño, que lee los datos de la página y solo compone documento,
// layout y página. Y la tabla de páginas que leen las guardas y el documento. La página es del agente y vive en su módulo
// (blocks.js).

import { camelCase, templateParts } from '@feel-system/feel-core/gen';
import { featureCode, localizedLiteral, multiLocale } from '@feel-system/feel-core/gen/code';
import { customSectionFiles, pageHook } from '@feel-system/feel-react/shared';
import { pageViewFiles } from './blocks.js';
import { hasCrumb, hasHeadIsland, headFile, pageRead, readFile, readName } from './data.js';
import { ASTRO_PLATFORM } from './router.js';
import { DOCUMENT_ASTRO, HEADER, PAGES_FILE, ROUTES_DIR, addresses, bySpecificity, generated, layoutComponent, layoutFile, pageComponent, pageFile, relativeImport, routeFile, routePattern, str } from './render.js';

/** El título del documento de una página en un idioma, sin los valores de su registro (esos los pone la ruta). */
function documentTitle(page, texts) {
  const own = texts.modules[page.module].pages[page.name];
  const templated = templateParts(page.spec.document?.title).some((part) => part.expr);
  const title = (templated ? null : own.document) ?? own.title ?? texts.app.title;
  return (texts.app.document ?? '{page}').replace(/\{page\}/g, () => title);
}

function pagesFile(model) {
  const rows = model.pages
    .flatMap((page) => addresses(page).map((address) => ({ pattern: routePattern(address), page })))
    .sort((a, b) => bySpecificity(a.pattern, b.pattern));
  const constant = (page) => camelCase(`${page.module}-${page.name}`);
  const flagged = model.pages.some((page) => featureCode(page.spec));
  const blocks = model.pages.map(
    (page) => `/** ${page.path} */
const ${constant(page)}: PageInfo = {
  id: ${str(page.id)},
  title: () => ${localizedLiteral(model, (texts) => documentTitle(page, texts), '  ')},
  access: { authenticated: ${page.access === 'authenticated'}, roles: [${page.roles.map(str).join(', ')}], permissions: [${page.permissions.map(str).join(', ')}] },
  exists: () => ${featureCode(page.spec) ?? 'true'},
};`
  );
  return generated(
    PAGES_FILE,
    `${HEADER(model.name)}${flagged ? "import { isOn } from './lib/features.gen';\n" : ''}${multiLocale(model) ? "import { localized } from './lib/i18n';\n" : ''}import type { Access } from './stores/session.store';

export interface PageInfo {
  id: string;
  /** The title of the document, in the language of the request. */
  title: () => string;
  /** Who may see it. */
  access: Access & { authenticated: boolean };
  /** Its feature flag: with it off, the page does not exist. */
  exists: () => boolean;
}

${blocks.join('\n\n')}

/** The page of every route, by its Astro pattern (a modal or a tab with its own address has the one of its page). */
const PAGES: Readonly<Record<string, PageInfo>> = {
${rows.map(({ pattern, page }) => `  ${str(pattern)}: ${constant(page)},`).join('\n')}
};

export const pageAt = (routePattern: string): PageInfo | undefined => (Object.hasOwn(PAGES, routePattern) ? PAGES[routePattern] : undefined);
`
  );
}

/** La página a la que lleva un 403 al leer (errors.403), si no es esta. */
function refusedPath(model, page) {
  const target = model.errors?.forbidden?.navigate ? model.page(model.errors.forbidden.navigate) : null;
  return target && target !== page ? target.path : null;
}

/** Una ruta: lee la página y pone el documento, el layout y la página. */
function routeOf(model, page, file, note) {
  const from = (target) => str(relativeImport(file, target));
  const view = pageComponent(page);
  const layout = page.layout ? layoutComponent(page.layout) : null;
  const read = pageRead(model, page);
  const head = hasHeadIsland(model, page);
  const title = Boolean(read?.title);
  const crumb = Boolean(read?.crumb) && hasCrumb(model, page);
  const refused = read ? refusedPath(model, page) : null;
  const names = [title ? 'title' : null, crumb ? 'crumb' : null, refused ? 'forbidden' : null].filter(Boolean);
  const opened = read ? `\n${names.length ? `const { ${names.join(', ')} } = ` : ''}await ${readName(page)}(Astro.url);${refused ? `\n// The backend refused what the page shows (errors.403).\nif (forbidden) return Astro.redirect(${str(refused)});` : ''}` : '';
  const inner = layout ? [`  <${layout}${crumb ? ' crumb={crumb}' : ''}>`, `    <${view} />`, `  </${layout}>`] : [`  <${view} />`];
  const lines = [...inner, ...(head ? ['  <PageHead client:load />'] : [])];
  return generated(
    file,
    `---
${HEADER(model.name)}// ${note}
import Document from ${from(DOCUMENT_ASTRO)};
${layout ? `import ${layout} from ${from(layoutFile(page.layout))};\n` : ''}${head ? `import { PageHead } from ${from(headFile(page).replace(/\.tsx$/, ''))};\n` : ''}import ${view} from ${from(pageFile(page))};
${read ? `import { ${readName(page)} } from ${from(readFile(page))};\n` : ''}${opened}${opened ? '\n' : ''}---

<Document${title ? ' title={title}' : ''}>
${lines.join('\n')}
</Document>
`
  );
}

/** 404 y 500 sin página propia en el diseño (routing.notFound, routing.error). */
function plainRoute(model, file, body, note) {
  return generated(
    file,
    `---
${HEADER(model.name)}// ${note}
import Document from ${str(relativeImport(file, DOCUMENT_ASTRO))};
import { messages } from ${str(relativeImport(file, 'src/common/messages.ts'))};
---

<Document>
${body}
</Document>
`
  );
}

/** La lógica de una página (la de feel-react, con el router de aquí), su vista y sus secciones custom. */
function pageParts(model, page) {
  const { file, hooks } = pageHook(model, page, { platform: ASTRO_PLATFORM });
  return [file, ...pageViewFiles(model, page, hooks), ...customSectionFiles(model, page, hooks, { platform: ASTRO_PLATFORM })];
}

/** Las direcciones que solo llevan a otra (astro.config.mjs): '/' sin página propia y las antiguas de routing.redirects. */
export function redirects(model) {
  const out = {};
  if (!model.pages.some((p) => p.path === '/')) {
    const home = (model.routing.home ? model.page(model.routing.home) : null) ?? model.pages[0];
    if (home && !home.path.includes(':')) out['/'] = routePattern(home.path);
  }
  for (const { from, to } of model.routing.redirects) {
    const target = model.page(to);
    if (target && !target.routeParams.length) out[routePattern(from)] = routePattern(target.path);
  }
  return out;
}

export function pageFiles(model) {
  const ref = (id) => (id ? (model.page(id) ?? null) : null);
  const [notFound, error] = [ref(model.routing.notFound), ref(model.routing.error)];
  return [
    pagesFile(model),
    ...model.pages.flatMap((page) =>
      addresses(page).map((address) =>
        routeOf(model, page, routeFile(address), address === page.path ? `${page.id} (${page.path}). Who may see it: src/middleware.ts.` : `${address}: part of ${page.id}, with its own address.`)
      )
    ),
    notFound
      ? routeOf(model, notFound, `${ROUTES_DIR}/404.astro`, `An address that does not exist (routing.notFound): ${notFound.id}.`)
      : plainRoute(model, `${ROUTES_DIR}/404.astro`, `  <main class="hero min-h-96">\n    <div class="hero-content text-center">\n      <h1 class="text-2xl font-bold">{messages.notFound}</h1>\n    </div>\n  </main>`, 'An address that does not exist.'),
    error
      ? routeOf(model, error, `${ROUTES_DIR}/500.astro`, `The server failed (routing.error): ${error.id}.`)
      : plainRoute(model, `${ROUTES_DIR}/500.astro`, `  <main role="alert" class="alert alert-error m-4">\n    <span>{messages.error}</span>\n    <a href="" class="btn btn-sm">{messages.retry}</a>\n  </main>`, 'The server failed.'),
    ...model.pages.flatMap((page) => pageParts(model, page))
  ];
}
