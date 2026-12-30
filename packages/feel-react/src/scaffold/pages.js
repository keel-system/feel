// Páginas. Por cada página del diseño:
//   - use-<page>.gen.ts (generado): la lógica, un hook por sección. Lee la ruta y los search params,
//     carga con useSuspenseQuery (las mismas queryOptions que el loader de la ruta: misma clave de
//     caché), ejecuta las mutaciones con sus outcomes (toast, alert, reload, navigate, close), pide
//     confirmación y valida los formularios con un schema Zod sacado de `fields` y del contrato. El
//     formulario de auth.signIn abre la sesión (auth.gen.ts) y una acción signOut la cierra.
//   - <page>-page.tsx (sembrada, del agente): la vista. Compone los renderers de common/sections con
//     lo que devuelve cada hook; el agente la ajusta al diseño de Figma sin tocar la lógica.
//   - messages.gen.ts del módulo: todos los textos del spec. Nunca hay literales visibles en JSX.
//   - custom: un componente en modules/<m>/components/ con la descripción y las notas del spec (del agente). Si lee
//     una operación o declara acciones, su hook se genera como el de las demás secciones y el componente ya lo usa.

import { allFields, breadcrumbOf, camelCase, childRoutes, customReadOf, keepsTab, pageRecord, parseExpression, pascalCase, sectionTexts, templateParts, words } from '@feel-system/feel-core/gen';
import { conditionsFile, usesConditions } from './conditions.js';
import { infiniteOf, pagingLibFile } from './paging.js';
import { DOCUMENT_FILE, headFiles, needsHead } from './head.js';
import { optimisticLibFile, realtimeLibFile, usesOptimistic, usesRealtime } from './live.js';
import { DEBOUNCE_FILE, DOWNLOAD_FILE, hookName, REACT_LOGIC, UPLOAD_FILE } from './logic.js';
import { WEB } from './platform.js';
import { generated, HEADER, messagesFile, pageComponent, pageDir, pageFile, seed, str } from './render.js';
import { actionKeys, buttonProps, childOf, collectionOptions, columnsLibFile, conditional, formSchemaFile, hasLogic, hasRowLink, hooksInfo, Imports, indentBlock, localModals, menuItems, messagesFor, narrowOnly, notesTodo, objKey, opensModal, operationPrefix, pageReads, pageSearch, pageSections, paginated, prop, readCall, readOf, sectionLogic, sortLibFile } from '@feel-system/feel-core/gen/code';
export { hookName } from './logic.js';
export { Imports, messagesFor, pageNeeds, pageSearch } from '@feel-system/feel-core/gen/code';

