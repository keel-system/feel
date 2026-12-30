// La aceptación de lo que un layout declara en sus regiones y nadie más prueba (D20): el submenú de una entrada, la caja de
// búsqueda y lo que se pliega en una ventana estrecha. Un archivo por layout que los use, en la primera página que lo lleva. Solo en la web: en un móvil la navegación
// no sale de las regiones.
//
// Lo que las vistas tienen que cumplir, sea cual sea su aspecto:
//   - la entrada es un enlace con su etiqueta, y se puede pulsar también con su submenú abierto;
//   - lo que abre el submenú es un `summary` o un `button` que se llama «Submenú de <etiqueta>» (`submenu` en la lógica);
//   - el submenú abierto se cierra con Escape;
//   - lo que se pliega (collapse) no se ve a 390 px hasta pulsar la acción que lo abre, y se cierra con Escape y al seguirlo;
//   - la caja de búsqueda tiene la etiqueta de la acción; si está recogida, la enseña un botón con esa misma etiqueta.

import { submenuName } from './code/i18n.js';
import { listsNavigation } from './code/layout.js';
import { collectionOf } from './model.js';

const q = (value) => JSON.stringify(value);

/** `rowsOf(ref, query)`: las filas que responde el servidor de mocks a una lectura. */
export function layoutTests(model, { header, screens, signInCode, rowsOf }) {
  return model.layouts.flatMap((layout) => {
    const hosts = screens.filter((s) => !s.open && !s.id.includes('#') && model.page(s.id)?.layout?.name === layout.name && model.page(s.id).layout.scope === layout.scope);
    if (!hosts.length) return [];
    const cases = layout.regions.flatMap((region) =>
      (region.actions ?? []).flatMap((action) => {
        // Con condición, flag o rol, verla depende de más cosas que la página: la cubre quien la compone.
        if (action.visible !== undefined || action.feature || action.access || action.permissions || action.disabled) return [];
        const target = model.page(action.to);
        if (!target) return [];
        // Desde otra página, para ver que lleva a la suya.
        const host = hosts.find((s) => s.id !== target.id && !s.signIn) ?? hosts.find((s) => s.id !== target.id) ?? hosts[0];
        const enter = [
          ...(host.features ? [`await features(page, ${q(host.features)});`] : []),
          ...(host.signIn ? [signInCode(host.signIn)] : []),
          `await page.goto(${q(host.url)});`,
          'await ready(page);',
          `const region = page.locator(${q(`[data-feel-region="${region.id}"]`)}).first();`
        ];
        const test = (title, lines) => `  test(${q(title)}, async ({ page }) => {\n${[...enter, ...lines].map((l) => `    ${l}`).join('\n')}\n  });`;
        if (action.kind === 'search') {
          return [
            test(`«${action.label}» busca en ${target.id}`, [
              `const box = region.getByRole('searchbox', { name: ${q(action.label)} });`,
              '// Collapsed behind its button in some designs.',
              `if (!(await box.isVisible())) await region.getByRole('button', { name: ${q(action.label)}, exact: true }).click();`,
              "await box.fill('feel');",
              "await box.press('Enter');",
              `await expect(page).toHaveURL((url) => url.pathname === ${q(target.path)} && url.searchParams.get(${q(action.param ?? 'q')}) === 'feel');`
            ])
          ];
        }
        if (!action.menu || action.kind !== 'navigate') return [];
        const opener = `region.locator(${q(['summary', 'button'].map((tag) => `${tag}[aria-label=${q(submenuName(model.i18n?.default ?? 'en', action.label))}]`).join(', '))}).first()`;
        const own = (label) => `region.getByRole('link', { name: ${q(label)}, exact: true }).first()`;
        const items = submenu(model, region, action, rowsOf);
        // Uno que lleve a otra página que la de partida: si no, llegar no dice nada.
        const chosen = items.find((item) => item.path && item.path !== host.url.split('?')[0]);
        const plain = !target.routeParams.length;
        return [
          ...(items.length
            ? [
                test(`el submenú de «${action.label}» se abre y lleva a su destino`, [
                  `await ${opener}.click();`,
                  ...items.map((item) => `await expect(${own(item.label)}).toBeVisible();`),
                  "await page.keyboard.press('Escape');",
                  `await expect(${own(items[0].label)}).toBeHidden();`,
                  ...(chosen ? [`await ${opener}.click();`] : []),
                  ...(chosen ? [`await ${own(chosen.label)}.click();`, `await expect(page).toHaveURL((url) => url.pathname === ${q(chosen.path)});`] : [])
                ])
              ]
            : []),
          ...(plain ? [test(`«${action.label}» lleva a ${target.id}: su submenú no la tapa`, [`await ${opener}.hover();`, `await ${own(action.label)}.click();`, `await expect(page).toHaveURL((url) => url.pathname === ${q(target.path)});`])] : [])
        ];
      })
    );
    cases.push(...foldedCases(model, layout, hosts, signInCode));
    if (!cases.length) return [];
    const body = cases.join('\n\n');
    const helpers = ['features', 'mocks'].filter((name) => name === 'mocks' || body.includes(`${name}(page`));
    const adapter = ['ready', 'signIn'].filter((name) => body.includes(`${name}(`));
    const scope = layout.scope === 'app' ? '' : `${layout.scope}-`;
    return [
      {
        path: `accept/layouts/${scope}${layout.name}.accept.gen.ts`,
        content: `${header}// Acceptance of layout "${layout.name}": the submenus, the search box and what folds on a phone, as its regions declare.
import { expect, test } from '@playwright/test';
import { ${adapter.join(', ')} } from '../adapter';
import { ${helpers.join(', ')} } from '../feel.gen';

test.describe(${q(`layout ${layout.name}`)}, () => {
  test.beforeEach(async () => {
    await mocks.reset();
  });

${body}
});
`
      }
    ];
  });
}

