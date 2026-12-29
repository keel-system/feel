// Layouts: una vista por layout del diseño (sembrada: es del agente) y la navegación declarada por los módulos (generada).
// Los de la app viven en src/common/layouts (los usa más de un módulo); los de un módulo, en src/modules/<módulo>/layouts.

import { coversNavigation, hasSession, navAttrs, panelClasses, panelId, panelOf } from '@feel-system/feel-core/gen/code';
import { SIGN_OUT_FILE } from './auth.js';
import { BREADCRUMBS_FILE } from './head.js';
import { OFFLINE_BANNER_FILE, offlineBanner } from './errors.js';
import { FEATURES_FILE, featureCode } from './features.js';
import { I18N_FILE, LOCALE_SELECT_FILE, localizedLiteral, multiLocale } from './i18n.js';
import { layoutActionFiles, regionActions } from './layout-actions.js';
import { HEADER, SESSION_STORE_FILE, component, generated, layoutComponent, layoutFile, relativeImport, seed, str } from './render.js';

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
    `${HEADER(model.name)}import { type Signal, computed, inject } from '@angular/core';${visible.some(flagOf) ? `\nimport { isOn } from ${str(relativeImport(NAV_FILE, FEATURES_FILE))};` : ''}${multi ? `\nimport { localized } from ${str(relativeImport(NAV_FILE, I18N_FILE))};` : ''}
import type { AppPath } from './paths.gen';
import { SessionStore, canAccess } from './stores/session.store';

export const APP_TITLE = ${localizedLiteral(model, (texts) => texts.app.title)};

export interface NavigationItem {
  module: string;
  label: string;
  to: AppPath;
  icon: string | null;
  authenticated: boolean;
  roles: readonly string[];
  permissions: readonly string[];
}

/** Main navigation, in the order declared by the modules (navigation.order). */
export const NAVIGATION: readonly NavigationItem[] = ${navigation};

/** The entries the current user may enter. */
export function injectNavigation(): Signal<readonly NavigationItem[]> {
  const session = inject(SessionStore);
  return computed(() => {
    const user = session.user();
    return NAVIGATION.filter((item) => !item.authenticated || (user !== null && canAccess(user, item)));
  });
}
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
 * El marcado de una región con su ancla (`data-feel-region`) en el elemento que la contiene. Lo que no tiene uno propio (el
 * aviso sin conexión, una región por componer) la lleva en un envoltorio `contents`, que no crea caja.
 */
function regionMarkup(region, nav, pad) {
  const actions = regionActions(nav.layout, region);
  const markup = withActions(regionElement(region, nav), actions && `<${actions.selector} />`);
  const anchor = `data-feel-region="${region.id}"`;
  const panel = panelOf(nav.model, nav.layout, region);
  const attrs = `${anchor} id="${panelId(region)}" popover="auto"`;
  const classes = panel?.kind === 'region' ? panelClasses(panel.below, region.type === 'sidebar' ? 'aside' : 'row') : null;
  // La región entera es un panel: la abre el navegador desde el botón de otra región.
  const opened = classes && (/^<(header|aside|footer|nav|main)\b/.test(markup) ? markup.replace(/<(\w+)( class="[^"]*")?/, (_, tag) => `<${tag} ${attrs} class="${classes}"`) : `<div ${attrs} class="${classes}">\n  ${markup}\n</div>`);
  const own = opened || (/^<(header|aside|footer|nav|main)\b/.test(markup) ? markup.replace(/<\w+/, (tag) => `${tag} ${anchor}`) : `<div class="contents" ${anchor}>\n  ${markup}\n</div>`);
  return own.split('\n').map((line) => (line ? pad + line : line)).join('\n');
}

const navList = (className, pad) =>
  [
    `<ul class="${className}">`,
    '  @for (item of navigation(); track item.module) {',
    '    <li>',
    `      <a [routerLink]="item.to" routerLinkActive="menu-active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: item.to === '/' }">`,
    '        {{ item.label }}',
    '      </a>',
    '    </li>',
    '  }',
    '</ul>'
  ].join(`\n${pad}`);

function regionElement(region, nav) {
  const todo = (text) => `<!-- TODO(feel): region "${region.id}"${text} -->`;
  const description = region.description ? ` — ${region.description.replace(/--+/g, '—')}` : '';
  // notifications (D9): el aviso sin conexión (errors.offline: banner), sea cual sea el tipo de la región.
  if (region.source === 'notifications') return nav.banner ? '<app-offline-banner />' : todo(' — notifications, with nothing to show (errors.offline is not banner)');
  switch (region.type) {
    case 'header':
      return `<header class="navbar bg-base-100 shadow-sm">
  <div class="flex-1">
    <a routerLink="/" class="btn btn-ghost text-xl">{{ title }}</a>
  </div>${
    region.source === 'navigation' || !(nav.sidebar || nav.covered)
      ? `
  <nav ${navAttrs(nav, region, 'class')} aria-label="Main">
    ${navList('menu menu-horizontal px-1', '    ')}
  </nav>`
      : ''
  }${nav.locales ? '\n  <app-locale-select />' : ''}${nav.session ? `
  @if (session.user()) {
    <button type="button" class="btn btn-ghost btn-sm" (click)="signOut()">{{ messages.signOut }}</button>
  }` : ''}
</header>`;
    case 'sidebar':
      return `<aside class="w-64 shrink-0 bg-base-200">
  ${region.source === 'navigation' ? `<nav aria-label="Sections">\n    ${navList('menu w-full', '    ')}\n  </nav>` : todo(description)}
