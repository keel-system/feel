// Layouts: una vista `.astro` por layout del diseño (sembrada: es del agente), HTML sin JavaScript salvo sus islas (idioma,
// salir, avisos). Y lo que leen: la navegación declarada por los módulos, las migas y el documento que envuelve a todas las
// páginas (generados).

import { breadcrumbTrail, motionOf } from '@feel-system/feel-core/gen';
import { MOTION_CSS, MOTION_LIB, coversNavigation, hasSession, navAttrs, panelClasses, panelId, panelOf, crumbLabel, featureCode, localizedLiteral, motionFiles, multiLocale, onlyLinks, offlineBanner, notificationsRegion, usesBreadcrumbs, usesFeatures } from '@feel-system/feel-core/gen/code';
import { LOCALE_SELECT_FILE, OFFLINE_BANNER_FILE, layoutActionFiles, regionActions } from '@feel-system/feel-react/web';
import { ASTRO_PLATFORM } from './router.js';
import { CONTEXT_FILE, PAGE_DATA_FILE, CRUMBS_FILE, DOCUMENT_ASTRO, HEADER, ISLAND_FILE, NAV_FILE, PAGES_FILE, SHELL_ISLANDS_FILE, generated, layoutFile, relativeImport, routePattern, seed, str } from './render.js';

const THEMES_FILE = 'src/common/lib/themes.gen.ts';
const MOTION_SCRIPT = 'src/common/navigation/motion-script.gen.ts';

/** El texto de una entrada de la navegación en un idioma: su navigation.label, si no el título del módulo, si no su nombre. */
function navigationLabel(model, item, texts) {
  const module = model.modules.find((m) => m.name === item.module);
  const own = texts.modules[item.module];
  if (module?.navigation?.label) return own.navigation;
  return module?.title ? own.title : item.label;
}

function navigationFile(model) {
  const visible = model.navigation.filter((n) => n.path && !n.path.includes(':'));
  const flagOf = (n) => (n.page ? featureCode(model.page(n.page)?.spec) : null);
  const items = visible.map((n) => {
    const flag = flagOf(n);
    const label = localizedLiteral(model, (texts) => navigationLabel(model, n, texts), '    ');
    return `  { module: ${str(n.module)}, label: () => ${label}, to: ${str(n.path)}, icon: ${n.icon ? str(n.icon) : 'null'}, exists: () => ${flag ?? 'true'}, authenticated: ${n.access === 'authenticated'}, roles: [${n.roles.map(str).join(', ')}], permissions: [${n.permissions.map(str).join(', ')}] },`;
  });
  const multi = multiLocale(model);
  return generated(
    NAV_FILE,
    `${HEADER(model.name)}${visible.some(flagOf) ? "import { isOn } from './lib/features.gen';\n" : ''}${multi ? "import { localized } from './lib/i18n';\n" : ''}import { type SessionUser, canAccess } from './stores/session.store';

/** The name of the app, in the language of the request. */
export const appTitle = (): string => ${localizedLiteral(model, (texts) => texts.app.title)};

interface NavigationItem {
  module: string;
  label: () => string;
  to: string;
  icon: string | null;
  /** Whether its page exists: its feature flag. */
  exists: () => boolean;
  authenticated: boolean;
  roles: readonly string[];
  permissions: readonly string[];
}

/** Main navigation, in the order declared by the modules (navigation.order). */
const NAVIGATION: readonly NavigationItem[] = [
${items.join('\n')}
];

export interface NavigationLink {
  module: string;
  label: string;
  to: string;
  icon: string | null;
  /** The page shown is this one or one below it. */
  current: boolean;
}

/** What this visitor sees in the menu of the page at \`pathname\`. */
export const navigationFor = (user: SessionUser | null, pathname: string): NavigationLink[] =>
  NAVIGATION.filter((item) => item.exists() && (!item.authenticated || (user !== null && canAccess(user, item)))).map(({ module, label, to, icon }) => ({
    module,
    label: label(),
    to,
    icon,
    current: pathname === to || (to !== '/' && pathname.startsWith(\`\${to}/\`)),
  }));
`
  );
}

