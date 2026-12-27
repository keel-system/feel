// La vista de una página, del agente, en dos archivos que se siembran una vez:
//   - <página>-page.astro: el marco (título y orden de los bloques). Decide qué bloque se hidrata.
//   - <página>-blocks.tsx: los bloques. Cada sección de primer nivel es uno, con los modales que abre: el estado de un modal
//     no sale de su isla. Un modal con dirección propia es otro bloque, porque lo abre la dirección.
// El código de cada sección es el de feel-react (`viewParts`), con sus anclas.

import { camelCase, liveDataOf, paginationOf, pascalCase, trackOf } from '@feel-system/feel-core/gen';
import { childOf, collectionOptions, indentBlock, pageReads, pageSearch, pageSections, readCall } from '@feel-system/feel-core/gen/code';
import { Imports, modalHookName, pageHookFile } from '@feel-system/feel-react/shared';
import { viewParts } from '@feel-system/feel-react/web';
import { ASTRO_PLATFORM } from './router.js';
import { ISLAND_FILE, PAGE_DATA_FILE, messagesFile, pageDir, pageFile, relativeImport, seed, str } from './render.js';

export const blocksFile = (page) => `${pageDir(page)}/${page.name}-blocks.tsx`;

const actionsOf = (section) => [...(section.actions ?? []), ...(section.rowActions ?? []), ...(section.bulkActions ?? [])];

/** Una sección y las de sus pestañas. */
const withTabs = (section) => [section, ...(section.tabs ?? []).flatMap((tab) => (tab.sections ?? []).flatMap(withTabs))];

/** ¿Escribe la página en el backend? Entonces lo que leen sus secciones puede cambiar delante del usuario. */
function writes(model, page) {
  return pageSections(page).some(({ section }) => (section.type === 'form' && section.operation) || actionsOf(section).some((a) => a.kind === 'operation' && model.operations.get(a.operation)?.kind === 'mutation'));
}

const HTML_TYPES = new Set(['hero', 'content', 'detail', 'stats', 'chart', 'table', 'list', 'cards']);

/**
 * ¿Basta el HTML del servidor para esta sección? Solo si nada de ella cambia ni responde en el navegador: sin estado, ni
 * filtros, ni acciones que no sean enlaces, ni datos que otra parte de la página pueda cambiar.
 */
function isHtml(ctx, section, { pageWrites }) {
  if (!HTML_TYPES.has(section.type) || trackOf(section) || section.realtime || liveDataOf(section)) return false;
  if (section.filters?.length || (section.selection && section.selection !== 'none') || (section.columns ?? []).some((c) => c.toggleable)) return false;
  const { sort, search } = collectionOptions(section);
  if (sort || search || paginationOf(section)) return false;
  // El estado de cliente lo tiene el navegador, y la query cambia sin pedir otro documento.
  if (/\b(state|query)\.\w/.test(JSON.stringify(section))) return false;
  const links = actionsOf(section).every((a) => !trackOf(a) && (['navigate', 'link'].includes(a.kind) || (a.kind === 'open' && childOf(ctx.page, 'modal', a.to))));
  if (!links) return false;
  const read = pageReads(ctx).find((r) => r.section === section);
  if (!read) return true;
  if (pageWrites) return false;
  ctx.uses = { params: false, search: false, state: new Set() };
  const { todo } = readCall(ctx, section, read.read, new Imports(pageHookFile(ctx.page)));
  return todo.length === 0 && !ctx.uses.search;
}

/** Los bloques de una página, en orden: `{ name, sections, section, modals, routedModal, html, reads }`. */
export function blocksOf(model, page) {
  const ctx = { model, page, platform: ASTRO_PLATFORM, search: new Map(pageSearch(page)), uses: {} };
  const entries = pageSections(page);
  const modals = page.spec.modals ?? [];
  const inModal = (id) => entries.filter((e) => e.modal === id).map((e) => e.section);
  /** Los modales locales a los que se llega desde unas secciones, también desde otro modal. */
  const reached = (sections, found = new Set()) => {
    for (const a of sections.flatMap(actionsOf)) {
      if (a.kind !== 'open' || childOf(page, 'modal', a.to) || found.has(a.to)) continue;
      found.add(a.to);
      reached(inModal(a.to), found);
    }
    return found;
  };
  const pageWrites = writes(model, page);
  const reads = new Set(pageReads(ctx).map((r) => r.section));
  const blocks = (page.spec.sections ?? []).map((section) => {
    const sections = withTabs(section);
    const opened = reached(sections);
    return { name: `${pascalCase(section.id)}Block`, section, modals: modals.filter((m) => opened.has(m.id)), routedModal: null, html: opened.size === 0 && isHtml(ctx, section, { pageWrites }), reads: sections.some((s) => reads.has(s)) };
  });
  for (const modal of modals.filter((m) => childOf(page, 'modal', m.id))) {
    const opened = reached(inModal(modal.id));
    blocks.push({ name: `${pascalCase(modal.id)}ModalBlock`, section: null, modals: modals.filter((m) => opened.has(m.id)), routedModal: modal, html: false, reads: false });
  }
  // Un modal que ninguna acción declara abrir (lo abrirá el agente desde una sección suya) no se pierde.
  const placed = new Set(blocks.flatMap((b) => b.modals.map((m) => m.id)));
  const loose = modals.filter((m) => !childOf(page, 'modal', m.id) && !placed.has(m.id));
  if (loose.length && blocks.length) {
    const host = blocks.find((b) => b.section?.type === 'custom') ?? blocks.find((b) => !b.html) ?? blocks[0];
    host.modals.push(...loose);
    host.html = false;
  }
  return blocks;
}