</aside>`;
    case 'footer':
      return `<footer class="footer footer-center bg-base-200 p-4 text-base-content">
  <p>{{ title }}</p>
</footer>`;
    case 'breadcrumbs':
      return `<nav [attr.aria-label]="messages.breadcrumbs" class="breadcrumbs px-4 text-sm">
  <ul>
    @for (crumb of crumbs(); track $index) {
      <li>
        @if (crumb.current) {
          <span aria-current="page">{{ crumb.label }}</span>
        } @else {
          <a [routerLink]="crumb.link">{{ crumb.label }}</a>
        }
      </li>
    }
  </ul>
</nav>`;
    case 'outlet':
      return `<main class="min-w-0 flex-1 p-4">
  <router-outlet class="hidden" />
</main>`;
    default:
      return todo(description);
  }
}

function layoutView(model, layout) {
  const file = layoutFile(layout);
  const regions = layout.regions;
  const has = (type) => regions.some((r) => r.type === type);
  const banner = offlineBanner(model) && regions.some((r) => r.source === 'notifications');
  const nav = { sidebar: regions.some((r) => r.type === 'sidebar' && r.source === 'navigation'), covered: regions.some((r) => r.type === 'header' && coversNavigation(model, r)), locales: multiLocale(model), banner, layout, model, session: hasSession(model) };
  const outletIndex = regions.findIndex((r) => r.type === 'outlet');
  const outlet = regions[outletIndex] ?? { id: 'content', type: 'outlet' };
  const before = regions.slice(0, outletIndex);
  const after = regions.slice(outletIndex + 1);
  const sidebar = (r) => r.type === 'sidebar';
  const rows = (list) => list.filter((r) => !sidebar(r)).map((r) => regionMarkup(r, nav, '      '));
  const template = [
    `    <div class="flex min-h-screen flex-col" data-feel-layout="${layout.scope}/${layout.name}">`,
    ...rows(before),
    '      <div class="flex flex-1">',
    ...[...before.filter(sidebar), outlet, ...after.filter(sidebar)].map((r) => regionMarkup(r, nav, '        ')),
    '      </div>',
    ...rows(after),
    '    </div>'
  ].join('\n');

  const listsNav = template.includes('navigation()');
  const links = template.includes('outerLink');
  const crumbs = has('breadcrumbs');
  const texts = template.includes('messages.');
  const title = template.includes('{{ title }}');
  const signOut = template.includes('signOut()');
  const from = (target) => str(relativeImport(file, target));
  const actions = regions.map((r) => regionActions(layout, r)).filter(Boolean);
  const imports = [
    `import { ChangeDetectionStrategy, Component${signOut ? ', inject' : ''} } from '@angular/core';`,
    `import { ${[links ? 'RouterLink' : null, listsNav ? 'RouterLinkActive' : null, 'RouterOutlet'].filter(Boolean).join(', ')} } from '@angular/router';`,
    actions.length ? `import { ${actions.map((a) => a.name).sort().join(', ')} } from ${from(actions[0].file)};` : null,
    crumbs ? `import { injectBreadcrumbs } from ${from(BREADCRUMBS_FILE)};` : null,
    has('header') && nav.locales ? `import { LocaleSelect } from ${from(LOCALE_SELECT_FILE)};` : null,
    banner ? `import { OfflineBanner } from ${from(OFFLINE_BANNER_FILE)};` : null,
    signOut ? `import { injectSignOut } from ${from(SIGN_OUT_FILE)};` : null,
    texts ? `import { messages } from ${from('src/common/messages.ts')};` : null,
    title || listsNav ? `import { ${[title ? 'APP_TITLE' : null, listsNav ? 'injectNavigation' : null].filter(Boolean).join(', ')} } from ${from(NAV_FILE)};` : null,
    signOut ? `import { SessionStore } from ${from(SESSION_STORE_FILE)};` : null
  ].filter(Boolean);
  const body = [
    title ? '  protected readonly title = APP_TITLE;' : null,
    texts ? '  protected readonly messages = messages;' : null,
    listsNav ? '  protected readonly navigation = injectNavigation();' : null,
    crumbs ? '  protected readonly crumbs = injectBreadcrumbs();' : null,
    signOut ? '  protected readonly session = inject(SessionStore);\n  protected readonly signOut = injectSignOut();' : null
  ].filter(Boolean);

  return seed(
    file,
    `${imports.join('\n')}

${component({
  doc: `/**
 * Layout "${layout.name}"${layout.title ? ` — ${layout.title}` : ''}.${layout.reference?.figma ? `\n * Design: ${layout.reference.figma}` : ''}
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
`,
  selector: `app-${layout.scope === 'app' ? '' : `${layout.scope}-`}${layout.name}-layout`,
  imports: [
    'RouterOutlet',
    ...(links ? ['RouterLink'] : []),
    ...(listsNav ? ['RouterLinkActive'] : []),
    ...(has('header') && nav.locales ? ['LocaleSelect'] : []),
    ...(banner ? ['OfflineBanner'] : []),
    ...actions.map((a) => a.name)
  ],
  template,
  name: layoutComponent(layout),
  body: body.join('\n')
})}`
  );
}

export function layoutFiles(model) {
  const used = new Set(model.pages.filter((p) => p.layout).map((p) => `${p.layout.scope}/${p.layout.name}`));
  return [navigationFile(model), ...model.layouts.filter((l) => used.has(`${l.scope}/${l.name}`)).map((l) => layoutView(model, l)), ...layoutActionFiles(model)];
}