/** Lo que se pliega a 390 px: escondido, abierto por su acción, cerrado con Escape y, al seguir una entrada, en su página y cerrado. */
function foldedCases(model, layout, hosts, signInCode) {
  const free = (a) => a.visible === undefined && !a.feature && !a.access && !a.permissions && !a.roles && !a.disabled;
  return layout.regions.flatMap((region) => {
    if (!region.collapse) return [];
    const panel = region.collapse.into ?? region.id;
    const opener = layout.regions.flatMap((r) => (r.actions ?? []).filter((a) => a.kind === 'open' && a.to === panel && free(a)).map((a) => ({ region: r.id, label: a.label })))[0];
    if (!opener) return [];
    const inMenu = new Set((region.actions ?? []).flatMap((a) => (Array.isArray(a.menu) ? a.menu : [])));
    const entries =
      region.type === 'sidebar' || (!region.collapse.into && listsNavigation(model, layout, region))
        ? model.navigation.filter((n) => n.path && !n.path.includes(':') && !(n.page && model.page(n.page)?.spec.feature) && !n.roles?.length && !n.permissions?.length).map((n) => {
            const module = model.modules.find((m) => m.name === n.module);
            return { label: module?.navigation?.label ?? module?.title ?? n.label, path: n.path };
          })
        : (region.actions ?? []).filter((a) => a.kind === 'navigate' && free(a) && !inMenu.has(a.id) && !(region.collapse.keep ?? []).includes(a.id)).map((a) => ({ label: a.label, path: model.page(a.to)?.path }));
    const reachable = entries.filter((e) => e.path && !e.path.includes(':'));
    if (!reachable.length) return [];
    // La entrada de una página con sesión se ve y se sigue desde otra con sesión; la pública, mejor desde una pública.
    const misfit = ({ host, entry }) => Boolean(host.signIn) !== ((model.pages.find((p) => p.path === entry.path)?.access ?? 'public') !== 'public');
    // Desde otra página, si la hay: si no, llegar no dice nada.
    const pick = hosts.flatMap((host) => reachable.map((entry) => ({ host, entry }))).sort((a, b) => Number(misfit(a)) - Number(misfit(b)) || Number(a.entry.path === a.host.url.split('?')[0]) - Number(b.entry.path === b.host.url.split('?')[0]))[0];
    const { host, entry } = pick;
    const lines = [
      'await page.setViewportSize({ width: 390, height: 844 });',
      ...(host.features ? [`await features(page, ${q(host.features)});`] : []),
      ...(host.signIn ? [signInCode(host.signIn)] : []),
      `await page.goto(${q(host.url)});`,
      'await ready(page);',
      `const entry = page.locator(${q([...new Set([region.id, panel])].map((id) => `[data-feel-region="${id}"]`).join(', '))}).getByRole('link', { name: ${q(entry.label)}, exact: true });`,
      `const opener = page.locator(${q(`[data-feel-region="${opener.region}"]`)}).getByRole('button', { name: ${q(opener.label)}, exact: true });`,
      'await expect(entry).toHaveCount(0);',
      'await opener.click();',
      'await expect(entry.first()).toBeVisible();',
      "await page.keyboard.press('Escape');",
      'await expect(entry).toHaveCount(0);',
      'await opener.click();',
      'await entry.first().click();',
      `await expect(page).toHaveURL((url) => url.pathname === ${q(entry.path)});`,
      'await expect(entry).toHaveCount(0);'
    ];
    return [`  test(${q(`a 390 px, «${opener.label}» abre lo que ${region.id} pliega`)}, async ({ page }) => {\n${lines.map((l) => `    ${l}`).join('\n')}\n  });`];
  });
}

/** Lo que se ve en un submenú: `{ label, path }` (path null si no se sabe o es externo). */
function submenu(model, region, action, rowsOf) {
  const pathOf = (ref, params, row) => {
    const target = model.page(ref);
    if (!target) return null;
    let known = true;
    const path = target.path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (_, name) => {
      const raw = params?.[name] ?? (row && name in row ? `item.${name}` : null);
      const value = typeof raw === 'string' && raw.startsWith('item.') ? row?.[raw.slice(5)] : raw;
      if (value == null) known = false;
      return encodeURIComponent(String(value));
    });
    return known ? path : null;
  };
  if (Array.isArray(action.menu)) {
    return region.actions.filter((a) => action.menu.includes(a.id)).map((a) => ({ label: a.label, path: a.kind === 'navigate' ? pathOf(a.to, a.params, null) : null }));
  }
  return rowsOf(action.menu.operation, action.menu.query ?? {})
    .slice(0, 3)
    .filter((row) => typeof row?.[action.menu.label] === 'string')
    .map((row) => ({ label: row[action.menu.label], path: pathOf(action.menu.to, action.menu.params, row) }));
}

/** Las filas de una respuesta: la colección que lleva dentro. */
export function responseRows(body) {
  const collection = collectionOf(body);
  if (!collection.found) return [];
  return (collection.path ? body[collection.path] : body) ?? [];
}