function breadcrumbsFile(model) {
  const trails = (texts) => {
    const out = {};
    for (const page of model.pages) {
      const trail = breadcrumbTrail(model, page);
      if (trail.length) out[page.id] = trail.map((crumb) => ({ label: crumbLabel(crumb.page, texts), to: routePattern(crumb.page.path) }));
    }
    return out;
  };
  return generated(
    CRUMBS_FILE,
    `${HEADER(model.name)}${multiLocale(model) ? "import { localized } from './lib/i18n';\n" : ''}import { pageAt } from './pages.gen';

export interface BreadcrumbItem {
  label: string;
  href: string;
  /** The page shown: a text, not a link. */
  current: boolean;
}

/** The pages above each page (the ones whose route is a prefix of its own). */
const TRAILS: Record<string, readonly { label: string; to: string }[]> = ${localizedLiteral(model, trails)};

/** The breadcrumbs of a route; \`crumb\`: the text the page gives to the last one (breadcrumb.from). */
export function breadcrumbsOf(routePattern: string, params: Record<string, string | undefined>, crumb?: string | null): BreadcrumbItem[] {
  const trail = TRAILS[pageAt(routePattern)?.id ?? ''] ?? [];
  return trail.map(({ label, to }, index) => {
    const current = index === trail.length - 1;
    return { label: current && crumb ? crumb : label, href: to.replace(/\\[([^\\]]+)\\]/g, (_, name: string) => encodeURIComponent(params[name] ?? '')), current };
  });
}
`
  );
}

/**
 * Cómo entra la página que llega (motion): un script que corre antes de pintar, en el propio HTML (`pagereveal` no espera a
 * un módulo). La tabla de páginas es la de motion.gen.ts, que no se puede importar desde ahí.
 */
function motionScript(model) {
  const lib = motionFiles(model, { header: '' }).find((f) => f.path === MOTION_LIB);
  const table = /const PAGES[^=]*= (\[\n[\s\S]*?\n\]);/.exec(lib.content)?.[1];
  if (!table) throw new Error('feel-astro: motion.gen.ts ya no tiene su tabla de páginas');
  return generated(
    MOTION_SCRIPT,
    `${HEADER(model.name)}/** Runs in the <head>, before the first paint: pagereveal does not wait for a module. How each page comes in is motion in the design. */
export const MOTION_SCRIPT = String.raw\`
addEventListener('pagereveal', (event) => {
  const transition = event.viewTransition;
  if (!transition) return;
  const pages = ${table.replace(/\n/g, '\n  ')};
  const pageAt = (path) => {
    for (const [pattern, enter] of pages) {
      const match = pattern.exec(path);
      if (match) return { address: match[1], enter };
    }
    return null;
  };
  const from = window.navigation?.activation?.from?.url;
  const before = from ? pageAt(new URL(from).pathname) : null;
  const after = pageAt(location.pathname);
  if (!from || !after?.enter || before?.address === after.address) transition.skipTransition();
  else transition.types.add('feel-' + after.enter);
});
\`;

/** Without this rule a browser changes documents without a transition; nor does it for who asked for less motion. */
export const MOTION_RULE = '@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }';
`
  );
}