const humanize = (name) => {
  const text = words(name).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function customFile(page, section) {
  return `src/modules/${page.module}/components/${section.id}/${section.id}.tsx`;
}

export const pageHookFile = (page) => `${pageDir(page)}/use-${page.name}.gen.ts`;

/** Id de la ruta de TanStack Router de una página (con el layout sin path delante). */
export const pageRouteId = (page) => WEB.router.routeId(page);

/** El router de los hooks (plataforma): TanStack Router en la web. */
const routerOf = (ctx) => ctx.platform.router;

const RENDERERS = new Set(['Section', 'FormSection', 'TableSection', 'ListSection', 'CardsSection', 'DetailSection', 'StatsSection', 'ChartSection', 'HeroSection', 'ContentSection', 'TabsSection']);
function viewName(section) {
  const name = `${pascalCase(section.id)}${section.type === 'tabs' ? 'Tabs' : 'Section'}`;
  return RENDERERS.has(name) ? `Page${name}` : name;
}

export function downloadLibFile(model) {
  return generated(
    DOWNLOAD_FILE,
    `${HEADER(model.name)}import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/** The params of an operation, as the typed client takes them. */
interface DownloadParams {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

/**
 * Saves what an operation returns as a file, named as the server says (Content-Disposition) or by filename.
 * Fails with an ApiError like the typed client.
 */
export async function downloadFile(path: string, params: DownloadParams, filename: string): Promise<void> {
  const filled = path.replace(/\\{([^}]+)\\}/g, (_, name: string) => encodeURIComponent(String(params.path?.[name] ?? '')));
  const url = new URL(apiUrl(filled), window.location.href);
  for (const [key, value] of Object.entries(params.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null && item !== '') url.searchParams.append(key, String(item));
    }
  }
  const token = useSessionStore.getState().token;
  const response = await fetch(url, { credentials: 'include', headers: token ? { Authorization: \`Bearer \${token}\` } : {} });
  if (!response.ok) throw new ApiError(response.status, null, response.statusText);
  const blob = await response.blob();
  const named = /filename\\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(response.headers.get('content-disposition') ?? '');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = named ? decodeURIComponent(named[1] ?? filename) : filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}
`
  );
}

/** src/common/lib/upload.ts: XHR (fetch no informa del progreso de una subida), con la sesión y el error del cliente. */
export function uploadLibFile(model) {
  return generated(
    UPLOAD_FILE,
    `${HEADER(model.name)}import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/**
 * Uploads one file as multipart/form-data (the part \`field\`) to an operation of the contract, reporting progress
 * from 0 to 1, and resolves its JSON response. Fails with an ApiError like the typed client.
 */
export function uploadFile(method: string, path: string, field: string, file: File, onProgress?: (fraction: number) => void): Promise<object | null> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, apiUrl(path));
    xhr.withCredentials = true;
    const token = useSessionStore.getState().token;
    if (token) xhr.setRequestHeader('Authorization', \`Bearer \${token}\`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(xhr.status, null, xhr.statusText));
        return;
      }
      try {
        resolve(xhr.responseText ? (JSON.parse(xhr.responseText) as object) : null);
      } catch {
        resolve(null);
      }
    };
    xhr.onerror = () => reject(new ApiError(0, null, 'network error'));
    const body = new FormData();
    body.append(field, file);
    xhr.send(body);
  });
}
`
  );
}

/**
 * use-<página>.gen.ts: la lógica de la página, un hook por sección. `platform` (feel-react/shared) decide el router
 * del que importa y el tipo de los archivos elegidos; sin ella, la web. Devuelve el archivo y, por sección, lo que
 * la vista necesita saber de su hook.
 */
export function pageHook(model, page, { platform = WEB } = {}) {
  const file = pageHookFile(page);
  const imports = new Imports(file);
  const search = pageSearch(page);
  const ctx = { model, page, platform: { logic: REACT_LOGIC, ...platform }, search: new Map(search), needsReload: false, needsRoute: false, uses: {}, childApis: new Map() };
  const entries = pageSections(page).filter(({ section }) => hasLogic(ctx, section));
  const hooks = entries.map((entry) => ({ entry, ...sectionLogic(ctx, entry, imports) }));
  imports.add(messagesFile(page.module), 'messages');
  const head = needsHead(model, page) ? headHook(ctx, imports) : '';
  const modalHooks = childRoutes(page)
    .filter((child) => child.kind === 'modal')
    .map((child) => modalHook(ctx, child, imports))
    .join('');

  const blocks = [];
  if (ctx.needsRoute || ctx.childApis.size) imports.add(routerOf(ctx).module, 'getRouteApi');
  if (ctx.needsRoute) blocks.push(`const route = getRouteApi(${str(routerOf(ctx).routeId(page))});`);
  for (const [name, id] of ctx.childApis) blocks.push(`const ${name} = getRouteApi(${str(id)});`);
  blocks.push(`const texts = messages.pages${prop(camelCase(page.name))}.sections;`);
  if (ctx.needsReload) {
    imports.add('@tanstack/react-query', 'QueryClient', { type: true });
    const reads = [...new Map(pageReads(ctx).map(({ read }) => [read.op.ref, read.op])).values()];
    const invalidations = reads.map((op) => `    queryClient.invalidateQueries({ queryKey: ${operationPrefix(op, imports)} }),`);
    blocks.push(
      invalidations.length
        ? `/** on.success.reload: refetch what this page reads. */\nconst reload = (queryClient: QueryClient) =>\n  Promise.all([\n${invalidations.join('\n')}\n  ]);`
        : `/** on.success.reload: this page reads nothing of its own, so refetch every active query. */\nconst reload = (queryClient: QueryClient) => queryClient.invalidateQueries();`
    );
  }
  const content = `${HEADER(model.name)}${imports.render()}

${blocks.join('\n\n')}

${head}${modalHooks}${hooks.map((h) => h.code).join('\n')}`;
  return { file: generated(file, content), hooks };
}

export const modalHookName = (child) => `use${pascalCase(child.id)}Modal`;

/** use<Modal>Modal (D5): un modal con dirección propia está abierto mientras coincide; cerrarlo vuelve a la página. */
function modalHook(ctx, child, imports) {
  const { page } = ctx;
  imports.add(routerOf(ctx).module, 'useMatch');
  imports.add(routerOf(ctx).module, 'useNavigate');
  const lines = [`  const match = useMatch({ from: ${str(routerOf(ctx).childRouteId(page, child))}, shouldThrow: false });`, '  const navigate = useNavigate();'];
  if (page.routeParams.length) {
    ctx.needsRoute = true;
    lines.push('  const params = route.useParams();');
  }
  const params = page.routeParams.length ? `, params: { ${page.routeParams.map((n) => `${objKey(n)}: params.${n}`).join(', ')} }` : '';
  return `/** Modal "${child.id}" (its own address: ${child.segment}): open while it matches; closing goes back to the page. */
export function ${modalHookName(child)}() {
${lines.join('\n')}
  return {
    open: match !== undefined,
    // Closed with Back, the <dialog> reports its close once the route no longer matches: do not navigate again.
    close: () => {
      if (match) void navigate({ to: ${str(routerOf(ctx).path(page.path))}${params}, search: true });
    },
  };
}

`;
}

export const headHookName = (page) => `use${pascalCase(page.name)}Head`;

/**
 * use<Página>Head (D5): el título del documento y el texto de la miga actual. Lee el registro de la página con
 * useQuery (las mismas queryOptions que su sección: caché compartida, sin suspender la página).
 */
function headHook(ctx, imports) {
  const { page } = ctx;
  ctx.uses = { params: false, search: false };
  const pageTexts = `messages.pages${prop(camelCase(page.name))}`;
  const exprs = [
    ...templateParts(page.spec.document?.title).filter((part) => part.expr).map((part) => part.parsed),
    ...(breadcrumbOf(page.spec).from ? [parseExpression(breadcrumbOf(page.spec).from)] : [])
  ];
  const lines = [];
  const record = pageRecord(page.spec);
  const read = record && exprs.some((e) => e.source === 'item') ? readOf(ctx, record.section) : null;
  if (read) {
    const { call } = readCall(ctx, record.section, read, imports);
    imports.add('@tanstack/react-query', 'useQuery');
    lines.push(`  const { data: record } = useQuery(${call});`);
  }
  const valueOfExpr = (expr) => {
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
  const keys = [...new Map(exprs.map((e) => [`${e.source}.${e.name}`, e])).values()];
  if (keys.length) lines.push(`  const values = { ${keys.map((e) => `${str(`${e.source}.${e.name}`)}: ${valueOfExpr(e)}`).join(', ')} };`);
  const head = [];
  if (ctx.uses.params) head.push('  const params = route.useParams();');
  if (ctx.uses.search) head.push('  const search = route.useSearch();');
  if (ctx.uses.params || ctx.uses.search) ctx.needsRoute = true;
  imports.add(DOCUMENT_FILE, 'usePageHead');
  const title = page.spec.document?.title ? `${imports.add(DOCUMENT_FILE, 'fillTemplate')}(${pageTexts}.document, values)` : `${pageTexts}.title`;
  const from = breadcrumbOf(page.spec).from;
  const crumb = from ? `values[${str(from)}] || null` : null;
  return `/** Document title and breadcrumb of the page (document.title, breadcrumb). */
export function ${headHookName(page)}() {
${[...head, ...lines].join('\n')}${head.length || lines.length ? '\n' : ''}  usePageHead(${title}${crumb ? `, ${crumb}` : ''});
}

`;
}

const jsxProps = (props) => Object.entries(props).map(([k, v]) => ` ${k}="${v}"`).join('');
const objProps = (props) => `{ ${Object.entries(props).map(([k, v]) => `${k}: ${str(v)}`).join(', ')} }`;

/**
 * Las piezas de la vista sembrada que cambian con la plataforma (`platform.view`): el evento de pulsar, los enlaces,
 * el botón de enviar, los filtros, el enlace de una fila, el marco de la página y cómo se pinta un modal. Esta es la
 * de la web (HTML y el Link del router de la plataforma); feel-expo da la suya. Cada método devuelve líneas o texto de JSX y añade sus
 * importaciones a `view.imports`.
 */
const WEB_VIEW = {
  /** El evento de pulsar un botón. */
  press: 'onClick',
  /** Un enlace con aspecto de botón (navigate, open de un modal con route): `target` es el objeto del enlace. */
  link(view, target, props, label) {
    view.imports.add('src/common/components/button/button.variants.ts', 'buttonVariants');
    view.imports.add(view.router, 'Link');
    return [`<Link {...${target}} className={buttonVariants(${objProps(props)})}>`, `  ${label}`, '</Link>'];
  },
  /** Un enlace externo (kind: link). */
  external(view, href, props, label) {
    view.imports.add('src/common/components/button/button.variants.ts', 'buttonVariants');
    return [`<a href={${href}} target="_blank" rel="noreferrer" className={buttonVariants(${objProps(props)})}>`, `  ${label}`, '</a>'];
  },
  /** La etiqueta de apertura del botón que envía un formulario (`attrs`: sus props, ya con espacio delante). */
  submit: (attrs, loading) => `<Button type="submit"${attrs} loading={${loading}}>`,
  /** El prop `actions` de un formulario con sus botones. */
  formActions: (buttons) => `actions={\n${buttons}\n      }`,
  /** El prop `rowLink` de una colección: el título de cada elemento lleva a `section.rowLink(row)`. */
  rowLink(view, section) {
    view.imports.add(view.router, 'Link');
    // Con el título sin dibujar, el enlace mismo cubre el elemento: no hay texto del que estirarlo.
    const classes = section.item?.titleHidden ? 'absolute inset-0' : 'link link-hover after:absolute after:inset-0';
    return 'rowLink={(row, content) => (\n        <Link {...section.rowLink(row)} className="' + classes + '">\n          {content}\n        </Link>\n      )}';
  },
  filters: (section, view, indent) => filtersJsx(section, view, indent),
  /** Un modal del diseño: el componente que lo pinta según su kind (D5). */
  overlay(modal) {
    if (modal.kind === 'drawer') return { tag: 'Drawer', extra: '', file: 'src/common/components/drawer/drawer.tsx' };
    return { tag: 'Modal', extra: modal.kind === 'sheet' ? ' position="bottom"' : '', file: 'src/common/components/modal/modal.tsx' };
  },
  /** Los modales con route (D5) se pintan en la página (true) o son pantallas aparte (false). */
  routedModalsInPage: true,
  /** El marco de la página: el título y lo que lleva dentro (líneas ya sangradas). */
  page: ({ title, body }) => `    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{${title}}</h1>
${body}    </section>`,
  /** Lo que el comentario de la vista dice que la regenera. */
  generator: 'feel-react'
};

/** El módulo del Link de las vistas: el del router de la plataforma. */
const linkModule = (platform) => (platform?.router ?? WEB.router).module;

const viewOf = (ctx) => ctx.platform?.view ?? WEB_VIEW;

/**
 * Una entrada con submenú (menu, D20): su enlace y, al lado, lo que lo abre. Es un `details`: se abre sin JavaScript y no
 * tapa el enlace. Lo que lo abre se llama «Submenú de <entrada>» (`submenu`): es como lo busca la aceptación.
 */
const CLOSE = "onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}";
function menuJsx(ctx, action, ref, lines, { view, list, sectionVar, section }) {
  view.imports.add(view.router, 'Link');
  const items = Array.isArray(action.menu)
    ? section.actions.flatMap((item, i) => {
        if (!action.menu.includes(item.id)) return [];
        const entry = `${sectionVar}.${list}${prop(actionKeys(section.actions)[i])}`;
        const link = item.kind === 'link' ? `<a href={${entry}.href} target="_blank" rel="noreferrer" ${CLOSE}>{${entry}.label}</a>` : `<Link {...${entry}.link} ${CLOSE}>{${entry}.label}</Link>`;
        return [`<li>${link}</li>`];
      })
    : [`{${ref}.menu.map((item, index) => (`, '  <li key={index}>', `    <Link {...item.link} ${CLOSE}>{item.label}</Link>`, '  </li>', '))}'];
  return [
    '<div className="flex items-center">',
    ...lines.map((l) => `  ${l}`),
    '  <details className="dropdown dropdown-end">',
    `    <summary className="btn btn-square btn-ghost btn-sm" aria-label={${ref}.submenu}>`,
    '      <span aria-hidden="true">▾</span>',
    '    </summary>',
    '    <ul className="menu dropdown-content z-10 mt-1 w-52 rounded-box bg-base-100 text-base-content shadow-sm">',
    ...items.map((l) => `      ${l}`),
    '    </ul>',
    '  </details>',
    '</div>'
  ];
}

function actionJsx(ctx, action, key, opts) {
  const { list, sectionVar, row, view, info } = opts;
  const V = viewOf(ctx);
  const press = V.press;
  const passRow = row && info?.rowArgs.has(key);
  const ref = `${sectionVar}.${list}${prop(key)}`;
  const op = action.operation ? ctx.model.operations.get(action.operation) : null;
  const flags = info?.actionFlags?.get(`${list}.${key}`) ?? {};
  const { props: baseProps, unknown } = buttonProps(action, { row: Boolean(row), method: op?.method });
  const disabled = flags.disabled ? `${ref}.disabled${flags.rowDisabled ? '(row)' : ''}` : null;
  // Los botones reciben disabled como expresión; los enlaces, si pueden desactivarse, se pintan como botón desactivado.
  const props = baseProps;
  const attrs = (p) => `${jsxProps(p)}${disabled ? ` disabled={${disabled}}` : ''}`;
  const label = `{${ref}.label}`;
  const lines = [];
  if (unknown.length) lines.push(`{/* TODO(feel): style "${unknown.join(' ')}" is no variant of Button: add one in button.variants.ts or drop it. */}`);
  // Un panel del layout (DSL 0.3) lo abre el navegador.
  if (action.panel) {
    view.imports.add('src/common/components/button/button.tsx', 'Button');
    return [...lines, `<Button${jsxProps(props)} popoverTarget="${action.panel.id}"${action.panel.below ? ` className="${narrowOnly(action.panel.below)}"` : ''}>`, `  ${label}`, '</Button>'];
  }
  switch (action.kind) {
    case 'operation':
      if (op?.kind === 'mutation') {
        lines.push(`<Button${attrs(props)} loading={${ref}.pending} ${press}={() => void ${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      } else {
        lines.push(`<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${action.operation ?? 'needs'} */}>`, `  ${label}`, '</Button>');
      }
      break;
    case 'navigate':
    case 'link': {
      const link = action.kind === 'navigate' ? V.link(view, `${ref}.link${passRow ? '(row)' : ''}`, props, label) : V.external(view, `${ref}.href`, props, label);
      if (disabled) {
        view.imports.add('src/common/components/button/button.tsx', 'Button');
        lines.push(`{${disabled} ? (`, `  <Button${jsxProps(props)} disabled>`, `    ${label}`, '  </Button>', ') : (', ...link.map((l) => `  ${l}`), ')}');
      } else lines.push(...link);
      break;
    }
    case 'search':
      // search (D20): una caja con el nombre de la acción; al enviarla, la página de destino.
      view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Input');
      lines.push(
        '<form',
        '  role="search"',
        '  onSubmit={(event) => {',
        '    event.preventDefault();',
        `    ${ref}.run(String(new FormData(event.currentTarget).get('text') ?? ''));`,
        '  }}',
        '>',
        `  <Input name="text" type="search" aria-label={${ref}.label} placeholder={${ref}.label} />`,
        '</form>'
      );
      break;
    case 'open':
      if (childOf(ctx.page, 'modal', action.to)) {
        // Con dirección propia: un enlace, como una navegación.
        lines.push(...V.link(view, `${ref}.link${passRow ? '(row)' : ''}`, props, label));
      } else lines.push(`<Button${attrs(props)} ${press}={() => open(${ref}.modal)}>`, `  ${label}`, '</Button>');
      break;
    case 'signOut':
      lines.push(`<Button${attrs(props)} ${press}={() => void ${ref}.run()}>`, `  ${label}`, '</Button>');
      break;
    case 'set':
    case 'add':
    case 'remove':
      // D8: cambia el estado de cliente; solo es async si confirma o navega después.
      lines.push(`<Button${attrs(props)} ${press}={() => ${flags.sync ? '' : 'void '}${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      break;
    case 'download':
      if (op) lines.push(`<Button${attrs(props)} ${press}={() => void ${ref}.run(${passRow ? 'row' : ''})}>`, `  ${label}`, '</Button>');
      else lines.push(`<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${action.needs ? 'needs' : 'download'} */}>`, `  ${label}`, '</Button>');
      break;
    case 'submit':
      if (opts.wizard) {
        // Un asistente envía en su último paso; antes, «siguiente».
        view.imports.add('src/common/messages.ts', 'messages as common');
        lines.push(
          `{${sectionVar}.wizard.last ? (`,
          `  ${V.submit(attrs(props), `${sectionVar}.pending`)}`,
          `    ${label}`,
          '  </Button>',
          ') : (',
          `  <Button variant="primary" ${press}={() => void ${sectionVar}.wizard.next()}>`,
          '    {common.next}',
          '  </Button>',
          ')}'
        );
      } else lines.push(V.submit(attrs(props), `${sectionVar}.pending`), `  ${label}`, '</Button>');
      break;
    default:
      // Desactivada siempre (un destino por diseñar): no hay nada que resolver.
      if (action.disabled === true) lines.push(`<Button${attrs(props)}>`, `  ${label}`, '</Button>');
      else lines.push(
        `<Button${attrs(props)} ${press}={() => undefined /* TODO(feel): ${(action.description ?? 'custom action').replace(/\*\//g, '* /')} */}>`,
        `  ${label}`,
        '</Button>'
      );
  }
  if (lines.some((l) => /^\s*<Button[ >]/.test(l))) view.imports.add('src/common/components/button/button.tsx', 'Button');
  if (flags.total) {
    // total (D20): la suma tras la etiqueta, dentro del enlace o botón (forma parte de su nombre).
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim() === label) lines[i] = lines[i].replace(label, `${label} {${ref}.total}`);
  }
  if (flags.badge) {
    // badge (D8): el número tras la etiqueta, dentro del botón o enlace (forma parte de su nombre); con 0 no se ve.
    view.imports.add('src/common/components/badge/badge.tsx', 'Badge');
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim() !== label) continue;
      const pad = lines[i].slice(0, lines[i].indexOf('{'));
      lines.splice(i + 1, 0, `${pad}{${ref}.badge ? <Badge size="sm">{${ref}.badge}</Badge> : null}`);
    }
  }
  if (flags.track) {
    // track (D10): el evento al pulsar un enlace, abrir un modal, cerrar sesión o una acción custom.
    const call = `${ref}.track(${flags.trackRow ? 'row' : ''})`;
    const handler = new RegExp(`${press}=\\{\\(\\) => (.*)\\}>$`);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*<(Link|a) /.test(line)) lines[i] = line.replace(/<(Link|a) /, `<$1 ${press}={() => ${call}} `);
      else if (line.includes(`${press}={() => undefined `)) lines[i] = line.replace(`${press}={() => undefined `, `${press}={() => ${call} `);
      else if (handler.test(line)) lines[i] = line.replace(handler, `${press}={() => { ${call}; $1; }}>`);
    }
  }
  const shown = action.menu ? menuJsx(ctx, action, ref, lines, opts) : lines;
  if (flags.visible) return [`{${ref}.visible${flags.rowVisible ? '(row)' : ''} ? (`, ...shown.map((l) => `  ${l}`), ') : null}'];
  return shown;
}

export function actionsJsx(ctx, section, list, opts, indent) {
  const actions = section[list] ?? [];
  if (!actions.length) return null;
  const keys = actionKeys(actions);
  const inMenu = menuItems(actions);
  const lines = actions.flatMap((action, i) => (inMenu.has(action.id) || (opts.only && !opts.only.includes(action)) ? [] : actionJsx(ctx, action, keys[i], { list, ...opts, section })));
  if (opts.wizard) {
    // «Anterior» antes de los botones del formulario, salvo en el primer paso.
    opts.view.imports.add('src/common/components/button/button.tsx', 'Button');
    opts.view.imports.add('src/common/messages.ts', 'messages as common');
    lines.unshift(
      `{${opts.sectionVar}.wizard.first ? null : (`,
      `  <Button appearance="outline" ${viewOf(ctx).press}={${opts.sectionVar}.wizard.back}>`,
      '    {common.previous}',
      '  </Button>',
      ')}'
    );
  }
  return ['<>', ...lines.map((l) => `  ${l}`), '</>'].map((l) => indent + l).join('\n');
}

function filtersJsx(section, view, indent) {
  view.imports.add('src/common/components/button/button.tsx', 'Button');
  view.imports.add('src/common/messages.ts', 'messages as common');
  // Varios valores viajan separados por comas, como los escribe un enlace a la página ya filtrada.
  const several = (f) => f.widget === 'multiselect' && Array.isArray(f.options);
  const values = section.filters.map((f) => `${objKey(f.name)}: ${several(f) ? `data.getAll(${str(f.name)}).join(',')` : `String(data.get(${str(f.name)}) ?? '')`} || undefined`).join(', ');
  const controls = section.filters.flatMap((f) => {
    const label = `section.text.filters${prop(f.name)}.label`;
    const value = `section.filters${prop(f.name)} ?? ''`;
    // Un filtro `radio` se siembra como desplegable: con radios nadie podría quitarlo una vez elegido (F141).
    if ((['select', 'radio'].includes(f.widget) || several(f)) && Array.isArray(f.options)) {
      view.imports.add('src/common/components/form-controls/form-controls.tsx', several(f) ? 'MultiSelect' : 'Select');
      const options = `[${f.options.map((o) => `{ value: ${str(String(o.value))}, label: section.text.filters${prop(f.name)}.options${prop(String(o.value))} }`).join(', ')}]`;
      if (several(f)) return [`<MultiSelect name="${f.name}" aria-label={${label}} defaultValue={section.filters${prop(f.name)}?.split(',') ?? []} options={${options}} />`];
      return [`<Select name="${f.name}" aria-label={${label}} defaultValue={${value}} options={${options}} placeholder="" />`];
    }
    const type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'search';
    view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Input');
    return [`<Input name="${f.name}" type="${type}" aria-label={${label}} defaultValue={${value}} />`];
  });
  return [
    '<form',
    '  className="flex flex-wrap items-end gap-3"',
    '  onSubmit={(event) => {',
    '    event.preventDefault();',
    '    const data = new FormData(event.currentTarget);',
    `    section.setFilters({ ${values} });`,
    '  }}',
    '>',
    ...controls.map((c) => `  ${c}`),
    '  <Button type="submit" appearance="outline">',
    '    {common.search}',
    '  </Button>',
    '</form>'
  ]
    .map((l) => indent + l)
    .join('\n');
}

const RENDERER_OF = {
  table: 'TableSection',
  list: 'ListSection',
  cards: 'CardsSection',
  detail: 'DetailSection',
  stats: 'StatsSection',
  chart: 'ChartSection',
  hero: 'HeroSection',
  content: 'ContentSection',
  form: 'FormSection',
  tabs: 'TabsSection'
};

/** Componente de una sección en la vista: llama a su hook y pinta su renderer de common. */
function sectionView(ctx, entry, info, view) {
  const { section } = entry;
  const V = viewOf(ctx);
  const renderer = RENDERER_OF[section.type];
  view.imports.add(`src/common/sections/${section.type}-section.tsx`, renderer);
  view.imports.add(pageHookFile(ctx.page), hookName(section));
  const opts = { sectionVar: 'section', view, info };
  const p = [];
  const t = sectionTexts(section);
  if (t.title && section.type !== 'chart') p.push('title={section.text.title}');
  if (section.type === 'chart' && t.title) p.push('title={section.text.title}');
  const toolbar = section.type === 'form' ? null : actionsJsx(ctx, section, 'actions', { ...opts, list: 'actions' }, '        ');
  switch (section.type) {
    case 'table':
    case 'list':
    case 'cards': {
      p.push(section.type === 'table' ? 'columns={section.columns}' : 'item={section.item}', 'rows={section.rows}', 'rowKey={section.rowKey}');
      const { sort, search } = collectionOptions(section);
      if (sort && section.type === 'table') p.push('sort={section.sort}', 'onSortChange={section.setSort}');
      if (search) p.push('search={section.searchBox}');
      if (hasRowLink(ctx, section)) p.push(V.rowLink(view, section));
      if (section.empty) p.push('empty={section.empty}');
      if (paginated(section)) p.push('pagination={section.pagination}');
      if (infiniteOf(ctx.model, section)) p.push('more={section.more}');
      if (section.filters?.length) p.push(`filters={\n${V.filters(section, view, '        ')}\n      }`);
      const rowActions = actionsJsx(ctx, section, 'rowActions', { ...opts, list: 'rowActions', row: true }, '        ');
      if (rowActions) p.push(`rowActions={(row) => (\n${rowActions}\n      )}`);
      if (section.type === 'table' && section.columns.some((c) => c.toggleable)) p.push('columnToggle={section.columnToggle}');
      if (section.type === 'table' && section.selection && section.selection !== 'none') {
        p.push('selection={section.selection}');
        const bulk = actionsJsx(ctx, section, 'bulkActions', { ...opts, list: 'bulkActions' }, '        ');
        if (bulk) p.push(`bulkActions={\n${bulk}\n      }`);
      }
      break;
    }
    case 'detail':
    case 'stats':
      p.push('fields={section.fields}', 'record={section.record}');
      break;
    case 'chart':
      p.push('label={section.text.label}', 'points={section.points}');
      if (section.fields?.[1]?.format) p.push('format={section.format}');
      break;
    case 'hero':
      if (t.content) p.push('content={section.text.content}');
      break;
    case 'content':
      if (t.content) p.push('content={section.text.content}');
      break;
    case 'form': {
      p.push('form={section.form}', 'fields={section.fields}', 'onSubmit={section.submit}');
      if (info.hasAlert) p.push('error={section.alert}');
      const wizard = Boolean(section.steps?.length);
      if (wizard) {
        view.imports.add('src/common/components/steps/steps.tsx', 'Steps');
        p.push('header={<Steps steps={section.wizard.steps} active={section.wizard.active} />}');
      }
      const buttons = actionsJsx(ctx, section, 'actions', { ...opts, list: 'actions', wizard }, '        ');
      if (buttons) p.push(V.formActions(buttons));
      break;
    }
    case 'tabs': {
      const tabs = section.tabs.map((tab) => {
        const children = pageSections({ spec: { sections: tab.sections } }).filter((e) => e.tab === null);
        const content = children.map((child) => indentBlock(view.usage(child.section), '                ')).join('\n');
        return `          {\n            id: ${str(tab.id)},\n            label: section.text.tabs${prop(tab.id)},\n${tab.detail ? `            detail: section.${tab.detail.operation ? 'details' : 'text.tabDetails'}${prop(tab.id)},\n` : ''}${keepsTab(tab) ? '            keep: true,\n' : ''}            content: (\n              <>\n${content}\n              </>\n            ),\n          },`;
      });
      const visibleTabs = section.tabs.some((tab) => conditional(tab.visible)) ? '.filter((tab) => section.visibleTabs.includes(tab.id))' : '';
      p.push('active={section.active}', 'onChange={section.setActive}', `tabs={[\n${tabs.join('\n').replace(/^ {2}/gm, '')}\n      ]${visibleTabs}}`);
      break;
    }
    default:
      break;
  }
  if (toolbar) p.push(`actions={\n${toolbar}\n      }`);
  const call = `${hookName(section)}(${info.close ? '{ close }' : ''})`;
  const attrs = p.map((x) => `      ${x}`).join('\n');
  return sectionComponent(ctx, section, info, view, {
    name: viewName(section),
    body: `  const section = ${call};
  return (
    <${renderer}
${attrs}
    />
  );`
  });
}

/**
 * El componente que pinta una sección: `body` llama a su hook y devuelve su JSX. Recibe `close` y `open` si los usa.
 * `exported`: vive en su propio archivo (custom).
 */
function sectionComponent(ctx, section, info, view, { name: component, body, exported = false }) {
  const modalType = exported ? view.modalType : 'ModalId';
  const args = [info.close ? 'close' : null, view.opensIn(section) ? 'open' : null].filter(Boolean);
  const propsType = [info.close ? 'close: () => void' : null, view.opensIn(section) ? `open: (modal: ${modalType}) => void` : null].filter(Boolean);
  const signature = args.length ? `{ ${args.join(', ')} }: { ${propsType.join('; ')} }` : '';
  // Con visible, un componente decide si se ve y otro carga y pinta: oculta, la sección no pide sus datos.
  const name = info.visibleHook ? `${component}Content` : component;
  const exports = exported ? 'export ' : '';
  const gate = info.visibleHook
    ? `${exports}function ${component}(${signature}) {
  const visible = ${info.visibleHook}();
  return visible ? <${name}${args.map((a) => ` ${a}={${a}}`).join('')} /> : null;
}

`
    : '';
  if (info.visibleHook) view.imports.add(pageHookFile(ctx.page), info.visibleHook);
  return `${exported ? '' : notesTodo(section)}${gate}${info.visibleHook ? '' : exports}function ${name}(${signature}) {
${body}
}
`;
}

/**
 * El componente sembrado de una sección custom. Con hook (`info`: lee una operación o declara acciones), ya lo usa y cumple lo que el
 * spec declara (título, acciones, estado vacío, visible): al agente solo le queda pintar los datos.
 */
function customStub(ctx, section, info) {
  const { page } = ctx;
  const file = customFile(page, section);
  const notes = [section.description, section.notes].filter(Boolean).map((t) => t.replace(/\*\//g, '* /'));
  let imports = '';
  let component = `export function ${pascalCase(section.id)}() {
  // TODO(feel): build it from common components and variants (src/common/components/catalog.json).
  return null;
}
`;
  if (info) {
    const view = { imports: new Imports(file), router: linkModule(ctx.platform), opensIn: opensModal(page), modalType: localModals(page).map((m) => str(m.id)).join(' | ') };
    view.imports.add(pageHookFile(page), hookName(section));
    view.imports.add('src/common/sections/section.tsx', 'Section');
    const attrs = [];
    if (section.title) attrs.push('      title={section.text.title}');
    const toolbar = actionsJsx(ctx, section, 'actions', { sectionVar: 'section', view, info, list: 'actions' }, '        ');
    if (toolbar) attrs.push(`      actions={\n${toolbar}\n      }`);
    const read = customReadOf(ctx.model.operations, section);
    const empty = section.empty && read?.rows;
    if (empty) view.imports.add('src/common/components/empty-state/empty-state.tsx', 'EmptyState');
    const call = `${hookName(section)}(${info.close ? '{ close }' : ''})`;
    // Sin título, acciones ni vacío, nada del hook se usa aún: una variable sin leer no pasaría el lint.
    const used = attrs.length > 0 || empty;
    component = sectionComponent(ctx, section, info, view, {
      name: pascalCase(section.id),
      exported: true,
      body: `  ${used ? 'const section = ' : ''}${call};
  return (
    <Section${attrs.length ? `\n${attrs.join('\n')}\n    ` : ''}>
      {/* TODO(feel): build it from common components and variants (src/common/components/catalog.json) with the ${read ? (read.rows ? 'rows (and data)' : 'data') : 'texts and actions'} of ${hookName(section)}. */}${empty ? '\n      {section.rows.length === 0 ? <EmptyState message={section.text.empty} /> : null}' : ''}
    </Section>
  );`
    });
    imports = `${view.imports.render()}\n\n`;
  }
  return seed(
    file,
    `${imports}/**
 * Section "${section.id}" of ${page.id} (custom): ${info ? `its look is yours; its ${section.operation ? 'data, ' : ''}texts and actions are generated in ${hookName(section)}` : 'the generator cannot derive it from the spec'}.${notes.length ? `\n *\n${notes.map((n) => n.split('\n').map((l) => ` * ${l}`).join('\n')).join('\n *\n')}` : ''}${section.operation ? `\n *\n * Data: ${section.operation} (src/api/${section.operation.split('.')[0]}).` : ''}${section.reference?.figma ? `\n * Design: ${section.reference.figma}` : ''}
 */
${component}`
  );
}

/**
 * Los componentes de las secciones custom de una página (del agente). `hooks`: los de `pageHook`. El archivo sale del
 * módulo y del id: dos páginas con el mismo id compartirían un componente que lee la ruta de una sola, así que se avisa.
 */
export function customSectionFiles(model, page, hooks, { platform = WEB } = {}) {
  const ctx = { model, page, platform, uses: {} };
  const infoOf = hooksInfo(hooks);
  return pageSections(page)
    .filter(({ section }) => section.type === 'custom')
    .map(({ section }) => {
      const info = infoOf.get(section);
      const twin = info && model.pages.find((p) => p !== page && p.module === page.module && pageSections(p).some((e) => e.section.type === 'custom' && e.section.id === section.id));
      if (twin) throw new Error(`${page.id} y ${twin.id} tienen una sección custom "${section.id}" y al menos una lee datos: las dos irían a ${customFile(page, section)}. Cambia el id de una.`);
      return customStub(ctx, section, info);
    });
}

/**
 * Las piezas de la vista de una página, para componerla: `components` (el código del componente de cada sección que no es
 * custom), `view.usage(section)` (el JSX que la pinta, con su ancla y su AsyncBoundary) y `overlay(modal)` (el JSX de un
 * modal con sus secciones). Ese JSX usa del componente que lo contiene `setModal` y `modal`, si la página tiene modales
 * locales, y la variable de cada modal con route (`routed`: id → nombre). `imports` se rellena al pedirlas.
 */
export function viewParts(model, page, hooks, { platform = WEB, file = pageFile(page) } = {}) {
  const imports = new Imports(file);
  const ctx = { model, page, platform, search: new Map(pageSearch(page)), uses: {} };
  const V = viewOf(ctx);
  const infoOf = hooksInfo(hooks);
  const opensIn = opensModal(page);
  // `router`: de dónde sale el Link de la vista; otra plataforma web da el suyo, con la misma API.
  const view = { imports, opensIn, router: linkModule(platform) };
  const sections = pageSections(page);
  const modals = page.spec.modals ?? [];
  const routed = new Map(childRoutes(page).filter((c) => c.kind === 'modal').map((c) => [c.id, `${camelCase(c.id)}Modal`]));
  const local = localModals(page);
  // En una pantalla aparte, el modal con route se cierra con \`close\` (lo da la pantalla); en la página, con su hook.
  const screenModals = V.routedModalsInPage ? [] : modals.filter((m) => routed.has(m.id));

  // Ancla de cada sección, en la página, en una pestaña o en un modal: con ella la puerta de estructura comprueba que
  // está en su sitio y la de fidelidad mide las que tienen nodo en Figma. `contents` no crea caja, así que no cambia
  // la maqueta. Solo en la web: las dos miran el DOM.
  const anchored = (section, jsx) =>
    platform.name === 'web'
      ? `<div className="contents" data-feel-section="${section.id}">\n${indentBlock(jsx, '  ')}\n</div>`
      : jsx;
  view.usage = (section) => anchored(section, usageOf(section));
  const usageOf = (section) => {
    const custom = section.type === 'custom';
    const info = infoOf.get(section);
    if (custom) imports.add(customFile(page, section), pascalCase(section.id));
    if (custom && !info) return `<${pascalCase(section.id)} />`;
    const entry = sections.find((e) => e.section === section);
    const inScreen = entry?.modal && screenModals.some((m) => m.id === entry.modal);
    const closer = inScreen ? 'close' : entry?.modal && routed.has(entry.modal) ? `${routed.get(entry.modal)}.close` : '() => setModal(null)';
    const props = [entry?.modal && info?.close ? `close={${closer}}` : null, opensIn(section) ? 'open={setModal}' : null].filter(Boolean);
    const element = `<${custom ? pascalCase(section.id) : viewName(section)}${props.length ? ` ${props.join(' ')}` : ''} />`;
    if (!info?.suspense) return element;
    imports.add('src/common/components/async-boundary/async-boundary.tsx', 'AsyncBoundary');
    return `<AsyncBoundary${section.loading ? ` loading="${section.loading}"` : ''}>\n  ${element}\n</AsyncBoundary>`;
  };

  const components = sections.filter(({ section }) => section.type !== 'custom').map((entry) => sectionView(ctx, entry, infoOf.get(entry.section), view));
  for (const { section } of sections) {
    if (section.type === 'custom') imports.add(customFile(page, section), pascalCase(section.id));
  }
  const pageTexts = `messages.pages${prop(camelCase(page.name))}`;
  const overlay = (m) => {
    const inner = sections.filter((e) => e.modal === m.id && e.tab === null).map((e) => indentBlock(view.usage(e.section), '          '));
    const { tag, extra, file: from } = V.overlay(m);
    imports.add(from, tag);
    imports.add(messagesFile(page.module), 'messages');
    const name = routed.get(m.id);
    const isOpen = name ? `${name}.open` : `modal === ${str(m.id)}`;
    return `      <${tag}${extra} open={${isOpen}} onClose={${name ? `${name}.close` : '() => setModal(null)'}} title={${pageTexts}.modals${prop(camelCase(m.id))}.title}>
        {${isOpen} ? (
          <>
${inner.join('\n')}
          </>
        ) : null}
      </${tag}>`;
  };
  const modalType = local.length ? `type ModalId = ${local.map((m) => str(m.id)).join(' | ')};\n\n` : '';
  return { imports, ctx, V, view, infoOf, sections, modals, routed, local, screenModals, components, overlay, modalType, pageTexts };
}

/**
 * La vista sembrada de una página (\`<página>-page.tsx\` en la web). Con \`platform\` (feel-react/shared), sus
 * piezas de plataforma (\`platform.view\`): \`file\` es el archivo de la vista y \`component\` su nombre. Si la
 * plataforma pinta los modales con route como pantallas aparte, devuelve también el JSX de cada uno en \`screens\`.
 */
export function pageView(model, page, hooks, { platform = WEB, file = pageFile(page), component = pageComponent(page) } = {}) {
  const { imports, ctx, V, view, sections, modals, routed, local, screenModals, components, overlay, modalType, pageTexts } = viewParts(model, page, hooks, { platform, file });
  imports.add(messagesFile(page.module), 'messages');

  const needsModalState = local.length > 0;
  if (needsModalState) imports.add('react', 'useState');
  const inPage = modals.filter((m) => !screenModals.includes(m));
  const top = sections.filter((e) => e.modal === null && e.tab === null).map((e) => indentBlock(view.usage(e.section), '      '));
  const modalBlocks = inPage.map(overlay);
  const screens = screenModals.map((m) => ({
    modal: m,
    title: `${pageTexts}.modals${prop(camelCase(m.id))}.title`,
    body: sections.filter((e) => e.modal === m.id && e.tab === null).map((e) => indentBlock(view.usage(e.section), '      '))
  }));
  const spec = page.spec;
  let headCall = '';
  if (needsHead(model, page)) {
    imports.add(pageHookFile(page), headHookName(page));
    headCall = `  ${headHookName(page)}();\n`;
  }
  for (const [id, name] of routed) {
    if (screenModals.some((m) => m.id === id)) continue;
    imports.add(pageHookFile(page), modalHookName(childOf(page, 'modal', id)));
    headCall += `  const ${name} = ${modalHookName(childOf(page, 'modal', id))}();\n`;
  }
  const body = `${top.join('\n')}\n${modalBlocks.join('\n')}${modalBlocks.length ? '\n' : ''}`;
  const screenCode = V.modalScreens ? V.modalScreens(view, screens, { page, ctx }) : '';
  // Antes de pintar los imports: el marco y las pantallas de los modales añaden los suyos.
  const pageJsx = V.page({ title: `${pageTexts}.title`, body, view });
  const content = `${imports.render()}

${modalType}/**
 * Page ${page.id} — ${page.path}${spec.reference?.figma ? `\n * Design: ${spec.reference.figma}` : ''}${spec.reference?.image ? `\n * Image: specs/${model.name}/modules/${page.module}/pages/${spec.reference.image.replace(/^\.\//, '')}` : ''}
 *
 * The view is yours: compose it to match the design. The logic lives in ./use-${page.name}.gen.ts
 * (regenerated by \`${V.generator} build --refresh\`); texts in ../../messages.gen.ts.
 */
export function ${component}() {
${headCall}${needsModalState ? '  const [modal, setModal] = useState<ModalId | null>(null);\n' : ''}  return (
${pageJsx}
  );
}
${screenCode}${components.length ? `\n${components.join('\n')}` : ''}`;
  return seed(file, content.replace(/\n{3,}/g, '\n\n'));
}

/** Loader de la ruta de una página: las mismas queryOptions que sus hooks (misma clave de caché). */
export function pageLoader(model, page, imports) {
  const ctx = { model, page, platform: WEB, search: new Map(pageSearch(page)), uses: { params: false, search: false } };
  const calls = pageReads(ctx).map(({ section, read }) => {
    ctx.uses = { params: false, search: false };
    const { call, todo, infinite } = readCall(ctx, section, read, imports);
    return { call, todo, infinite, params: ctx.uses.params, search: ctx.uses.search };
  });
  if (!calls.length || calls.some((c) => c.todo.length)) return null;
  const usesParams = calls.some((c) => c.params);
  const usesSearch = calls.some((c) => c.search);
  const args = ['context', usesParams ? 'params' : null, usesSearch ? 'deps: search' : null].filter(Boolean).join(', ');
  // prefetchQuery, no ensureQueryData: una lectura que falla no tumba la ruta; su sección la lee con
  // useSuspenseQuery y muestra el error en su AsyncBoundary, sin bloquear el resto de la página.
  return {
    deps: usesSearch ? 'loaderDeps: ({ search }) => search,' : null,
    loader: `loader: async ({ ${args} }) => {\n    await Promise.all([\n${calls.map((c) => `      context.queryClient.${c.infinite ? 'prefetchInfiniteQuery' : 'prefetchQuery'}(${c.call}),`).join('\n')}\n    ]);\n  },`
  };
}

/** Test de humo de las páginas públicas sin parámetros: se pintan contra los mocks. */
function pagesTest(model) {
  const pages = model.pages.filter((p) => p.access === 'public' && p.routeParams.length === 0 && p.path !== '/');
  const cases = pages.map((page) => {
    const title = page.title ?? humanize(page.name);
    const ctx = { model, page, platform: WEB, search: new Map(pageSearch(page)), uses: {} };
    const read = pageReads(ctx).find(({ section }) => section.type === 'table');
    let rowCheck = '';
    if (read && read.read.collection.row) {
      const column = read.section.columns.find((c) => (!c.format || c.format === 'text') && typeof read.read.collection.row[c.field] === 'string');
      if (column) rowCheck = `\n    expect(await screen.findAllByText(${str(read.read.collection.row[column.field])})).not.toHaveLength(0);`;
    }
    return `  it('renders ${page.id} at ${page.path}', async () => {
    renderAt(${str(page.path)});
    expect(await screen.findByRole('heading', { level: 1, name: ${str(title)} })).toBeTruthy();${rowCheck}
  });`;
  });
  if (!cases.length) return null;
  return generated(
    'src/test/pages.test.tsx',
    `${HEADER(model.name)}import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt } from './render-route';

describe('pages', () => {
${cases.join('\n\n')}
});
`
  );
}

/** src/common/hooks/use-debounced-value.ts: lo que se escribe en una búsqueda llega a la API tras un respiro. */
function debounceFile(model) {
  return generated(
    DEBOUNCE_FILE,
    `${HEADER(model.name)}import { useEffect, useState } from 'react';

/** The value once it has not changed for "ms" (what is typed in a search, before it reaches the API). */
export function useDebouncedValue<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
`
  );
}

/** renderAt(): the real route tree at a path, against the MSW handlers. Shared by the generated and the agent's page tests. */
function renderRouteHelper(model) {
  return generated(
    'src/test/render-route.tsx',
    `${HEADER(model.name)}import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { routeTree } from '../app/router.gen';
import { type SessionUser, useSessionStore } from '../common/stores/session.store';

/**
 * Renders the real route tree at \`path\` with a fresh cache, against the mocked backend. Pass \`user\`
 * to enter authenticated pages (\`{ id: '1', name: 'Ada', roles: ['admin'], permissions: [] }\`).
 */
export function renderAt(path: string, { user = null }: { user?: SessionUser | null } = {}) {
  if (user) useSessionStore.getState().signIn(user, 'test-token');
  else useSessionStore.getState().signOut();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient, session: () => useSessionStore.getState() },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router, queryClient };
}
`
  );
}

/**
 * Lo que los hooks de página necesitan y no depende de la plataforma (feel-react/shared): el schema de los
 * formularios, los textos de cada módulo y las librerías de columnas, paginación infinita, optimistas, orden,
 * condiciones y respiro de búsqueda, cada una si alguna página la usa. Descargas, subidas, tiempo real, cabecera
 * y sesión los emite cada plataforma con la misma API (`pageNeeds` dice cuáles).
 */
export function pageSupportFiles(model) {
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  const fields = sections.flatMap((section) => allFields(section.fields));
  return [
    formSchemaFile(model),
    ...model.modules.map((m) => messagesFor(model, m)),
    usesConditions(model) ? conditionsFile(model) : null,
    sections.some((s) => s.type === 'table' && (s.columns ?? []).some((c) => c.toggleable)) ? columnsLibFile(model) : null,
    sections.some((s) => infiniteOf(model, s)) ? pagingLibFile(model) : null,
    usesOptimistic(model) ? optimisticLibFile(model) : null,
    sections.some((s) => collectionOptions(s).sort) ? sortLibFile(model) : null,
    fields.some((f) => f.options?.search) ? debounceFile(model) : null
  ].filter(Boolean);
}

export function pageFiles(model) {
  const files = [formSchemaFile(model), renderRouteHelper(model), ...model.modules.map((m) => messagesFor(model, m))];
  for (const page of model.pages) {
    const { file, hooks } = pageHook(model, page);
    files.push(file, pageView(model, page, hooks));
    files.push(...customSectionFiles(model, page, hooks));
  }
  if (usesConditions(model)) files.push(conditionsFile(model));
  files.push(...headFiles(model, pageRouteId));
  const sections = model.pages.flatMap((page) => pageSections(page).map(({ section }) => section));
  if (sections.some((section) => section.type === 'table' && (section.columns ?? []).some((c) => c.toggleable))) files.push(columnsLibFile(model));
  if (sections.some((section) => [...(section.actions ?? []), ...(section.rowActions ?? []), ...(section.bulkActions ?? [])].some((a) => a.kind === 'download' && a.operation))) {
    files.push(downloadLibFile(model));
  }
  if (model.pages.some((page) => pageSections(page).some(({ section }) => infiniteOf(model, section)))) files.push(pagingLibFile(model));
  if (usesRealtime(model)) files.push(realtimeLibFile(model));
  if (usesOptimistic(model)) files.push(optimisticLibFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => collectionOptions(section).sort))) files.push(sortLibFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.options?.search)))) files.push(debounceFile(model));
  if (model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.widget === 'file' && f.upload?.operation)))) files.push(uploadLibFile(model));
  const test = pagesTest(model);
  if (test) files.push(test);
  return files;
}
