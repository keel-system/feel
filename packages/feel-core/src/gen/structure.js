// La puerta de estructura: lo que el visor enseña de cada página (layout, regiones, secciones con su orden, pestañas y
// modales) se comprueba en la app abierta, con o sin Figma. Cada elemento se encuentra por su ancla (`data-feel-layout`,
// `data-feel-region`, `data-feel-section`), nunca por el marcado de un framework: las vistas son libres por dentro.
//
// No juzga el aspecto (design:fidelity) ni los flujos (la aceptación): dice si la app está armada como el plano.

import path from 'node:path';
import { sectionActions, walkSections } from '../lib/app.js';
import { childRoutes, rowLinkOf } from './model.js';

export const STRUCTURE_PLAN = 'accept/structure.gen.json';

/** Los modales con dirección que ninguna acción declarada abre: los tiene que enlazar la vista (F129). */
function linkedModals(page) {
  const opened = new Set();
  walkSections(page.spec, (section) => {
    for (const { action } of sectionActions(section)) if (action.kind === 'open') opened.add(action.to);
    if (rowLinkOf(section)?.modal) opened.add(rowLinkOf(section).modal);
  });
  const links = childRoutes(page).filter((child) => child.kind === 'modal' && !opened.has(child.id)).map(({ id, path: address }) => ({ id, path: address }));
  return links.length ? { links } : {};
}

/**
 * El plano para la regla `structure` de feel:check: dónde está cada layout, página y sección en el proyecto. `content` son los
 * archivos que se escriben (ruta → texto); `layoutFile` y `pagePlan` los da cada generador.
 */
export function structurePlan(model, content, { layoutFile, pagePlan }) {
  return {
    modules: model.modules.map((m) => m.name),
    layouts: model.layouts
      .filter((l) => content.has(layoutFile(l)))
      .map((l) => ({ id: `${l.scope}/${l.name}`, file: layoutFile(l), regions: l.regions.map((r) => r.id), ...(l.regions.some((r) => r.texts) ? { texts: Object.fromEntries(l.regions.filter((r) => r.texts).map((r) => [r.id, Object.keys(r.texts)])) } : {}) })),
    pages: model.pages.map((page) => {
      const { view, sections } = pagePlan(page, content);
      const ids = new Map();
      const texts = new Map();
      walkSections(page.spec, (section, where) => {
        ids.set(where, section.id);
        if (section.texts) texts.set(where, { texts: Object.keys(section.texts) });
      });
      return { id: page.id, dir: path.posix.dirname(view), view, sections: Object.entries(sections).map(([where, piece]) => ({ where, id: ids.get(where), ...piece, ...texts.get(where) })), ...linkedModals(page) };
    })
  };
}

/** Tipos que siempre pintan algo aunque no haya datos (su vacío también es texto): un ancla vacía es un hueco. */
const ALWAYS_SHOWN = new Set(['table', 'list', 'cards', 'form', 'detail', 'tabs']);

const conditional = (node) => node.visible !== undefined || node.feature !== undefined;

const planned = (sections) =>
  (sections ?? []).map((section) => ({
    id: section.id,
    // Con una condición o una flag puede no estar: si está, en su sitio.
    ...(conditional(section) ? { optional: true } : ALWAYS_SHOWN.has(section.type) ? { filled: true } : {}),
    ...(section.type === 'tabs'
      ? { tabs: (section.tabs ?? []).map((tab) => ({ label: tab.label ?? tab.id, ...(conditional(tab) ? { optional: true } : {}), sections: planned(tab.sections) })) }
      : {})
  }));

/** La estructura prevista de una página: `{ layout, outlet, before, after, sections, modals: { id: secciones } }`. */
export function pageStructure(model, page) {
  const layout = page.layout ? model.layouts.find((l) => l.name === page.layout.name && l.scope === page.layout.scope) : null;
  const regions = layout?.regions ?? [];
  const at = regions.findIndex((r) => r.type === 'outlet');
  const ids = (list) => list.map((r) => r.id);
  return {
    layout: layout ? `${layout.scope}/${layout.name}` : null,
    outlet: regions[at]?.id ?? null,
    before: at < 0 ? [] : ids(regions.slice(0, at)),
    after: at < 0 ? [] : ids(regions.slice(at + 1)),
    sections: planned(page.spec.sections),
    modals: Object.fromEntries((page.spec.modals ?? []).map((m) => [m.id, planned(m.sections)]))
  };
}