function documentFile(model) {
  const motion = Boolean(motionOf(model));
  const flags = usesFeatures(model);
  // errors.offline: banner sin región notifications en ningún layout: el aviso va encima de todo.
  const banner = offlineBanner(model) && !notificationsRegion(model);
  const from = (file) => str(relativeImport(DOCUMENT_ASTRO, file));
  return generated(
    DOCUMENT_ASTRO,
    `---
${HEADER(model.name)}// The document around every page: its title, what the browser needs to paint the same as the server, and the notices.
import '../../app/theme/theme.css';
${motion ? `import '${relativeImport(DOCUMENT_ASTRO, MOTION_CSS)}';\n` : ''}import { NoticesIsland${banner ? ', OfflineIsland' : ''} } from ${from(SHELL_ISLANDS_FILE)};
${flags ? "import { enabledFeatures } from '../lib/features.gen';\n" : ''}${model.i18n ? "import { currentLocale } from '../lib/i18n';\n" : ''}import { PAGE_START, openPage, pageStart } from ${from(PAGE_DATA_FILE)};
import { requestContext } from ${from(CONTEXT_FILE)};
import { THEMES } from ${from(THEMES_FILE)};
${motion ? `import { MOTION_RULE, MOTION_SCRIPT } from ${from(MOTION_SCRIPT)};\n` : ''}import { appTitle } from ${from(NAV_FILE)};
import { pageAt } from ${from(PAGES_FILE)};

interface Props {
  /** The title of the tab, when the page names it after its record (document.title). */
  title?: string;
}

const title = Astro.props.title ?? pageAt(Astro.routePattern)?.title() ?? appTitle();
// Its islands need the page also when it reads nothing.
if (!requestContext()?.page) await openPage(Astro.url);
// The theme the user chose, before the first paint; without one, the system decides.
const themeScript = \`try{const t=\${JSON.stringify(THEMES)}[JSON.parse(localStorage.getItem('${model.name}.ui')).state.theme];if(t)document.documentElement.dataset.theme=t}catch{}\`;
---

<!doctype html>
<html lang=${model.i18n ? '{currentLocale()}' : '"en"'} data-user={JSON.stringify(requestContext()?.user ?? null)}${flags ? " data-features={enabledFeatures().join(' ')}" : ''}>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <script is:inline type="application/json" id={PAGE_START} set:html={pageStart()} />
    <script is:inline set:html={themeScript} />${motion ? `
    <style is:inline set:html={MOTION_RULE} />
    <script is:inline set:html={MOTION_SCRIPT} />` : ''}
  </head>
  <body class="bg-base-100 text-base-content">${banner ? '\n    <OfflineIsland client:idle />' : ''}
    <slot />
    <NoticesIsland client:load />
  </body>
</html>
`
  );
}

function shellIslands(model) {
  const from = (file) => str(relativeImport(SHELL_ISLANDS_FILE, file));
  const locales = multiLocale(model);
  const banner = offlineBanner(model);
  return generated(
    SHELL_ISLANDS_FILE,
    `${HEADER(model.name)}import { ConfirmDialog } from '../components/confirm-dialog/confirm-dialog';
${locales ? `import { LocaleSelect } from ${from(LOCALE_SELECT_FILE)};\n` : ''}${banner ? `import { OfflineBanner } from ${from(OFFLINE_BANNER_FILE)};\n` : ''}import { Toaster } from '../components/toaster/toaster';
import { useSignOut } from '../hooks/use-sign-out';
import { messages } from '../messages';
import { island } from '../navigation/island';

function SignOutButton({ className = 'btn btn-ghost btn-sm' }: { className?: string }) {
  const signOut = useSignOut();
  return (
    <button type="button" className={className} onClick={() => void signOut()}>
      {messages.signOut}
    </button>
  );
}

function Notices() {
  return (
    <>
      <Toaster />
      <ConfirmDialog />
    </>
  );
}

/** Closes the session. The layout shows it to who has one. */
export const SignOutIsland = island(SignOutButton);

/** The toasts and the confirmation dialog, once per page (document.astro). */
export const NoticesIsland = island(Notices);
${locales ? '\n/** Chooses the language (i18n.locales). */\nexport const LocaleSelectIsland = island(LocaleSelect);\n' : ''}${banner ? '\n/** The notice without a connection (errors.offline: banner). */\nexport const OfflineIsland = island(OfflineBanner);\n' : ''}`
  );
}

/** Añade a una región lo que pinta sus acciones (`use`, una línea): dentro de su elemento, al final; sin uno propio, detrás. */
function withActions(markup, use) {
  if (!use) return markup;
  const close = /\n( *)<\/(?:header|aside|footer|nav|main)>$/;
  return close.test(markup) ? markup.replace(close, (end, pad) => `\n${pad}  ${use}${end}`) : `${markup}\n${/^ */.exec(markup)[0]}  ${use}`;
}

/** El marcado de una región con su ancla (`data-feel-region`) en el elemento que la contiene; si no tiene uno propio, en un envoltorio `contents`. */
const OWN = /^\s*<(header|aside|footer|nav|main)\b/;