function blocksView(model, page, hooks, blocks) {
  const file = blocksFile(page);
  const parts = viewParts(model, page, hooks, { platform: ASTRO_PLATFORM, file });
  const { imports, view, components, overlay, routed } = parts;
  imports.add(ISLAND_FILE, 'island');
  const code = blocks.map((block) => {
    const name = block.name.replace(/Block$/, 'View');
    const lines = [];
    if (block.routedModal) {
      const hook = modalHookName(childOf(page, 'modal', block.routedModal.id));
      imports.add(pageHookFile(page), hook);
      lines.push(`  const ${routed.get(block.routedModal.id)} = ${hook}();`);
    }
    if (block.modals.length) lines.push(`  const [modal, setModal] = ${imports.add('react', 'useState')}<ModalId | null>(null);`);
    const dedent = (text) => text.replace(/^ {6}/gm, '');
    const jsx = [
      ...(block.section ? [view.usage(block.section)] : []),
      ...(block.routedModal ? [dedent(overlay(block.routedModal))] : []),
      ...block.modals.map((m) => dedent(overlay(m)))
    ];
    const body = jsx.length === 1 ? indentBlock(jsx[0], '    ') : `    <>\n${jsx.map((j) => indentBlock(j, '      ')).join('\n')}\n    </>`;
    const what = block.section ? `Section "${block.section.id}"${block.modals.length ? ` and what it opens (${block.modals.map((m) => m.id).join(', ')})` : ''}` : `Modal "${block.routedModal.id}", open at its own address`;
    return `function ${name}() {
${lines.join('\n')}${lines.length ? '\n' : ''}  return (
${body}
  );
}

/** ${what}. */
export const ${block.name} = island(${name});
`;
  });
  return seed(
    file,
    `${imports.render()}

${blocks.some((b) => b.modals.length) ? parts.modalType : ''}/*
 * The blocks of page ${page.id} (./${page.name}-page.astro puts them in place). Their look is yours: compose them to match the
 * design. Their logic lives in ./use-${page.name}.gen.ts (regenerated by \`feel-astro build --refresh\`); texts in ../../messages.gen.ts.
 */

${code.join('\n')}${components.length ? `\n${components.join('\n')}` : ''}`.replace(/\n{3,}/g, '\n\n')
  );
}

function pageAstro(model, page, blocks) {
  const file = pageFile(page);
  const { spec } = page;
  const live = blocks.filter((b) => !b.html);
  const html = blocks.filter((b) => b.html);
  // Un bloque de HTML con una lectura fallida se hidrata: solo así enseña el error y Reintentar.
  const retries = html.some((b) => b.reads);
  const imports = [
    ...(retries ? [`import { pageFailed } from ${str(relativeImport(file, PAGE_DATA_FILE))};`] : []),
    `import { messages } from ${str(relativeImport(file, messagesFile(page.module)))};`,
    ...(blocks.length ? [`import { ${blocks.map((b) => b.name).sort().join(', ')} } from './${page.name}-blocks';`] : [])
  ];
  const use = (b) => (!b.html ? `  <${b.name} client:load />` : b.reads ? `  {failed ? <${b.name} client:load /> : <${b.name} />}` : `  <${b.name} />`);
  const notes = [
    live.length && html.length ? ' * A block with client:load answers in the browser; one without it is only HTML: if you give it something that reacts, add it.' : null,
    !live.length && html.length ? ' * Its blocks are only HTML: if you give one something that reacts in the browser, add client:load to it.' : null
  ].filter(Boolean);
  return seed(
    file,
    `---
/**
 * Page ${page.id} — ${page.path}${spec.reference?.figma ? `\n * Design: ${spec.reference.figma}` : ''}${spec.reference?.image ? `\n * Image: specs/${model.name}/modules/${page.module}/pages/${spec.reference.image.replace(/^\.\//, '')}` : ''}
 *
 * The view is yours: compose it to match the design. Its texts are in ../../messages.gen.ts.${notes.length ? `\n${notes.join('\n')}` : ''}
 */
${imports.join('\n')}${retries ? '\n\n// A read that failed shows its error, with Retry, in the browser.\nconst failed = pageFailed();' : ''}
---

<section class="flex flex-col gap-6">
  <h1 class="text-2xl font-semibold">{messages.pages.${camelCase(page.name)}.title}</h1>
${blocks.map(use).join('\n')}${blocks.length ? '\n' : ''}</section>
`
  );
}

/** Los dos archivos de la vista de una página. */
export function pageViewFiles(model, page, hooks) {
  const blocks = blocksOf(model, page);
  return [pageAstro(model, page, blocks), ...(blocks.length ? [blocksView(model, page, hooks, blocks)] : [])];
}
