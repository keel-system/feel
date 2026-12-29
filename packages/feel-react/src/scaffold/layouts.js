// Layouts: una vista por layout del diseño (sembrada: es del agente) y la navegación declarada por
// los módulos (generada). Los de la app viven en src/common/layouts (los usa más de un módulo); los
// de un módulo, en src/modules/<módulo>/layouts.

import { coversNavigation, hasSession, navAttrs, panelClasses, panelId, panelOf } from '@feel-system/feel-core/gen/code';
import { SIGN_OUT_FILE } from './auth.js';
import { BREADCRUMBS_FILE } from './head.js';
import { OFFLINE_BANNER_FILE, offlineBanner } from './errors.js';
import { FEATURES_FILE, featureCode } from './features.js';
import { I18N_FILE, LOCALE_SELECT_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { layoutActionFiles, regionActions } from './layout-actions.js';
import { HEADER, generated, layoutComponent, layoutFile, relativeImport, seed, str } from './render.js';

const NAV_FILE = 'src/common/navigation.gen.ts';

/** El texto de una entrada de la navegación en un idioma: su navigation.label, si no el título del módulo, si no su nombre. */
function navigationLabel(model, item, texts) {
  const module = model.modules.find((m) => m.name === item.module);
  const own = texts.modules[item.module];
  if (module?.navigation?.label) return own.navigation;
  return module?.title ? own.title : item.label;
}

function navigationFile(model) {
  const visible = model.navigation.filter((n) => n.path && !n.path.includes(':'));
  // D10: la entrada de una página con flag solo sale con ella como pide la página.
  const flagOf = (n) => (n.page ? featureCode(model.page(n.page)?.spec) : null);
  const gated = visible.some(flagOf);
  const items = (texts, pad) =>
    visible.map((n) => {
      const item = `{ module: ${str(n.module)}, label: ${str(navigationLabel(model, n, texts))}, to: ${str(n.path)}, icon: ${n.icon ? str(n.icon) : 'null'}, authenticated: ${n.access === 'authenticated'}, roles: [${n.roles.map(str).join(', ')}], permissions: [${n.permissions.map(str).join(', ')}] }`;
      const flag = flagOf(n);
      return flag ? `${pad}...(${flag} ? [${item} satisfies NavigationItem] : []),` : `${pad}${item},`;
    });
  const multi = multiLocale(model);
  const navigation = multi
    ? `localized({\n${model.i18n.locales.map((l) => `  ${/^[a-z]+$/.test(l) ? l : str(l)}: [\n${items(model.textsIn(l), '    ').join('\n')}\n  ],`).join('\n')}\n})`
    : `[\n${items(model.texts, '  ').join('\n')}\n]`;
  return generated(
    NAV_FILE,
    `${HEADER(model.name)}import type { LinkProps } from '@tanstack/react-router';${gated ? `\nimport { isOn } from ${str(relativeImport(NAV_FILE, FEATURES_FILE))};` : ''}${multi ? `\nimport { localized } from ${str(relativeImport(NAV_FILE, I18N_FILE))};` : ''}

export const APP_TITLE = ${localizedLiteral(model, (texts) => texts.app.title)};

export interface NavigationItem {
  module: string;
  label: string;
  to: NonNullable<LinkProps['to']>;
  icon: string | null;
  authenticated: boolean;
  roles: readonly string[];
  permissions: readonly string[];
}

/** Main navigation, in the order declared by the modules (navigation.order). */
export const NAVIGATION: readonly NavigationItem[] = ${navigation};
`
  );
}

/** Añade a una región lo que pinta sus acciones (`use`, una línea): dentro de su elemento, al final; sin uno propio, detrás. */
function withActions(markup, use) {
  if (!use) return markup;
  const close = /\n( *)<\/(?:header|aside|footer|nav|main)>$/;
  return close.test(markup) ? markup.replace(close, (end, pad) => `\n${pad}  ${use}${end}`) : `${markup}\n${/^ */.exec(markup)[0]}  ${use}`;
}

/**
 * El marcado de una región con su ancla (`data-feel-region`, para las puertas de estructura y de fidelidad) en el
 * elemento que la contiene. Lo que no tiene uno propio (el aviso sin conexión, una región por componer) la lleva en un
 * envoltorio `contents`, que no crea caja.
 */
const OWN = /^\s*<(header|aside|footer|nav|main)\b/;

function regionMarkup(region, nav) {
  const actions = regionActions(nav.layout, region);
  const markup = withActions(regionElement(region, nav), actions && `<${actions.name} />`);
  const anchor = `data-feel-region="${region.id}"`;
  const panel = panelOf(nav.model, nav.layout, region);
  if (panel?.kind === 'region') {
    // La región entera es un panel: la abre el navegador desde el botón de otra región.
    const attrs = `${anchor} id="${panelId(region)}" popover="auto"`;
    const classes = panelClasses(panel.below, region.type === 'sidebar' ? 'aside' : 'row');
    if (OWN.test(markup)) return markup.replace(/<(\w+)( className="[^"]*")?/, (_, tag) => `<${tag} ${attrs} className="${classes}"`);
    return `      <div ${attrs} className="${classes}">\n  ${markup}\n      </div>`;
  }
  if (OWN.test(markup)) return markup.replace(/<\w+/, (tag) => `${tag} ${anchor}`);
  return `      <div className="contents" ${anchor}>\n  ${markup}\n      </div>`;
}

function regionElement(region, nav) {
  const navList = (className, pad) =>
    [
      `<ul className="${className}">`,
      `  {items.map((item) => (`,
      `    <li key={item.module}>`,
      `      <Link to={item.to} activeProps={{ className: 'menu-active' }}>`,
      `        {item.label}`,
      `      </Link>`,
      `    </li>`,
      `  ))}`,
      `</ul>`
    ].join(`
${pad}`);
  // notifications (D9): el aviso sin conexión (errors.offline: banner), sea cual sea el tipo de la región.
  if (region.source === 'notifications') {
    return nav.banner ? '      <OfflineBanner />' : `      {/* TODO(feel): region "${region.id}" — notifications, with nothing to show (errors.offline is not banner) */}`;
  }
  switch (region.type) {
    case 'header':
      return `      <header className="navbar bg-base-100 shadow-sm">
        <div className="flex-1">
          <Link to="/" className="btn btn-ghost text-xl">
            {APP_TITLE}
          </Link>
        </div>${
          region.source === 'navigation' || !(nav.sidebar || nav.covered)
            ? `
        <nav ${navAttrs(nav, region, 'className')} aria-label="Main">
          ${navList('menu menu-horizontal px-1', '          ')}
        </nav>`
            : ''
        }${nav.locales ? `
        <LocaleSelect />` : ''}${nav.session ? `
        {user ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
            {messages.signOut}
          </button>
        ) : null}` : ''}
      </header>`;
    case 'sidebar':
      return `        <aside className="w-64 shrink-0 bg-base-200">${
        region.source === 'navigation'
          ? `
          <nav aria-label="Sections">
            ${navList('menu w-full', '            ')}
          </nav>`
          : `
          {/* TODO(feel): region "${region.id}"${region.description ? ` — ${region.description}` : ''} */}`
      }
        </aside>`;
    case 'footer':
      return `      <footer className="footer footer-center bg-base-200 p-4 text-base-content">
        <p>{APP_TITLE}</p>
      </footer>`;
    case 'breadcrumbs':
      return `      <nav aria-label={messages.breadcrumbs} className="breadcrumbs px-4 text-sm">
        <ul>
          {crumbs.map((crumb) => (
            <li key={crumb.to}>
              {crumb.current ? (
                <span aria-current="page">{crumb.label}</span>
              ) : (
                <Link to={crumb.to} params={crumb.params as never}>
                  {crumb.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>`;
    case 'outlet':
      return `        <main className="min-w-0 flex-1 p-4">
          <Outlet />
        </main>`;
    default:
      return `      {/* TODO(feel): region "${region.id}"${region.description ? ` — ${region.description}` : ''} */}`;
  }
}

function layoutView(model, layout) {
  const file = layoutFile(layout);
  const regions = layout.regions;
  const banner = offlineBanner(model) && regions.some((r) => r.source === 'notifications');
  const nav = { sidebar: regions.some((r) => r.type === 'sidebar' && r.source === 'navigation'), covered: regions.some((r) => r.type === 'header' && coversNavigation(model, r)), locales: multiLocale(model), banner, layout, model, session: hasSession(model) };
  const lists = regions.some((r) => r.source === 'navigation' || (r.type === 'header' && !nav.sidebar && !nav.covered));
  const hasNav = lists || regions.some((r) => r.type === 'header');
  const outletIndex = regions.findIndex((r) => r.type === 'outlet');
  const before = regions.slice(0, outletIndex).filter((r) => r.type !== 'sidebar');
  const after = regions.slice(outletIndex + 1).filter((r) => r.type !== 'sidebar');
  const leftSidebars = regions.slice(0, outletIndex).filter((r) => r.type === 'sidebar');
  const rightSidebars = regions.slice(outletIndex + 1).filter((r) => r.type === 'sidebar');
  const outlet = regions[outletIndex] ?? { id: 'content', type: 'outlet' };

  const usesHeader = regions.some((r) => r.type === 'header');
  const usesFooter = regions.some((r) => r.type === 'footer');
  const crumbs = regions.some((r) => r.type === 'breadcrumbs');
  const actions = regions.map((r) => regionActions(layout, r)).filter(Boolean);
  const imports = [
    `import { ${hasNav || crumbs ? 'Link, ' : ''}Outlet } from '@tanstack/react-router';`,
    crumbs ? `import { useBreadcrumbs } from ${str(relativeImport(file, BREADCRUMBS_FILE))};` : null,
    (usesHeader && nav.session) || crumbs ? `import { messages } from ${str(relativeImport(file, 'src/common/messages.ts'))};` : null,
    hasNav || usesFooter
      ? `import { ${[usesHeader || usesFooter ? 'APP_TITLE' : null, lists ? 'NAVIGATION' : null].filter(Boolean).join(', ')} } from ${str(relativeImport(file, NAV_FILE))};`
      : null,
    banner ? `import { OfflineBanner } from ${str(relativeImport(file, OFFLINE_BANNER_FILE))};` : null,
    actions.length ? `import { ${actions.map((a) => a.name).sort().join(', ')} } from ${str(relativeImport(file, actions[0].file))};` : null,
    usesHeader && nav.locales ? `import { LocaleSelect } from ${str(relativeImport(file, LOCALE_SELECT_FILE))};` : null,
    usesHeader && nav.session ? `import { useSignOut } from ${str(relativeImport(file, SIGN_OUT_FILE))};` : null,
    (usesHeader && nav.session) || lists
      ? `import { ${lists ? 'canAccess, ' : ''}useSessionStore } from ${str(relativeImport(file, 'src/common/stores/session.store.ts'))};`
      : null
  ].filter(Boolean);

  const hooks = [];
  if ((usesHeader && nav.session) || lists) hooks.push('  const user = useSessionStore((state) => state.user);');
  if (usesHeader && nav.session) hooks.push('  const signOut = useSignOut();');
  if (crumbs) hooks.push('  const crumbs = useBreadcrumbs();');
  if (lists) {
    hooks.push('  const items = NAVIGATION.filter((item) => !item.authenticated || (user !== null && canAccess(user, item)));');
  }

  const body = `    <div className="flex min-h-screen flex-col" data-feel-layout="${layout.scope}/${layout.name}">
${before.map((r) => regionMarkup(r, nav)).join('\n')}
      <div className="flex flex-1">
${[...leftSidebars.map((r) => regionMarkup(r, nav)), regionMarkup(outlet, nav), ...rightSidebars.map((r) => regionMarkup(r, nav))].join('\n')}
      </div>
${after.map((r) => regionMarkup(r, nav)).join('\n')}
    </div>`;

  const content = `${imports.join('\n')}

/**
 * Layout "${layout.name}"${layout.title ? ` — ${layout.title}` : ''}.${layout.reference?.figma ? `\n * Design: ${layout.reference.figma}` : ''}
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
export function ${layoutComponent(layout)}() {
${hooks.join('\n')}${hooks.length ? '\n' : ''}  return (
${body}
  );
}
`;
  return seed(file, content.replace(/\n{3,}/g, '\n\n'));
}

export function layoutFiles(model) {
  const used = new Set(model.pages.filter((p) => p.layout).map((p) => `${p.layout.scope}/${p.layout.name}`));
  return [navigationFile(model), ...model.layouts.filter((l) => used.has(`${l.scope}/${l.name}`)).map((l) => layoutView(model, l)), ...layoutActionFiles(model)];
}