function regionMarkup(region, nav) {
  const actions = regionActions(nav.layout, region);
  // Una región de solo enlaces es HTML; si algo de ella responde en el navegador, su componente es una isla.
  const markup = withActions(regionElement(region, nav), actions && `<${actions.name}${onlyLinks(region) ? '' : ' client:load'} />`);
  const anchor = `data-feel-region="${region.id}"`;
  const panel = panelOf(nav.model, nav.layout, region);
  if (panel?.kind === 'region') {
    // La región entera es un panel: la abre el navegador desde el botón de otra región.
    const attrs = `${anchor} id="${panelId(region)}" popover="auto"`;
    const classes = panelClasses(panel.below, region.type === 'sidebar' ? 'aside' : 'row');
    if (OWN.test(markup)) return markup.replace(/<(\w+)( class="[^"]*")?/, (_, tag) => `<${tag} ${attrs} class="${classes}"`);
    return `    <div ${attrs} class="${classes}">\n  ${markup}\n    </div>`;
  }
  if (OWN.test(markup)) return markup.replace(/<\w+/, (tag) => `${tag} ${anchor}`);
  return `    <div class="contents" ${anchor}>\n  ${markup}\n    </div>`;
}

function regionElement(region, nav) {
  const navList = (className, pad) =>
    [
      `<ul class="${className}">`,
      '  {items.map((item) => (',
      '    <li>',
      "      <a href={item.to} class:list={{ 'menu-active': item.current }} aria-current={item.current ? 'page' : undefined}>",
      '        {item.label}',
      '      </a>',
      '    </li>',
      '  ))}',
      '</ul>'
    ].join(`\n${pad}`);
  const todo = (text) => `    {/* TODO(feel): ${text} */}`;
  const described = `region "${region.id}"${region.description ? ` — ${region.description}` : ''}`;
  if (region.source === 'notifications') {
    return nav.banner ? '    <OfflineIsland client:idle />' : todo(`region "${region.id}" — notifications, with nothing to show (errors.offline is not banner)`);
  }
  switch (region.type) {
    case 'header':
      return `    <header class="navbar bg-base-100 shadow-sm">
      <div class="flex-1">
        <a href="/" class="btn btn-ghost text-xl">{appTitle()}</a>
      </div>${
        region.source === 'navigation' || !(nav.sidebar || nav.covered)
          ? `
      <nav ${navAttrs(nav, region, 'class')} aria-label="Main">
        ${navList('menu menu-horizontal px-1', '        ')}
      </nav>`
          : ''
      }${nav.locales ? '\n      <LocaleSelectIsland client:idle />' : ''}${nav.session ? '\n      {user && <SignOutIsland client:idle />}' : ''}
    </header>`;
    case 'sidebar':
      return `      <aside class="w-64 shrink-0 bg-base-200">${
        region.source === 'navigation'
          ? `
        <nav aria-label="Sections">
          ${navList('menu w-full', '          ')}
        </nav>`
          : `\n    ${todo(described)}`
      }
      </aside>`;
    case 'footer':
      return `    <footer class="footer footer-center bg-base-200 p-4 text-base-content">
      <p>{appTitle()}</p>
    </footer>`;
    case 'breadcrumbs':
      return `    <nav aria-label={messages.breadcrumbs} class="breadcrumbs px-4 text-sm">
      <ul>
        {crumbs.map((item) => (
          <li>{item.current ? <span aria-current="page">{item.label}</span> : <a href={item.href}>{item.label}</a>}</li>
        ))}
      </ul>
    </nav>`;
    case 'outlet':
      return `      <main class="min-w-0 flex-1 p-4">
        <slot />
      </main>`;
    default:
      return todo(described);
  }
}

function layoutView(model, layout) {
  const file = layoutFile(layout);
  const regions = layout.regions;
  const has = (type) => regions.some((r) => r.type === type);
  const navigates = regions.some((r) => r.source === 'navigation') || has('header');
  const banner = offlineBanner(model) && regions.some((r) => r.source === 'notifications');
  const nav = { sidebar: regions.some((r) => r.type === 'sidebar' && r.source === 'navigation'), covered: regions.some((r) => r.type === 'header' && coversNavigation(model, r)), locales: multiLocale(model), banner, layout, model, session: hasSession(model) };
  const outletIndex = regions.findIndex((r) => r.type === 'outlet');
  const outlet = regions[outletIndex] ?? { id: 'content', type: 'outlet' };
  const [before, after] = [regions.slice(0, Math.max(outletIndex, 0)), regions.slice(outletIndex + 1)];
  const beside = (list) => list.filter((r) => r.type === 'sidebar').map((r) => regionMarkup(r, nav));
  const stacked = (list) => list.filter((r) => r.type !== 'sidebar').map((r) => regionMarkup(r, nav));
  const body = [
    `  <div class="flex min-h-screen flex-col" data-feel-layout="${layout.scope}/${layout.name}">`,
    ...stacked(before),
    '    <div class="flex flex-1">',
    ...beside(before),
    regionMarkup(outlet, nav),
    ...beside(after),
    '    </div>',
    ...stacked(after),
    '  </div>'
  ].join('\n').replace(/^ {2}/gm, '');

  const uses = (text) => body.includes(text);
  const islands = ['LocaleSelectIsland', 'OfflineIsland', 'SignOutIsland'].filter((name) => uses(`<${name}`));
  // La lista del menú se compara con la región que la pinta: un header junto a un menú lateral no la lleva.
  const items = navigates && uses('items.map');
  const from = (target) => str(relativeImport(file, target));
  const names = [uses('appTitle()') ? 'appTitle' : null, items ? 'navigationFor' : null].filter(Boolean);
  const actions = regions.map((r) => regionActions(layout, r)).filter(Boolean);
  const imports = [
    actions.length ? `import { ${actions.map((a) => a.name).sort().join(', ')} } from ${from(actions[0].file.replace(/\.tsx$/, ''))};` : null,
    islands.length ? `import { ${islands.join(', ')} } from ${from(SHELL_ISLANDS_FILE)};` : null,
    uses('crumbs.map') ? `import { breadcrumbsOf } from ${from(CRUMBS_FILE)};` : null,
    uses('{user &&') || items ? `import { requestContext } from ${from(CONTEXT_FILE)};` : null,
    uses('messages.') ? `import { messages } from ${from('src/common/messages.ts')};` : null,
    names.length ? `import { ${names.join(', ')} } from ${from(NAV_FILE)};` : null
  ].filter(Boolean);
  const lines = [
    uses('{user &&') || items ? 'const user = requestContext()?.user ?? null;' : null,
    items ? 'const items = navigationFor(user, Astro.url.pathname);' : null,
    uses('crumbs.map') ? 'const crumbs = breadcrumbsOf(Astro.routePattern, Astro.params, Astro.props.crumb);' : null
  ].filter(Boolean);
  return seed(
    file,
    `---
/**
 * Layout "${layout.name}"${layout.title ? ` — ${layout.title}` : ''}.${layout.reference?.figma ? `\n * Design: ${layout.reference.figma}` : ''}
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css. It is HTML: only its islands load JavaScript.
 */
${imports.join('\n')}${imports.length ? '\n' : ''}${uses('crumbs.map') ? `
interface Props {
  /** The text of the last breadcrumb, when the page names it after its record (breadcrumb.from). */
  crumb?: string | null;
}
` : ''}${lines.length ? `\n${lines.join('\n')}\n` : ''}---

${body}
`
  );
}

/** Las acciones de una región, como isla: el layout decide si se hidrata. */
const asIsland = (name, code, imports) => `export const ${name} = ${imports.add(ISLAND_FILE, 'island')}(function ${name}${code});`;

export function layoutFiles(model) {
  const used = new Set(model.pages.filter((p) => p.layout).map((p) => `${p.layout.scope}/${p.layout.name}`));
  return [
    navigationFile(model),
    ...(usesBreadcrumbs(model) ? [breadcrumbsFile(model)] : []),
    ...(motionOf(model) ? [motionScript(model)] : []),
    documentFile(model),
    shellIslands(model),
    ...model.layouts.filter((l) => used.has(`${l.scope}/${l.name}`)).map((l) => layoutView(model, l)),
    ...layoutActionFiles(model, { platform: ASTRO_PLATFORM, generator: 'feel-astro', wrap: asIsland })
  ];
}