/** Lo que las pruebas generadas necesitan para comprobarla: va en `accept/feel.gen.ts` (solo si la plataforma pinta DOM). */
export const STRUCTURE_SUPPORT = `
/** A section of the plan: \`optional\` if it has a condition, \`filled\` if it always shows something. */
export interface PlannedSection {
  id: string;
  optional?: boolean;
  filled?: boolean;
  tabs?: { label: string; optional?: boolean; sections: PlannedSection[] }[];
}
export interface PlannedPage {
  layout: string | null;
  outlet: string | null;
  before: string[];
  after: string[];
  sections: PlannedSection[];
}

/** What separates the sections inside \`scope\` from the plan: presence, nesting, order, and none out of it. */
const sectionProblems = (scope: Locator, sections: PlannedSection[]) =>
  scope.evaluate((root, plan) => {
    const problems: { missing?: string; text: string }[] = [];
    const idOf = (node: Element | null) => node?.getAttribute('data-feel-section') ?? '';
    const owner = (node: Element) => node.parentElement?.closest('[data-feel-section]') ?? null;
    const dialogOf = (node: Element) => node.closest('dialog, [role="dialog"]');
    const shown = (node: Element) => [node, ...node.querySelectorAll('*')].some((n) => n.getClientRects().length > 0);
    const base = root.hasAttribute('data-feel-section') ? root : owner(root);
    // A tab that keeps what was typed stays in the document, out of sight, when another one is shown.
    const away = (node: Element) => node.closest('[role="tabpanel"]')?.getClientRects().length === 0;
    const nodes = [...root.querySelectorAll('[data-feel-section]')].filter((node) => dialogOf(node) === dialogOf(root) && !away(node));
    let previous: Element | null = null;
    for (const section of plan) {
      const all = nodes.filter((node) => idOf(node) === section.id);
      const node = all.find((candidate) => owner(candidate) === base) ?? all[0];
      if (!node) {
        if (!section.optional) problems.push({ missing: section.id, text: \`section "\${section.id}" is missing\` });
        continue;
      }
      if (owner(node) !== base) problems.push({ text: \`section "\${section.id}" is inside section "\${idOf(owner(node))}"\` });
      if (section.filled && !shown(node)) problems.push({ text: \`section "\${section.id}" is empty\` });
      if (previous && !(previous.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) {
        problems.push({ text: \`section "\${section.id}" comes before "\${idOf(previous)}"\` });
      }
      previous = node;
    }
    for (const node of nodes) {
      if (owner(node) === base && !plan.some((section) => section.id === idOf(node))) problems.push({ text: \`section "\${idOf(node)}" is not in the plan\` });
    }
    return problems;
  }, sections);

/** A section drawn as the open state of a control (a select's menu) is on screen only while it is open. */
async function opensWithControl(page: Page, id: string) {
  const controls = page.locator('[aria-haspopup]:visible, [role="combobox"]:visible');
  for (let i = 0; i < Math.min(await controls.count(), 12); i++) {
    await controls.nth(i).click({ timeout: 2000 }).catch(() => undefined);
    const open = await page.locator(\`[data-feel-section="\${id}"]\`).first().waitFor({ state: 'visible', timeout: 300 }).then(() => true, () => false);
    await page.keyboard.press('Escape').catch(() => undefined);
    if (open) return true;
  }
  return false;
}

/** The sections inside \`scope\` (the page, a dialog, a tab) are the ones of the plan, in its order; and so in each tab. */
export async function sectionsAsPlanned(page: Page, scope: Locator, sections: PlannedSection[]) {
  let problems = await sectionProblems(scope, sections);
  for (let i = 0; i < 20 && problems.length > 0; i++) {
    await page.waitForTimeout(200);
    problems = await sectionProblems(scope, sections);
  }
  const wrong: string[] = [];
  for (const { missing, text } of problems) if (!missing || !(await opensWithControl(page, missing))) wrong.push(text);
  expect(wrong, 'the sections are not the ones of the plan (feel preview)').toEqual([]);
  for (const section of sections) {
    const anchor = scope.locator(\`[data-feel-section="\${section.id}"]\`).first();
    if (!section.tabs || (section.optional && !(await anchor.isVisible()) && (await anchor.getByRole('tab').count()) === 0)) continue;
    for (const { label, optional, sections: inside } of section.tabs) {
      const tab = anchor.getByRole('tab', { name: label, exact: true }).first();
      if (optional && !(await tab.isVisible())) continue;
      await tab.click();
      await sectionsAsPlanned(page, anchor, inside);
    }
  }
}

/** The page is built as the plan shows it: its layout, the regions around the outlet and, inside it, its sections. */
export async function pageAsPlanned(page: Page, plan: PlannedPage) {
  await expect
    .poll(
      () =>
        page.evaluate(({ layout, outlet, before, after }) => {
          const problems: string[] = [];
          const values = (name: string) => [...document.querySelectorAll(\`[\${name}]\`)].map((node) => node.getAttribute(name) ?? '');
          const layouts = values('data-feel-layout');
          if (layouts.join() !== (layout ?? '')) problems.push(\`layout "\${layouts.join() || 'none'}" instead of "\${layout ?? 'none'}"\`);
          if (!layout || !outlet) return problems;
          const region = (id: string) => document.querySelector(\`[data-feel-region="\${id}"]\`);
          const center = region(outlet);
          if (!center) return [...problems, \`region "\${outlet}" (the outlet) is missing\`];
          for (const [ids, side, where] of [[before, Node.DOCUMENT_POSITION_PRECEDING, 'before'], [after, Node.DOCUMENT_POSITION_FOLLOWING, 'after']] as const) {
            for (const id of ids) {
              const node = region(id);
              if (!node) problems.push(\`region "\${id}" is missing\`);
              else if (!(center.compareDocumentPosition(node) & side)) problems.push(\`region "\${id}" does not come \${where} the page\`);
            }
          }
          for (const id of values('data-feel-region')) if (![outlet, ...before, ...after].includes(id)) problems.push(\`region "\${id}" is not in the plan\`);
          return problems;
        }, plan),
      { message: 'the layout is not the one of the plan (feel preview)' }
    )
    .toEqual([]);
  await sectionsAsPlanned(page, plan.outlet ? page.locator(\`[data-feel-region="\${plan.outlet}"]\`).first() : page.locator('body'), plan.sections);
}
`;

/** Los modales con pantalla propia: los que la prueba sabe abrir (screensPlan). */
export const structureModals = (model, page, screens) =>
  (page.spec.modals ?? [])
    .map((modal) => ({ modal, screen: screens.find((s) => s.id === `${page.id}#${modal.id}`) }))
    .filter(({ screen }) => screen?.open);
