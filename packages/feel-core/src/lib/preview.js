// Preview de una app: los specs como sitio estático, para que el desarrollador vea CÓMO SE MODELA el diseño
// antes de construirlo. Un solo index.html con rutas hash (#/<módulo>/<página>):
//
//   #/                 mapa de la app — módulos, páginas, estado, navegación, pendientes
//   #/proyecto         cómo queda construido el proyecto (preview-project.js): carpetas, rutas, accesos, datos
//   #/<m>/<p>          la página como si estuviera en la app: en qué módulo está, qué es la página, qué es
//                      el layout, sus secciones y sus call to action. Sobre el frame de Figma (--figma) o,
//                      sin él, sobre una maqueta de bloques generada del spec. Mismas capas y colores:
//
//                        layout   morado      página   verde      sección  azul (ámbar con needs)
//                        CTA      hotspot     capa de Figma sin sección: gris discontinuo
//
// Todo es puro: recibe el modelo de loadApp() y devuelve strings. Leer Figma y copiar archivos es asunto
// de commands/preview.js.

import path from 'node:path';
import { effectiveLayout, fullRoute, nestedFields, sectionActions, walkSections } from './app.js';
import { designFiles } from './coverage.js';
import { parseFigmaUrl } from './figma.js';
import { MOTION_TIMING, NAVIGATION_EFFECT, motionSections } from '../gen/motion.js';
import { placeIssues } from './preview-issues.js';
import { extraShots } from './preview-frames.js';
import { PROJECT_HASH, esc, moduleFolders, named, pageHash } from './preview-html.js';
import { PROJECT_CSS, renderPageDecisions, renderProject } from './preview-project.js';

const STATUS_BADGE = { ready: 'badge-success', review: 'badge-warning', draft: 'badge-ghost' };
const statusBadge = (status = 'draft') => `<span class="badge badge-sm ${STATUS_BADGE[status] ?? 'badge-ghost'}">${esc(status)}</span>`;
const domId = (...parts) => parts.join('--');

/** "fileKey/nodeId" de una URL de nodo de Figma, o null. */
const nodeKey = (url) => {
  const ref = parseFigmaUrl(url);
  return ref.nodeId ? `${ref.fileKey}/${ref.nodeId}` : null;
};

// ── Modelo de la página ─────────────────────────────────────────────────────────

/** El documento del layout efectivo de una página (del módulo o de la app), o null. */
export function layoutOf(model, module, page) {
  const { name } = effectiveLayout(page.data ?? {}, module.data ?? {}, model.manifest.data ?? {});
  if (!name || name === 'none') return null;
  return module.layouts.find((l) => l.name === name) ?? model.layouts.find((l) => l.name === name) ?? null;
}

/** Operaciones, demandas y destinos de una página, como en `feel describe`. */
function pageData(page) {
  const operations = new Set();
  const needs = [];
  const links = new Set();
  walkSections(page, (section, where) => {
    if (section.operation) operations.add(section.operation);
    if (section.needs) needs.push({ where, ...section.needs });
    for (const { action, list } of sectionActions(section)) {
      if (action.operation) operations.add(action.operation);
      if (action.needs) needs.push({ where: `${where}.${list}.${action.id ?? action.label}`, ...action.needs });
      if (action.kind === 'navigate' && action.to) links.add(action.to);
      if (action.on?.success?.navigate) links.add(action.on.success.navigate);
    }
    if (section.on?.success?.navigate) links.add(section.on.success.navigate);
    const row = typeof section.rowLink === 'string' ? section.rowLink : section.rowLink?.to;
    if (row) links.add(row);
    if (section.defaults?.operation) operations.add(section.defaults.operation);
    for (const tab of section.tabs ?? []) if (tab.detail?.operation) operations.add(tab.detail.operation);
    for (const field of nestedFields(section.fields)) {
      if (field.options?.operation) operations.add(field.options.operation);
      if (field.options?.search) operations.add(field.options.search);
      if (field.upload?.operation) operations.add(field.upload.operation);
      if (field.validation?.remote?.operation) operations.add(field.validation.remote.operation);
    }
  });
  return { operations: [...operations], needs, links: [...links] };
}

/** Las acciones de una sección con un id estable para enlazar lienzo y árbol. */
const actionsOf = (section) => sectionActions(section).map(({ action }, i) => ({ action, node: `A:${section.id}:${i}` }));

/** A dónde lleva una acción: { href, text } o null si no navega. */
function ctaTarget(action) {
  if (action.kind === 'navigate' && action.to) return { href: pageHash(...action.to.split('/')), text: action.to };
  if (action.kind === 'search' && action.to) return { href: pageHash(...action.to.split('/')), text: `${action.to}?${action.param ?? 'q'}=…` };
  if (action.kind === 'link' && action.to) return { href: action.to, text: action.to, external: true };
  if (action.kind === 'open' && action.to && action.panel) return { href: null, text: `panel ${action.to}`, node: `L:${action.to}` };
  if (action.kind === 'open' && action.to) return { href: null, text: `modal ${action.to}`, node: `M:${action.to}` };
  if (action.kind === 'signOut') return { href: null, text: 'cierra la sesión' };
  const next = action.on?.success?.navigate;
  if (next) return { href: pageHash(...next.split('/')), text: `${next} (al terminar)` };
  return null;
}

/** Lo que una acción de la cabecera lleva dentro (D20): su submenú y su suma. */
function layoutKeys(action) {
  const { menu, total } = action;
  const parts = [];
  if (Array.isArray(menu)) parts.push(`submenú: ${menu.join(', ')}`);
  else if (menu) parts.push(`submenú: ${menu.label} de ${menu.operation} → ${menu.to}`);
  if (total) parts.push(`suma de ${total.sum.join(' × ')} en ${total.list}`);
  return parts.length ? ` <small>${esc(parts.join(' · '))}</small>` : '';
}

/** Cómo se pliega una región en una ventana estrecha (D21). */
function collapseText({ below, keep, into }) {
  return `por debajo de ${below} px se pliega${into ? ` en ${into}` : ''}${keep?.length ? `, menos ${keep.join(', ')}` : ''}`;
}

/** Un CTA como enlace (o chip si no navega). En el lienzo de Figma, `style` lo coloca sobre su nodo. */
function renderCta(action, node, cls = 'fp-cta', style = '') {
  const target = ctaTarget(action);
  const label = `${esc(action.label)}${layoutKeys(action)}${target ? ` <b>→ ${esc(target.text)}</b>` : ''}`;
  const title = esc([action.kind, action.operation, action.needs && `needs: ${action.needs.description}`, action.confirm && `confirma: ${typeof action.confirm === 'string' ? action.confirm : action.confirm.message}`].filter(Boolean).join(' · '));
  const data = `data-node="${node}"${target?.node ? ` data-also="${target.node}"` : ''}${style ? ` style="${style}"` : ''}`;
  if (target?.href) {
    return `<a class="${cls}" href="${esc(target.href)}" ${data} title="${title}"${target.external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  }
  return `<span class="${cls}" ${data} title="${title}">${label}</span>`;
}

// ── Lienzo sobre Figma ──────────────────────────────────────────────────────────

const contains = (outer, inner) =>
  inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.w <= outer.x + outer.w + 1 && inner.y + inner.h <= outer.y + outer.h + 1;

const sameBox = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;

/**
 * Una caja sin las regiones que la cruzan de lado a lado y tocan uno de sus bordes: un footer o un header
 * (todo el ancho, abajo o arriba) o una sidebar (todo el alto, a un lado). Una región en medio no recorta nada.
 */
function trimBox(box, regions) {
  if (!box) return box;
  let { x, y } = box;
  let right = box.x + box.w;
  let bottom = box.y + box.h;
  const near = (a, b) => Math.abs(a - b) <= 1;
  for (const r of regions) {
    if (!contains({ x, y, w: right - x, h: bottom - y }, r)) continue;
    const wide = near(r.x, x) && near(r.x + r.w, right);
    const tall = near(r.y, y) && near(r.y + r.h, bottom);
    if (wide && near(r.y + r.h, bottom)) bottom = r.y;
    else if (wide && near(r.y, y)) y = r.y + r.h;
    else if (tall && near(r.x + r.w, right)) right = r.x;
    else if (tall && near(r.x, x)) x = r.x + r.w;
  }
  return bottom > y && right > x ? { x, y, w: right - x, h: bottom - y } : box;
}

const union = (boxes) => {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

/** Claves con las que se reconoce una capa en otro frame: el componente del que sale y, si no, su nombre. */
const layerKeys = (layer) => [...(layer.component ? [`c:${layer.component}`] : []), `n:${layer.name}`];
const hasKey = (layer, keys) => layerKeys(layer).some((k) => keys.has(k));

/**
 * Las capas de Figma que pertenecen a cada layout, como claves de layerKeys(). Si el layout tiene un frame
 * propio que no es el de ninguna de sus páginas, son sus capas. Si no (o si su frame es el de una página), las
 * que se repiten en al menos dos frames distintos de las páginas que lo usan: el header, el footer… que el kit
 * reutiliza. Por componente, una capa renombrada sigue siendo la misma.
 * @returns Map<archivo del layout, Set<clave>>
 */
export function layoutLayerKeys(model, figma) {
  const groups = new Map();
  if (!figma) return groups;
  for (const module of model.modules) {
    for (const page of module.pages) {
      const layout = layoutOf(model, module, page);
      if (!layout) continue;
      const group = groups.get(layout.file) ?? groups.set(layout.file, { layout, pages: new Set() }).get(layout.file);
      const key = nodeKey(page.data?.reference?.figma);
      if (key && figma.frames.has(key)) group.pages.add(key);
    }
  }
  const keys = new Map();
  for (const [file, { layout, pages }] of groups) {
    const own = nodeKey(layout.data?.reference?.figma);
    const frame = own ? figma.frames.get(own) : null;
    if (frame && !pages.has(own)) {
      keys.set(file, new Set(frame.children.flatMap(layerKeys)));
      continue;
    }
    const seen = new Map();
    for (const key of new Set([...pages, ...(frame ? [own] : [])])) {
      for (const k of new Set(figma.frames.get(key).children.flatMap(layerKeys))) seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    keys.set(file, new Set([...seen].filter(([, n]) => n >= 2).map(([k]) => k)));
  }
  return keys;
}

/** La región del layout a la que corresponde una capa: por su nodo de Figma (componente o nombre), o por id/tipo en el nombre. */
function regionFor(layer, regions, figma) {
  const byNode = regions.find((r) => {
    const node = figma.nodes.get(nodeKey(r.reference?.figma));
    return node && ((node.component && node.component === layer.component) || node.name === layer.name);
  });
  if (byNode) return byNode;
  const name = layer.name.toLowerCase();
  return regions.find((r) => r.type !== 'outlet' && (name.includes(r.id) || name.includes(r.type.replace(/s$/, ''))));
}

/** El destino de navegación de una acción del spec (<módulo>/<página>), o null. */
const navTarget = (action) => (action.kind === 'navigate' ? action.to : action.on?.success?.navigate) ?? null;

/** Texto del destino de un enlace del prototipo. */
const linkTarget = (link) => link.dest ?? (link.modal ? `modal ${link.modal}` : link.url ?? `frame ${link.to}`);

/**
 * El frame de la página leído de Figma, con sus capas clasificadas en % del frame: layout, secciones del spec,
 * capas de página sin sección, el recuadro de la página y los CTA. Los CTA salen de dos sitios: las acciones
 * con reference.figma, y los enlaces del prototipo de Figma casados con las acciones del spec (por nodo o por
 * destino). Lo que solo está en uno de los dos lados se señala. null si la página no tiene frame.
 *
 * @param framePages Map<"fileKey/nodeId" de un frame, "<módulo>/<página>">, para traducir destinos del prototipo
 */
export function pageShot(model, module, page, figma, { layoutKeys = new Map(), framePages = new Map() } = {}) {
  const data = page.data;
  const key = nodeKey(data?.reference?.figma);
  const frame = key ? figma?.frames.get(key) : null;
  if (!frame?.box || !frame.image) return null;
  const fileKey = key.split('/')[0];
  const inFrame = (url) => {
    const k = nodeKey(url);
    const node = k && k.startsWith(`${fileKey}/`) ? figma.nodes.get(k) : null;
    return node?.box && contains(frame.box, node.box) ? node : null;
  };
  const pct = (b) => ({
    x: ((b.x - frame.box.x) / frame.box.w) * 100,
    y: ((b.y - frame.box.y) / frame.box.h) * 100,
    w: (b.w / frame.box.w) * 100,
    h: (b.h / frame.box.h) * 100
  });

  const sections = [];
  const ctas = [];
  const actions = [];
  const unmapped = [];
  walkSections(data, (section) => {
    const node = inFrame(section.reference?.figma);
    if (node) sections.push({ section, node });
    else unmapped.push(section.id);
    for (const { action, node: id } of actionsOf(section)) {
      actions.push({ action, id });
      const at = inFrame(action.reference?.figma);
      if (at) ctas.push({ action, id, box: pct(at.box) });
    }
  });

  // Capas del layout, de tres fuentes (la primera gana si dos dicen la misma región):
  //   1. una región con reference.figma, por su nodo, aunque esté anidado en otra capa;
  //   2. las capas que el layout comparte con otros frames (layoutLayerKeys);
  //   3. con un solo frame no hay repetición: una capa de primer nivel cuyo nombre dice una región
  //      («Header», «Footer»…) y que no envuelve ninguna sección (nunca se roba un envoltorio de página).
  const layout = layoutOf(model, module, page);
  const regions = layout?.data?.regions ?? [];
  const keys = layout ? layoutKeys.get(layout.file) ?? new Set() : new Set();
  const byRef = regions
    .filter((r) => r.type !== 'outlet')
    .map((region) => ({ region, node: inFrame(region.reference?.figma) }))
    .filter((r) => r.node);
  const covered = (layer) => byRef.some(({ node }) => sameBox(layer.box, node.box) || (node.component && node.component === layer.component));
  const wrapsSection = (layer) => sections.some((s) => contains(layer.box, s.node.box));
  const named = (layer) => !hasKey(layer, keys) && !covered(layer) && !wrapsSection(layer) && regionFor(layer, regions, figma);
  const layoutLayers = frame.children.filter((c) => hasKey(c, keys) || covered(c) || named(c));
  const pageLayers = frame.children.filter((c) => !layoutLayers.includes(c));
  const shapes = byRef.map(({ region, node }) => ({
    name: node.name,
    region,
    node: `L:${region.id}`,
    box: pct(node.box),
    nested: !frame.children.some((c) => sameBox(c.box, node.box))
  }));
  for (const l of layoutLayers) {
    if (covered(l)) continue;
    const region = regionFor(l, regions, figma);
    if (region && shapes.some((s) => s.region === region)) continue;
    shapes.push({ name: l.name, region, node: region ? `L:${region.id}` : `L:~${l.name}`, box: pct(l.box), nested: false });
  }
  // La página es lo que queda entre las regiones: sin las anidadas en un envoltorio que toquen su borde.
  const pageBox = trimBox(union(pageLayers.map((l) => l.box)), byRef.filter(({ node }) => !frame.children.some((c) => sameBox(c.box, node.box))).map(({ node }) => node.box));
  // Lo que impide medir el layout: una región sin capa, o una sección que cita un nodo que la incluye.
  const missing = regions.filter((r) => r.type !== 'outlet' && !shapes.some((s) => s.region === r)).map((r) => r.id);
  const wraps = sections.flatMap(({ section, node }) =>
    byRef.filter((r) => !sameBox(node.box, r.node.box) && contains(node.box, r.node.box)).map((r) => ({ section: section.id, region: r.region.id }))
  );

  // Un estado modelado como sección: en una lista de secciones (la página o una pestaña) con alguna dentro del frame,
  // una cuyo nodo (conocido) está fuera. Suele ser otro frame del mismo elemento: un menú abierto, un hover.
  const states = [];
  const known = (url) => {
    const k = nodeKey(url);
    return k && k.startsWith(`${fileKey}/`) ? figma.nodes.get(k)?.box : null;
  };
  const siblings = (list) => {
    if (list.some((s) => inFrame(s.reference?.figma))) {
      for (const s of list) if (known(s.reference?.figma) && !inFrame(s.reference?.figma)) states.push(s.id);
    }
    for (const s of list) for (const tab of s.tabs ?? []) siblings(tab.sections ?? []);
  };
  siblings(data.sections ?? []);
  // Un modal que cita la pantalla con él abierto en lugar de su panel: su nodo mide como el frame de la página. La
  // puerta compararía el panel de la app con toda la pantalla.
  const screens = (data.modals ?? [])
    .filter((m) => {
      const k = nodeKey(m.reference?.figma);
      const box = k && k.startsWith(`${fileKey}/`) ? (figma.nodes.get(k) ?? figma.frames.get(k))?.box : null;
      return box && box.w >= frame.box.w * 0.95 && box.h >= frame.box.h * 0.9;
    })
    .map((m) => ({ id: m.id, kind: m.kind ?? 'modal' }));

  // Enlaces del prototipo: a qué página (o modal) llevan y con qué acción del spec casan.
  const modalFrames = new Map((data.modals ?? []).map((m) => [nodeKey(m.reference?.figma), m.id]).filter(([k]) => k));
  const links = [];
  for (const link of frame.links ?? []) {
    if (!link.box || !contains(frame.box, link.box)) continue;
    if (actions.some((a) => nodeKey(a.action.reference?.figma) === `${fileKey}/${link.id}`)) continue; // ya dibujado por su reference.figma
    const destKey = link.to ? `${fileKey}/${link.to}` : null;
    const dest = destKey ? framePages.get(destKey) ?? null : null;
    const modal = destKey ? modalFrames.get(destKey) ?? null : null;
    const match =
      (dest && actions.find((a) => navTarget(a.action) === dest)) ||
      (modal && actions.find((a) => a.action.kind === 'open' && a.action.to === modal)) ||
      (link.url && actions.find((a) => a.action.kind === 'link' && a.action.to === link.url)) ||
      null;
    links.push({ ...link, box: pct(link.box), dest, modal, match });
  }
  const drawn = new Set([...ctas.map((c) => c.id), ...links.filter((l) => l.match).map((l) => l.match.id)]);
  // Navegaciones del spec que el prototipo no dibuja: solo cuenta si el diseñador prototipó esta pantalla.
  const specOnly = frame.links?.length
    ? actions.filter((a) => navTarget(a.action) && !drawn.has(a.id)).map((a) => `${a.action.label} → ${navTarget(a.action)}`)
    : [];

  // Una capa que es una sección, o que solo envuelve secciones, ya está dicha por el spec.
  const loose = pageLayers.filter((c) => !sections.some((s) => contains(c.box, s.node.box)));
  // Capas que son de OTRO layout: el frame trae un header o un footer que el layout de la página no declara.
  const foreign = [];
  for (const [file, set] of layoutKeys) {
    if (file === layout?.file) continue;
    const other = model.layouts.find((l) => l.file === file) ?? model.modules.flatMap((m) => m.layouts).find((l) => l.file === file);
    for (const l of loose) if (hasKey(l, set)) foreign.push({ name: l.name, layout: other?.name ?? '?' });
  }

  return {
    src: `figma/${frame.image}`,
    name: frame.name,
    wrappers: frame.wrappers ?? [],
    ratio: frame.box.w / frame.box.h,
    layout: shapes,
    missing,
    wraps,
    states,
    screens,
    page: pageBox && pct(pageBox),
    sections: sections.map(({ section, node }) => ({ section, name: node.name, box: pct(node.box) })),
    loose: loose.map((l) => ({ name: l.name, box: pct(l.box) })),
    ctas,
    links,
    drawn,
    protoOnly: [...new Set(links.filter((l) => !l.match).map((l) => `${l.label} → ${linkTarget(l)}`))],
    specOnly,
    unmapped,
    foreign
  };
}

const at = (b) => `left:${b.x.toFixed(2)}%;top:${b.y.toFixed(2)}%;width:${b.w.toFixed(2)}%;height:${b.h.toFixed(2)}%`;

/** Un enlace del prototipo que el spec no declara: hotspot discontinuo, que navega si sabe a dónde. */
function renderProtoLink(link, { quiet = false } = {}) {
  const text = linkTarget(link);
  const href = link.dest ? pageHash(...link.dest.split('/')) : link.url ?? null;
  const attrs = `class="fp-l fp-l-cta fp-l-proto" style="${at(link.box)}" title="Solo en el prototipo de Figma: «${esc(link.label)}» → ${esc(text)}"`;
  // El mismo enlace repetido (seis casillas iguales) lleva su rótulo una vez: los demás se pisarían entre sí.
  const label = quiet ? '' : `<b>${esc(link.label)} → ${esc(text)} · solo en Figma</b>`;
  return href ? `<a ${attrs} href="${esc(href)}"${link.url ? ' target="_blank" rel="noopener"' : ''}>${label}</a>` : `<span ${attrs}>${label}</span>`;
}

function renderCanvas(shot, ctx) {
  const layoutName = ctx.layoutDoc?.name ?? '';
  const layoutLayer = (l) => `<div class="fp-l fp-l-layout" style="${at(l.box)}" data-node="${esc(l.node)}" title="Layout ${esc(layoutName)} · capa ${esc(l.name)}">
        <span>LAYOUT ${esc(layoutName)} · ${esc(l.region ? l.region.id : l.name)}</span></div>`;
  const layers = [
    ...shot.layout.filter((l) => !l.nested).map(layoutLayer),
    shot.page ? `<div class="fp-l fp-l-page" style="${at(shot.page)}" data-node="P"><span>PÁGINA ${esc(ctx.page)}</span></div>` : '',
    ...shot.loose.map((l) => `<div class="fp-l fp-l-layer" style="${at(l.box)}" title="Capa de Figma sin sección en el spec"><span>${esc(l.name)}</span></div>`),
    ...shot.sections.map(({ section, name, box }) => {
      const chips = actionsOf(section)
        .filter(({ node }) => !shot.drawn.has(node))
        .map(({ action, node }) => renderCta(action, node))
        .join('');
      return `<div class="fp-l fp-l-section${section.needs ? ' fp-l-need' : ''}" style="${at(box)}" data-node="S:${esc(section.id)}" title="Figma: ${esc(name)}">
        <span>SECCIÓN ${esc(section.type)} · ${esc(section.id)}${flagOf(ctx, `S:${section.id}`)}</span>${chips ? `<div class="fp-chips">${chips}</div>` : ''}</div>`;
    }),
    // Una región anidada en la capa de una sección va encima de ella.
    ...shot.layout.filter((l) => l.nested).map(layoutLayer),
    ...shot.ctas.map(({ action, id, box }) => renderCta(action, id, 'fp-l fp-l-cta', at(box))),
    ...(() => {
      const said = new Set();
      return shot.links.map((link) => {
        if (link.match) return renderCta(link.match.action, link.match.id, 'fp-l fp-l-cta', at(link.box));
        const key = `${link.label}→${linkTarget(link)}`;
        const quiet = said.has(key);
        said.add(key);
        return renderProtoLink(link, { quiet });
      });
    })()
  ];
  return `<div class="fp-shot" style="aspect-ratio:${shot.ratio.toFixed(4)}"><img src="${esc(shot.src)}" alt="Frame de Figma ${esc(shot.name)}" loading="lazy">${layers.join('')}</div>`;
}

// ── Lienzo sin Figma: maqueta de bloques ────────────────────────────────────────

function schematicSection(section, ctx) {
  const ctas = actionsOf(section).map(({ action, node }) => renderCta(action, node)).join('');
  const source = section.operation ? `<code>${esc(section.operation)}</code>` : section.needs ? `<span class="fp-need">needs: ${esc(section.needs.description)}</span>` : '';
  const nested = (section.tabs ?? [])
    .map((tab) => `<div class="fp-m-tab"><span class="fp-m-tab-label">pestaña ${esc(tab.label)}</span>${tab.sections.map((s) => schematicSection(s, ctx)).join('')}</div>`)
    .join('');
  return `<div class="fp-m fp-l-section${section.needs ? ' fp-l-need' : ''}" data-node="S:${esc(section.id)}">
    <span>SECCIÓN ${esc(section.type)} · ${esc(section.id)}${flagOf(ctx, `S:${section.id}`)}</span>
    <div class="fp-m-body">${section.title ? `<strong>${esc(section.title)}</strong>` : ''}${section.description ? `<p>${esc(section.description)}</p>` : ''}${source ? `<p>${source}</p>` : ''}${nested}${ctas ? `<div class="fp-chips">${ctas}</div>` : ''}</div>
  </div>`;
}

function renderSchematic(ctx) {
  const regions = ctx.layoutDoc?.data?.regions ?? [];
  const layoutName = ctx.layoutDoc?.name ?? '';
  const region = (r) => `<div class="fp-m fp-l-layout fp-m-${esc(r.type)}" data-node="L:${esc(r.id)}">
    <span>LAYOUT ${esc(layoutName)} · ${esc(r.id)}</span>
    <div class="fp-m-body"><div>${esc(r.type)}${r.component ? ` · <code>${esc(r.component)}</code>` : ''}${r.source === 'navigation' ? ' · navegación de los módulos' : ''}${r.collapse ? ` · ${esc(collapseText(r.collapse))}` : ''}</div>${r.description ? `<p>${esc(r.description)}</p>` : ''}${(r.actions ?? []).length ? `<div class="fp-chips">${r.actions.map((a, i) => renderCta(a.kind === 'open' ? { ...a, panel: true } : a, `R:${r.id}:${i}`)).join('')}</div>` : ''}${Object.values(r.texts ?? {}).map((text) => `<p>«${esc(text)}»</p>`).join('')}</div>
  </div>`;
  const page = `<div class="fp-m fp-l-page" data-node="P"><span>PÁGINA ${esc(ctx.page)}</span>
    <div class="fp-m-stack">${(ctx.data.sections ?? []).map((s) => schematicSection(s, ctx)).join('')}</div></div>`;
  if (!regions.some((r) => r.type === 'outlet')) return `<div class="fp-schema">${page}</div>`;
  // En el orden declarado; las sidebars van a los lados del outlet.
  const sidebars = regions.filter((r) => r.type === 'sidebar').map(region).join('');
  const rows = regions
    .filter((r) => r.type !== 'sidebar')
    .map((r) => (r.type === 'outlet' ? `<div class="fp-schema-body">${sidebars}<div class="fp-schema-main">${page}</div></div>` : region(r)))
    .join('');
  return `<div class="fp-schema">${rows}</div>`;
}

// ── Los demás frames del diseño: modales, otros anchos, pestañas y estados ──────

const EXTRA_GROUPS = [
  ['modal', 'Modales y drawers'],
  ['variant', 'La página a otros anchos'],
  ['tab', 'Secciones de otras pestañas'],
  ['state', 'Estados dibujados']
];

/** Un frame con sus piezas recuadradas, a su tamaño (o al ancho disponible, si no cabe). */
function renderExtra(extra) {
  const warn = [
    extra.src ? '' : 'Figma no devolvió este nodo: no se puede pintar ni medir.',
    extra.screen ? 'Cita la pantalla entera con el modal abierto, no su panel: la puerta lo medirá peor (CHK-FIGMA-MODAL).' : '',
    extra.missing?.length && extra.src ? `Sin nodo dentro de este frame: ${extra.missing.join(', ')}.` : ''
  ].filter(Boolean);
  const layers = extra.layers.map((l) => `<div class="fp-l fp-l-${esc(l.cls)}" style="${at(l.box)}" data-node="${esc(l.node)}"><span>${esc(l.label)}</span></div>`).join('');
  const shot = extra.src
    ? `<div class="fp-extra-box"><div class="fp-shot" style="aspect-ratio:${extra.ratio.toFixed(4)}"><img src="${esc(extra.src)}" alt="Frame de Figma ${esc(extra.name ?? extra.title)}" loading="lazy">${layers}</div></div>`
    : '';
  // En miniatura (una pantalla entera no cabe junto a las demás): el render a tamaño real se abre aparte.
  const shown = extra.src ? Math.min(extra.pixels, 400) : 320;
  return `<figure class="fp-extra" data-node="${esc(extra.node)}" data-extra="${esc(`${extra.kind}:${extra.id}`)}" style="width:min(100%,${shown + 24}px)">
    <figcaption><b>${esc(extra.title)}</b>${extra.src ? ` <span class="fp-muted">${esc(extra.pixels)} px</span>` : ''} ${extra.src ? `<a href="${esc(extra.src)}" target="_blank" rel="noopener">a tamaño real ↗</a> · ` : ''}<a href="${esc(extra.href)}" target="_blank" rel="noopener">Figma ↗</a>${extra.note ? `<br><span class="fp-muted">${esc(extra.note)}</span>` : ''}${warn.map((w) => `<br><span class="fp-warn">${esc(w)}</span>`).join('')}</figcaption>
    ${shot}
  </figure>`;
}

function renderExtras(extras) {
  return EXTRA_GROUPS.map(([kind, title]) => {
    const own = extras.filter((e) => e.kind === kind);
    return own.length ? `<section class="fp-extras-group"><h3>${esc(title)} <span class="fp-muted">${own.length}</span></h3><div class="fp-extras">${own.map(renderExtra).join('')}</div></section>` : '';
  }).join('');
}

function renderModals(ctx, drawn = new Set()) {
  // Un modal con su frame a la vista ya se enseña con él: la maqueta de bloques es para los que no lo tienen.
  const modals = (ctx.data.modals ?? []).filter((m) => !drawn.has(m.id));
  if (!modals.length) return '';
  return `<div class="fp-modals">${modals
    .map(
      (m) => `<div class="fp-m fp-l-modal" data-node="M:${esc(m.id)}"><span>MODAL ${esc(m.id)}${m.title ? ` · ${esc(m.title)}` : ''}${flagOf(ctx, `M:${m.id}`)}</span>
        <div class="fp-m-stack">${m.sections.map((s) => schematicSection(s, ctx)).join('')}</div></div>`
    )
    .join('')}</div>`;
}

// ── Jerarquía, navegación y contexto ────────────────────────────────────────────

const ISSUE_CLASS = { errors: 'text-error', warnings: 'text-warning', pending: 'text-info' };
const ISSUE_LABEL = { errors: 'error', warnings: 'aviso', pending: 'pendiente' };

const PIECE = { S: 'sección', M: 'modal' };

/** La lista de hallazgos. `at`: cada uno dice de qué pieza es (y al pasar por ella se resalta en el lienzo). */
function renderIssues(issues, { at = false } = {}) {
  if (!issues.length) return '<p class="fp-muted">Sin hallazgos de <code>feel validate</code>.</p>';
  const where = (i) => (at && i.node ? ` <span class="fp-t fp-t-${PIECE[i.node[0]]} fp-at" data-node="${esc(i.node)}">${PIECE[i.node[0]]} ${esc(i.node.slice(2))}</span>` : '');
  return `<ul class="fp-issues">${issues
    .map((i) => `<li><span class="${ISSUE_CLASS[i.bucket]}">${ISSUE_LABEL[i.bucket]}</span> <code>${esc(i.id)}</code>${where(i)} ${esc(i.message)}</li>`)
    .join('')}</ul>`;
}

/** La marca de una pieza con hallazgos: cuántos, y de qué gravedad el peor. En el lienzo, dentro de su rótulo. */
function flagOf(ctx, node) {
  const own = ctx.flags?.get(node) ?? [];
  if (!own.length) return '';
  const worst = own.some((i) => i.bucket === 'errors') ? 'errors' : own.some((i) => i.bucket === 'warnings') ? 'warnings' : 'pending';
  return ` <b class="fp-flag ${ISSUE_CLASS[worst]}" title="${esc(own.map((i) => `[${i.id}] ${i.message}`).join('\n'))}">⚠ ${own.length}</b>`;
}

/** Los hallazgos de una pieza, bajo ella en la jerarquía. */
function issuesAt(ctx, node) {
  const own = ctx.flags?.get(node) ?? [];
  return own.length ? `<details class="fp-at-list"><summary>${own.length} hallazgo(s)</summary>${renderIssues(own)}</details>` : '';
}

function renderHierarchy(ctx, shot, issues) {
  const { model, module, data } = ctx;
  const app = model.manifest.data ?? {};
  const onFrame = new Set(shot ? shot.layout.map((l) => l.node) : []);
  const sectionsOnFrame = new Set(shot ? shot.sections.map((s) => s.section.id) : []);
  const node = (kind, label, extra = '', attrs = '') => `<div class="fp-t fp-t-${kind}" ${attrs}><em>${kind === 'cta' ? 'CTA' : kind.toUpperCase()}</em> ${label}${extra}</div>`;

  const sectionTree = (sections) =>
    sections
      .map((s) => {
        const ctas = actionsOf(s).map(({ action, node: id }) => `<li>${renderCta(action, id, 'fp-t fp-t-cta')}</li>`);
        const tabs = (s.tabs ?? []).map((t) => `<li>${node('pestaña', esc(t.label))}<ul>${sectionTree(t.sections)}</ul></li>`);
        const flag = shot && !sectionsOnFrame.has(s.id) ? ' <small class="fp-muted">sin nodo</small>' : '';
        const src = s.operation ? ` <small><code>${esc(s.operation)}</code></small>` : s.needs ? ' <small class="fp-need">needs</small>' : '';
        return `<li>${node('sección', `${esc(s.type)} · <b>${esc(s.id)}</b>`, `${src}${flag}${flagOf(ctx, `S:${s.id}`)}`, `data-node="S:${esc(s.id)}"`)}${issuesAt(ctx, `S:${s.id}`)}${ctas.length || tabs.length ? `<ul>${[...tabs, ...ctas].join('')}</ul>` : ''}</li>`;
      })
      .join('');

  const regions = (ctx.layoutDoc?.data?.regions ?? [])
    .map((r) => {
      const linked = shot ? (onFrame.has(`L:${r.id}`) ? ' <small class="text-success">en el frame</small>' : r.type === 'outlet' ? '' : ' <small class="fp-muted" title="Sin capa en el frame: el clic no tiene qué resaltar. Añade a la región el enlace de su nodo (Copy link to selection).">sin capa · falta reference.figma</small>') : '';
      return `<li>${node('región', `${esc(r.type)} · <b>${esc(r.id)}</b>`, r.type === 'outlet' ? ' <small>← aquí va la página</small>' : linked, `data-node="${r.type === 'outlet' ? 'P' : `L:${esc(r.id)}`}"`)}</li>`;
    })
    .join('');
  const layoutLine = ctx.layoutDoc
    ? node('layout', `<b>${esc(ctx.layoutDoc.name)}</b>`, ` <small class="fp-muted">← ${esc(ctx.layout.source)}</small>`)
    : node('layout', ctx.layout.name === 'none' ? 'ninguno (none)' : '<span class="text-warning">sin layout</span>');
  const modals = (data.modals ?? []).map((m) => `<li>${node('modal', `<b>${esc(m.id)}</b>`, flagOf(ctx, `M:${m.id}`), `data-node="M:${esc(m.id)}"`)}${issuesAt(ctx, `M:${m.id}`)}<ul>${sectionTree(m.sections)}</ul></li>`).join('');

  return `<aside class="fp-side fp-hier">
    <h3>Jerarquía</h3>
    <ul class="fp-tree">
      <li>${node('app', named(model.name, app.app?.title))}
        <ul>
          <li>${layoutLine}${regions ? `<ul>${regions}</ul>` : ''}</li>
          <li>${node('módulo', named(module.name, module.data?.title), ` <code>${esc(module.data?.basePath ?? `/${module.name}`)}</code>`)}
            <ul><li>${node('página', named(ctx.page, data.title), ` <code>${esc(ctx.route)}</code>`, 'data-node="P"')}
              <ul>${sectionTree(data.sections ?? [])}${modals}</ul></li></ul>
          </li>
        </ul>
      </li>
    </ul>
    ${data.notes ? `<h4>Notas del diseño</h4><p class="fp-notes">${esc(data.notes)}</p>` : ''}
    <details class="fp-details"><summary>Validación (${issues.length})</summary>${renderIssues(issues, { at: true })}</details>
  </aside>`;
}

function renderAppNav(model, current) {
  return `<nav class="fp-side fp-nav">
    <a class="fp-nav-map" href="#/">← Mapa de la app</a>
    <a class="fp-nav-map" href="${PROJECT_HASH}">Proyecto</a>
    ${model.modules
      .map(
        (m) => `<div class="fp-nav-module${m.name === current.module ? ' fp-nav-current' : ''}">
          <div class="fp-nav-title"><em>MÓDULO</em> ${named(m.name, m.data?.title)}</div>
          <ul>${m.pages
            .map(
              (p) => `<li><a href="${pageHash(m.name, p.name)}" class="${m.name === current.module && p.name === current.page ? 'fp-nav-active' : ''}">
                <i class="fp-dot fp-dot-${esc(p.data?.status ?? 'draft')}"></i><span>${named(p.name, p.data?.title)}</span></a></li>`
            )
            .join('')}</ul></div>`
      )
      .join('')}
  </nav>`;
}

function renderContextBar(ctx, shot) {
  const app = ctx.model.manifest.data ?? {};
  const id = `${ctx.module.name}/${ctx.page}`;
  const code = (ctx.plans ?? []).filter((p) => p.pages?.[id]?.view).map((p) => `<span><em>código</em> <code>${esc(`${p.project}/${p.pages[id].view}`)}</code></span>`).join('');
  return `<div class="fp-context">
    <div class="fp-crumbs">
      <a href="#/">${named(ctx.model.name, app.app?.title)}</a>
      <span class="fp-sep">›</span><span class="fp-crumb fp-crumb-module"><em>MÓDULO</em> ${named(ctx.module.name, ctx.module.data?.title)}</span>
      <span class="fp-sep">›</span><span class="fp-crumb fp-crumb-page"><em>PÁGINA</em> ${named(ctx.page, ctx.data.title)}</span>
      ${statusBadge(ctx.data.status)}
    </div>
    <div class="fp-facts">
      <span><em>ruta</em> <code>${esc(ctx.route)}</code></span>
      <span class="fp-fact-layout"><em>layout</em> ${ctx.layoutDoc ? `${esc(ctx.layoutDoc.name)} <small>← ${esc(ctx.layout.source)}</small>` : esc(ctx.layout.name ?? '—')}</span>
      ${ctx.data.access ? `<span><em>acceso</em> ${esc(ctx.data.access)}</span>` : ''}
      <span><em>diseño</em> ${shot ? `frame «${esc(shot.name)}»${shot.wrappers.length ? ` <small>(dentro de ${esc(shot.wrappers.map((w) => `«${w}»`).join(' › '))})</small>` : ''}` : 'maqueta del spec'}${ctx.data.reference?.figma ? ` · <a class="link" href="${esc(ctx.data.reference.figma)}" target="_blank" rel="noopener">abrir en Figma ↗</a>` : ''}</span>
      ${code}
    </div>
  </div>`;
}

function renderPage(model, module, page, { issuesFor, shots, imageUrl, blueprint, plans, approval, figma = null }) {
  const data = page.data;
  const hash = pageHash(module.name, page.name);
  if (!data) {
    return `<article class="fp-view" data-route="${hash}" hidden><div class="fp-pad"><h2>${esc(module.name)}/${esc(page.name)}</h2><p class="text-error">${esc(page.error)}</p></div></article>`;
  }
  const ctx = {
    model,
    module,
    plans,
    page: page.name,
    data,
    route: fullRoute(module.data?.basePath, data.route),
    layout: effectiveLayout(data, module.data ?? {}, model.manifest.data ?? {}),
    layoutDoc: layoutOf(model, module, page)
  };
  // Cada hallazgo, en su pieza: en el lienzo, en la jerarquía y en la lista de la página.
  const found = placeIssues(issuesFor(page.file), data);
  ctx.flags = found.byNode;
  const shot = shots.get(page.file);
  const extras = extraShots(data, ctx.layoutDoc?.data, figma);
  const image = shot ? null : imageUrl(page.file, data.reference?.image);
  const canvas = shot ? renderCanvas(shot, ctx) : renderSchematic(ctx);
  const foreign = shot?.foreign.length
    ? `<p class="fp-gaps fp-warn">El frame trae capas del layout <b>${esc([...new Set(shot.foreign.map((f) => f.layout))].join(', '))}</b> (${esc(shot.foreign.map((f) => f.name).join(', '))}), pero esta página usa <b>${esc(ctx.layoutDoc?.name ?? 'ninguno')}</b>: ¿falta declararlas en su layout?</p>`
    : '';
  const gaps = shot && (shot.unmapped.length || shot.loose.length)
    ? `<p class="fp-gaps">${shot.unmapped.length ? `Secciones sin nodo en el frame: <b>${esc(shot.unmapped.join(', '))}</b>. ` : ''}${
        shot.loose.length ? `Capas de página sin sección: ${esc(shot.loose.map((l) => l.name).join(', '))}.` : ''
      }</p>`
    : '';
  const layoutGaps = shot && (shot.missing.length || shot.wraps.length)
    ? `<p class="fp-gaps fp-warn">${shot.missing.length ? `Regiones del layout sin capa en el frame: <b>${esc(shot.missing.join(', '))}</b> (añade su <code>reference.figma</code>). ` : ''}${
        shot.wraps.length ? `Secciones que citan un nodo que incluye una región del layout: <b>${esc(shot.wraps.map((w) => `${w.section} ⊃ ${w.region}`).join(', '))}</b> (cita el nodo interior de la sección).` : ''
      }</p>`
    : '';
  const proto = shot && (shot.protoOnly.length || shot.specOnly.length)
    ? `<p class="fp-gaps fp-warn">${shot.protoOnly.length ? `El prototipo de Figma enlaza y el spec no lo declara: <b>${esc(shot.protoOnly.join(' · '))}</b>. ` : ''}${
        shot.specOnly.length ? `El spec navega y el prototipo no lo enlaza: <b>${esc(shot.specOnly.join(' · '))}</b>.` : ''
      }</p>`
    : '';

  return `<article class="fp-view" data-route="${hash}" hidden>
    <div class="fp-shell">
      ${renderAppNav(model, { module: module.name, page: page.name })}
      <main class="fp-main">
        ${renderContextBar(ctx, shot)}
        <div class="fp-canvas">${canvas}</div>
        ${foreign}${layoutGaps}${proto}${gaps}
        ${image ? `<details class="fp-canvas fp-ref"><summary>Captura de referencia</summary><img src="${esc(image)}" alt="Captura de referencia de ${esc(ctx.page)}" loading="lazy"></details>` : ''}
        ${renderExtras(extras)}
        ${renderModals(ctx, new Set(extras.filter((e) => e.kind === 'modal' && e.src && e.width === null).map((e) => e.id)))}
        ${renderPageDecisions(blueprint, plans, `${module.name}/${page.name}`, approval)}
      </main>
      ${renderHierarchy(ctx, shot, found.issues)}
    </div>
  </article>`;
}

// ── Mapa ───────────────────────────────────────────────────────────────────────

/** Los archivos de Figma de la app (el diseño puede llegar por entregas) y cuántas páginas sale de cada uno. */
function renderDesignFiles(model, app) {
  const files = designFiles(app);
  if (!files.length) return '';
  const pages = model.modules.flatMap((m) => m.pages);
  const count = (fileKey) => pages.filter((p) => parseFigmaUrl(p.data?.reference?.figma).fileKey === fileKey).length;
  return `<p class="fp-files"><em class="fp-kind">FIGMA</em> ${files
    .map((f) => `<a class="link" href="${esc(f.figma)}" target="_blank" rel="noopener">${esc(f.scope ?? f.fileKey)} ↗</a> <span class="fp-muted">(${count(f.fileKey)} página(s))</span>`)
    .join(' · ')}</p>`;
}

const MOVES = { fade: 'aparece', slide: 'aparece subiendo' };

/** Qué se mueve en la app y por qué (D19), con una muestra de cada efecto a la duración del nivel elegido. */
function renderMotion(model) {
  const motion = model.manifest.data?.motion;
  if (!motion) return '';
  const head = `<em class="fp-kind">MOVIMIENTO</em> <b>${esc(motion.level)}</b>`;
  const timing = MOTION_TIMING[motion.level];
  if (!timing) return `<p class="fp-motion">${head} · no se añade ninguno${motion.why ? `: ${esc(motion.why)}` : ''}</p>`;
  const sample = (effect) =>
    MOVES[effect]
      ? `<button type="button" class="btn btn-xs" data-move="${effect}" aria-label="Reproducir: ${MOVES[effect]}">▶</button> <span class="fp-move">${MOVES[effect]}</span>`
      : 'sin animar';
  const rows = [['Al navegar', motion.navigation ?? NAVIGATION_EFFECT[motion.level], motion.why]];
  const shared = [];
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      const link = `<a class="link" href="${pageHash(module.name, page.name)}">${esc(module.name)}/${esc(page.name)}</a>`;
      if (page.data.motion) rows.push([`${link} al entrar`, page.data.motion.enter, page.data.motion.why]);
      for (const s of motionSections(page.data)) {
        if (s.enter) rows.push([`${link} · ${esc(s.id)} cuando aparece`, s.enter, s.why]);
        if (s.shared) shared.push([`${link} · ${esc(s.id)}`, `continúa en la página que también tiene «${esc(s.shared)}»`, s.why]);
      }
    }
  }
  const row = (where, what, why) => `<tr><td>${where}</td><td>${what}</td><td>${why ? esc(why) : '<span class="fp-warn">sin motivo</span>'}</td></tr>`;
  return `<details class="fp-motion" open style="--fp-enter:${timing.enter}ms;--fp-distance:${timing.distance}rem"><summary>${head} <span class="fp-muted">entrar ${timing.enter} ms · salir ${timing.exit} ms</span></summary>
    <table class="table table-sm"><thead><tr><th>Dónde</th><th>Qué hace</th><th>Por qué</th></tr></thead><tbody>${rows.map(([a, b, c]) => row(a, sample(b), c)).join('')}${shared.map((r) => row(...r)).join('')}</tbody></table>
    <p class="fp-muted">Quien pide a su sistema menos movimiento no ve ninguno.</p></details>`;
}

function renderMap(model, { issuesFor, report, shots, plans }) {
  const app = model.manifest.data ?? {};
  const pages = model.modules.flatMap((m) => m.pages);
  const count = (status) => pages.filter((p) => (p.data?.status ?? 'draft') === status).length;
  const ready = count('ready');
  const percent = pages.length ? Math.round((ready / pages.length) * 100) : 0;
  const needs = pages.reduce((n, p) => n + (p.data ? pageData(p.data).needs.length : 0), 0);
  const home = app.routing?.home;

  const modules = model.modules
    .map((module) => {
      const rows = module.pages
        .map((page) => {
          const info = page.data ? pageData(page.data) : { operations: [], needs: [], links: [] };
          const issues = issuesFor(page.file);
          const errors = issues.filter((i) => i.bucket === 'errors').length;
          const ref = `${module.name}/${page.name}`;
          const shot = shots.get(page.file);
          const layout = page.data ? layoutOf(model, module, page) : null;
          return `<li class="list-row fp-map-row${shot ? ' fp-map-row-thumb' : ''}">
            ${shot ? `<a href="${pageHash(module.name, page.name)}"><img class="fp-map-thumb" src="${esc(shot.src)}" alt="" loading="lazy"></a>` : ''}
            <div>
              <a class="link link-hover font-semibold" href="${pageHash(module.name, page.name)}">${named(page.name, page.data?.title)}</a>
              ${ref === home ? ' <span class="badge badge-xs badge-primary">home</span>' : ''}
              <div class="text-xs fp-muted"><code>${esc(fullRoute(module.data?.basePath, page.data?.route))}</code>${layout ? ` · layout ${esc(layout.name)}` : ''}${
                info.links.length ? ` · → ${info.links.map((l) => `<a class="link" href="${pageHash(...l.split('/'))}">${esc(l)}</a>`).join(', ')}` : ''
              }</div>
            </div>
            <div class="fp-map-flags">
              ${info.needs.length ? `<span class="badge badge-sm badge-warning badge-soft" title="Demandas de datos sin contrato">${info.needs.length} needs</span>` : ''}
              ${errors ? `<span class="badge badge-sm badge-error badge-soft">${errors} error(es)</span>` : ''}
              ${page.data?.reference?.image || page.data?.reference?.figma ? '' : '<span class="badge badge-sm badge-soft">sin referencia</span>'}
              ${page.data ? statusBadge(page.data.status) : '<span class="badge badge-sm badge-error">ilegible</span>'}
            </div>
          </li>`;
        })
        .join('');
      return `<div class="card bg-base-100 card-border"><div class="card-body">
        <h2 class="card-title"><em class="fp-kind">MÓDULO</em> ${named(module.name, module.data?.title)} <code class="text-sm fp-muted" title="Su ruta en la app (basePath)">${esc(module.data?.basePath ?? `/${module.name}`)}</code></h2>
        ${moduleFolders(plans, module.name).map((folder) => `<p class="text-xs fp-muted">carpeta <code>${esc(folder)}/</code></p>`).join('')}
        ${module.data?.description ? `<p class="fp-muted">${esc(module.data.description)}</p>` : ''}
        <ul class="list">${rows || '<li class="fp-muted">Sin páginas.</li>'}</ul></div></div>`;
    })
    .join('');

  return `<article class="fp-view" data-route="#/" hidden><div class="fp-pad fp-map">
    <div class="fp-map-head">
      <div>
        <h1 class="text-3xl font-bold">${esc(app.app?.title ?? model.name)}</h1>
        <p class="fp-muted">${esc(model.name)} · DSL feel ${esc(app.feel ?? '?')}${app.app?.version ? ` · v${esc(app.app.version)}` : ''}</p>
        ${renderDesignFiles(model, app)}
        <p><a class="btn btn-sm btn-primary" href="${PROJECT_HASH}">Cómo quedará el proyecto →</a></p>
      </div>
      <div class="stats bg-base-100 card-border">
        <div class="stat"><div class="stat-title">Listas</div><div class="stat-value">${percent} %</div><div class="stat-desc">${ready} de ${pages.length} página(s) ready</div></div>
        <div class="stat"><div class="stat-title">En revisión / borrador</div><div class="stat-value">${count('review')} / ${count('draft')}</div></div>
        <div class="stat"><div class="stat-title">Needs abiertas</div><div class="stat-value ${needs ? 'text-warning' : ''}">${needs}</div><div class="stat-desc">esperan contrato</div></div>
        <div class="stat"><div class="stat-title">Validación</div><div class="stat-value ${report.errors.length ? 'text-error' : ''}">${report.errors.length}</div><div class="stat-desc">${report.warnings.length} aviso(s) · ${report.pending.length} pendiente(s)</div></div>
      </div>
    </div>
    <progress class="progress progress-success w-full" value="${percent}" max="100"></progress>
    ${renderMotion(model)}
    <div class="fp-modules">${modules || '<p class="fp-muted">La app aún no tiene módulos.</p>'}</div>
  </div></article>`;
}

// ── Documento ──────────────────────────────────────────────────────────────────

const LAYERS = [
  ['layout', 'Layout'],
  ['page', 'Página'],
  ['section', 'Secciones'],
  ['cta', 'CTA'],
  ['layer', 'Sin sección']
];

// feel.css trae los componentes, no las utilidades de Tailwind: las pocas que usa el preview van aquí.
const SHELL_CSS = `
:root{color-scheme:light dark;--c-layout:#8b5cf6;--c-page:#16a34a;--c-section:#2563eb;--c-need:#f59e0b;--c-cta:#e11d48;--c-layer:#71717a;--c-modal:#0891b2}
.text-3xl{font-size:1.875rem;line-height:2.25rem}.text-sm{font-size:.875rem}.text-xs{font-size:.75rem}.font-bold{font-weight:700}.font-semibold{font-weight:600}.w-full{width:100%}.w-auto{width:auto}
body{margin:0;min-height:100vh;background:var(--color-base-200,#f4f4f5);color:var(--color-base-content,#1f2937);font-family:system-ui,sans-serif}
code{font-family:ui-monospace,monospace;font-size:.85em}
em{font-style:normal}
.fp-top{position:sticky;top:0;z-index:30;display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;padding:.5rem 1rem;background:var(--color-base-300,#e4e4e7)}
.fp-top .fp-brand{font-weight:700;margin-right:auto}
.fp-legend{display:flex;flex-wrap:wrap;gap:.25rem .75rem;font-size:.8rem}
.fp-legend label{display:flex;gap:.3rem;align-items:center;cursor:pointer}
.fp-legend i{width:.8rem;height:.8rem;border-radius:.2rem;border:2px solid var(--c)}
.fp-pad{padding:1rem}
.fp-muted{opacity:.65}
.fp-map{max-width:72rem;margin:0 auto;display:grid;gap:1rem}
.fp-map-head{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;justify-content:space-between}
.fp-map-head .stats{overflow-x:auto;max-width:100%}
.fp-modules{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,26rem),1fr))}
.fp-map-row{grid-template-columns:1fr auto}
.fp-map-row-thumb{grid-template-columns:auto 1fr auto}
.fp-map-thumb{width:4.5rem;height:3rem;object-fit:cover;object-position:top;border-radius:.375rem;border:1px solid var(--color-base-300,#ddd)}
.fp-map-flags{display:flex;flex-wrap:wrap;gap:.25rem;align-items:center;justify-content:end}
.fp-files{margin:.25rem 0 0;font-size:.85rem}
.fp-apps{display:flex;gap:.35rem;align-items:center}
.fp-app-card{overflow:hidden;transition:box-shadow .15s}
.fp-app-card:hover{box-shadow:0 4px 14px rgb(0 0 0/.15)}
.fp-app-thumb{width:100%;height:11rem;object-fit:cover;object-position:top;display:block}
.fp-app-nothumb{display:grid;place-items:center;background:var(--color-base-200,#eee)}
.fp-kind{font:700 .65rem/1 ui-monospace,monospace;letter-spacing:.06em;opacity:.55}
.fp-shell{display:grid;grid-template-columns:13rem minmax(0,1fr) 21rem;gap:1rem;padding:1rem;align-items:start}
.fp-side{position:sticky;top:3.75rem;max-height:calc(100vh - 4.75rem);overflow:auto;background:var(--color-base-100,#fff);border-radius:.75rem;box-shadow:0 1px 3px rgb(0 0 0/.12);padding:.75rem;font-size:.85rem}
.fp-nav-map{display:block;font-weight:600;margin-bottom:.5rem}
.fp-nav-module{padding:.4rem .25rem;border-radius:.5rem}
.fp-nav-current{background:var(--color-base-200,#f4f4f5)}
.fp-nav-title{font-weight:600}
.fp-name{font-family:ui-monospace,monospace;font-size:.95em;overflow-wrap:anywhere}
.fp-title{font-weight:400;opacity:.7}
.fp-nav-active .fp-title{opacity:.9}
.fp-nav-title em,.fp-crumb em,.fp-t em,.fp-facts em{font:700 .62rem/1 ui-monospace,monospace;letter-spacing:.06em;opacity:.6;margin-right:.15rem}
.fp-nav ul{list-style:none;margin:.25rem 0 0;padding:0 0 0 .5rem;display:grid;gap:.1rem}
.fp-nav a{display:flex;gap:.4rem;align-items:center;padding:.15rem .35rem;border-radius:.35rem}
.fp-nav a:hover{background:var(--color-base-200,#eee)}
.fp-nav-active{background:var(--c-page)!important;color:#fff}
.fp-dot{width:.5rem;height:.5rem;border-radius:50%;background:#a1a1aa;flex:none}
.fp-dot-ready{background:#16a34a}.fp-dot-review{background:#f59e0b}
.fp-main{min-width:0;display:grid;gap:.75rem}
.fp-context{background:var(--color-base-100,#fff);border-radius:.75rem;box-shadow:0 1px 3px rgb(0 0 0/.12);padding:.6rem .9rem;display:grid;gap:.35rem}
.fp-crumbs{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;font-size:1rem}
.fp-sep{opacity:.4}
.fp-crumb{padding:.1rem .45rem;border-radius:.35rem;border:1.5px solid var(--c)}
.fp-crumb-module{--c:var(--c-layer)}
.fp-crumb-page{--c:var(--c-page);font-weight:700}
.fp-facts{display:flex;flex-wrap:wrap;gap:.25rem 1rem;font-size:.8rem}
.fp-fact-layout{color:var(--c-layout)}
.fp-canvas{background:var(--color-base-100,#fff);border-radius:.75rem;box-shadow:0 1px 3px rgb(0 0 0/.12);padding:1.25rem .75rem .75rem;overflow:hidden}
.fp-ref summary{cursor:pointer;font-weight:600}
.fp-ref img{display:block;width:100%;height:auto;margin-top:.5rem}
.fp-warn{color:var(--c-need);opacity:1!important;font-weight:600}
.fp-gaps{font-size:.8rem;opacity:.75;margin:0}
.fp-shot{position:relative;width:100%}
.fp-extras-group{margin-top:1rem}.fp-extras-group>h3{font-weight:700;margin:0 0 .5rem}
.fp-extras{display:flex;flex-wrap:wrap;gap:1rem;align-items:flex-start}
.fp-extra{flex:none;margin:0;background:var(--color-base-100,#fff);border-radius:.75rem;box-shadow:0 1px 3px rgb(0 0 0/.12);padding:.75rem .75rem 1rem;overflow:hidden}
.fp-extra figcaption{font-size:.8rem;line-height:1.4;margin-bottom:.5rem}
.fp-extra-box{max-height:34rem;overflow:auto;padding-top:1.1rem;border:1px solid var(--color-base-300,#ddd);border-radius:.4rem}
.fp-shot img{position:absolute;inset:0;width:100%;height:100%}
.fp-l{--c:var(--c-section)}
.fp-l-layout{--c:var(--c-layout)}.fp-l-page{--c:var(--c-page)}.fp-l-need{--c:var(--c-need)}.fp-l-cta{--c:var(--c-cta)}.fp-l-layer{--c:var(--c-layer)}.fp-l-modal{--c:var(--c-modal)}
.fp-shot .fp-l{position:absolute;border:2px solid var(--c);background:color-mix(in oklab,var(--c) 7%,transparent);border-radius:3px}
.fp-shot .fp-l-layout{background:color-mix(in oklab,var(--c) 14%,transparent)}
.fp-shot .fp-l-page{border-width:3px;background:none;pointer-events:none}
.fp-shot .fp-l-layer{border-style:dashed;background:none}
.fp-l>span,.fp-m>span{font:700 .66rem/1.5 ui-monospace,monospace;padding:0 .4rem;background:var(--c);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;border-radius:.2rem .2rem 0 0}
.fp-shot .fp-l>span{position:absolute;left:-2px;bottom:100%}
.fp-shot .fp-l-page>span{left:auto;right:-3px}
.fp-shot .fp-l-layout>span{bottom:auto;top:0;border-radius:0 0 .2rem 0}
.fp-l-need>span{color:#000}
.fp-shot .fp-l-cta{display:block;border:2.5px solid var(--c);background:color-mix(in oklab,var(--c) 18%,transparent);border-radius:.4rem;font-size:0;z-index:2;animation:fp-pulse 2.4s ease-in-out infinite}
.fp-shot .fp-l-cta b{position:absolute;left:0;top:100%;font:700 .66rem/1.5 ui-monospace,monospace;white-space:nowrap;background:var(--c);color:#fff;padding:0 .4rem;border-radius:0 0 .2rem .2rem}
.fp-shot .fp-l-proto{border-style:dashed;animation:none;background:color-mix(in oklab,var(--c) 8%,transparent)}
.fp-shot .fp-l-proto b{opacity:.85}
@keyframes fp-pulse{50%{box-shadow:0 0 0 5px color-mix(in oklab,var(--c-cta) 30%,transparent)}}
.fp-move{display:inline-block}
.fp-move-fade{animation:fp-fade var(--fp-enter) cubic-bezier(0,0,.2,1)}
.fp-move-slide{animation:fp-slide var(--fp-enter) cubic-bezier(0,0,.2,1)}
@keyframes fp-fade{from{opacity:0}}
@keyframes fp-slide{from{opacity:0;transform:translateY(var(--fp-distance))}}
.fp-chips{display:flex;flex-wrap:wrap;gap:.3rem}
.fp-shot .fp-chips{position:absolute;right:.3rem;bottom:.3rem;justify-content:end;max-width:95%}
.fp-cta{display:inline-flex;gap:.3rem;align-items:center;font-size:.72rem;padding:.15rem .55rem;border-radius:999px;border:1.5px solid var(--c-cta);background:var(--color-base-100,#fff);color:var(--c-cta)}
.fp-cta b{font-weight:700}
a.fp-cta:hover{background:var(--c-cta);color:#fff}
.fp-schema{display:grid;gap:.6rem}
.fp-schema-body{display:flex;gap:.6rem;align-items:stretch}
.fp-schema-body>.fp-m-sidebar{width:11rem;flex:none}
.fp-schema-main{flex:1;min-width:0;display:grid;gap:.6rem}
.fp-m{border:2px solid var(--c);border-radius:.4rem;background:color-mix(in oklab,var(--c) 6%,transparent);display:flex;flex-direction:column;align-items:flex-start;min-width:0}
.fp-m-body{padding:.5rem .7rem;display:grid;gap:.35rem;width:100%;font-size:.85rem}
.fp-m-body p{margin:0;opacity:.8}
.fp-m-stack{display:grid;gap:.6rem;padding:.6rem;width:100%}
.fp-l-page.fp-m{border-width:3px}
.fp-m-tab{border:1px dashed var(--c-section);border-radius:.35rem;padding:.4rem;display:grid;gap:.4rem}
.fp-m-tab-label{font:600 .7rem ui-monospace,monospace;opacity:.7}
.fp-modals{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))}
.fp-need{color:var(--c-need)}
.fp-hier h3{font-weight:700;margin:0 0 .5rem}
.fp-hier h4{margin:.75rem 0 .25rem;font-weight:600;font-size:.75rem;text-transform:uppercase;letter-spacing:.04em;opacity:.7}
.fp-tree,.fp-tree ul{list-style:none;margin:0;padding:0}
.fp-tree ul{padding-left:.9rem;border-left:1px solid var(--color-base-300,#ddd);margin-left:.35rem}
.fp-tree li{margin:.2rem 0}
.fp-t{display:inline-block;padding:.1rem .4rem;border-radius:.3rem;border-left:3px solid var(--c,#a1a1aa);cursor:default}
.fp-t[data-node]{cursor:pointer}
.fp-t-layout,.fp-t-región{--c:var(--c-layout)}.fp-t-página{--c:var(--c-page)}.fp-t-sección{--c:var(--c-section)}.fp-t-modal{--c:var(--c-modal)}.fp-t-app,.fp-t-módulo{--c:var(--c-layer)}
a.fp-t-cta,span.fp-t-cta{--c:var(--c-cta);color:var(--c-cta);font-size:.8rem}
a.fp-t-cta:hover{text-decoration:underline}
.fp-notes{white-space:pre-line;opacity:.85;margin:0}
.fp-details{margin-top:.75rem}
.fp-details summary{cursor:pointer;font-weight:600}
.fp-issues{list-style:none;padding:0;display:grid;gap:.3rem}
.fp-issues li{overflow-wrap:anywhere}
.fp-flag{font-weight:700;cursor:help;white-space:nowrap}
.fp-at{font-size:.75rem;padding:0 .3rem}
.fp-at-list{margin:.15rem 0 .25rem .45rem;font-size:.8rem}
.fp-at-list summary{cursor:pointer;color:var(--c-need)}
${PROJECT_CSS}
.fp-hl{outline:3px solid var(--c-cta)!important;outline-offset:2px}
${LAYERS.map(([k]) => `body.fp-hide-${k} .fp-l-${k}${k === 'section' ? ',body.fp-hide-section .fp-l-need' : ''}{display:none!important}`).join('\n')}
@media (max-width:1200px){.fp-shell{grid-template-columns:minmax(0,1fr) 19rem}.fp-nav{display:none}}
@media (max-width:860px){.fp-shell{grid-template-columns:1fr}.fp-side{position:static;max-height:none}.fp-schema-body{flex-direction:column}.fp-schema-body>.fp-m-sidebar{width:auto}}
`;

const SHELL_JS = `
const views = [...document.querySelectorAll('.fp-view')];
let current = null;
function show() {
  const hash = location.hash && location.hash !== '#' ? location.hash : '#/';
  current = views.find((v) => v.dataset.route === hash) ?? views.find((v) => v.dataset.route === '#/');
  for (const v of views) v.hidden = v !== current;
  scrollTo(0, 0);
}
addEventListener('hashchange', show);
show();
// Un elemento del lienzo o del árbol resalta sus pares (mismo data-node) en la vista actual.
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-node]');
  if (!el || !current || e.target.closest('a[href]')) return;
  const keys = [el.dataset.node, el.dataset.also].filter(Boolean);
  const peers = [...current.querySelectorAll('[data-node]')].filter((p) => keys.includes(p.dataset.node) && p !== el);
  for (const p of [el, ...peers]) { p.classList.remove('fp-hl'); void p.offsetWidth; p.classList.add('fp-hl'); setTimeout(() => p.classList.remove('fp-hl'), 1600); }
  const target = peers.find((p) => p.closest('.fp-canvas, .fp-modals')) ?? peers[0];
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
for (const button of document.querySelectorAll('[data-move]')) {
  const name = 'fp-move-' + button.dataset.move;
  button.addEventListener('click', () => { const text = button.nextElementSibling; text.classList.remove(name); void text.offsetWidth; text.classList.add(name); });
}
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
for (const box of document.querySelectorAll('[data-layer]')) {
  const key = 'feel-preview-layer-' + box.dataset.layer;
  box.checked = store.get(key) !== '0';
  const apply = () => document.body.classList.toggle('fp-hide-' + box.dataset.layer, !box.checked);
  apply();
  box.addEventListener('change', () => { store.set(key, box.checked ? '1' : '0'); apply(); });
}
const theme = document.querySelector('#fp-theme');
theme.value = store.get('feel-preview-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? theme.dataset.dark : theme.dataset.light);
document.documentElement.dataset.theme = theme.value;
theme.addEventListener('change', () => { store.set('feel-preview-theme', theme.value); document.documentElement.dataset.theme = theme.value; });
`;

/** Selector de app, si el workspace tiene más de una con preview: specs/<app>/.preview/ son hermanas. */
function renderAppSwitcher(apps) {
  if (!apps || (!apps.others.length && !apps.project)) return '';
  const options = [
    ...(apps.project ? [['../../.preview/index.html', 'Todas las apps']] : []),
    [`../../${apps.current}/.preview/index.html`, apps.current],
    ...apps.others.map((name) => [`../../${name}/.preview/index.html`, name])
  ];
  return `<label class="fp-apps text-sm"><em class="fp-kind">APP</em>
    <select class="select select-sm w-auto" aria-label="App" onchange="location.href = this.value">
      ${options.map(([href, label]) => `<option value="${esc(href)}"${label === apps.current ? ' selected' : ''}>${esc(label)}</option>`).join('')}
    </select></label>`;
}

/** Lo que el índice del proyecto cuenta de una app. */
export function appSummary(model, { report = { errors: [] }, thumb = null } = {}) {
  const app = model.manifest.data ?? {};
  const pages = model.modules.flatMap((m) => m.pages);
  const count = (status) => pages.filter((p) => (p.data?.status ?? 'draft') === status).length;
  return {
    name: model.name,
    title: app.app?.title ?? model.name,
    description: app.app?.description || '',
    modules: model.modules.length,
    pages: pages.length,
    ready: count('ready'),
    needs: pages.reduce((n, p) => n + (p.data ? pageData(p.data).needs.length : 0), 0),
    errors: report.errors.length,
    thumb,
    href: `../${model.name}/.preview/index.html`
  };
}

/** El índice del proyecto (specs/.preview/index.html): una tarjeta por app, con su avance. */
export function renderProjectIndex(summaries, { stylesheets = [], generatedAt = new Date() } = {}) {
  const cards = summaries
    .map((s) => {
      const percent = s.pages ? Math.round((s.ready / s.pages) * 100) : 0;
      return `<a class="card bg-base-100 card-border fp-app-card" href="${esc(s.href)}">
        ${s.thumb ? `<figure><img class="fp-app-thumb" src="${esc(s.thumb)}" alt="" loading="lazy"></figure>` : '<figure class="fp-app-thumb fp-app-nothumb"><em class="fp-kind">sin frame de Figma</em></figure>'}
        <div class="card-body">
          <h2 class="card-title"><em class="fp-kind">APP</em> ${esc(s.title)} <code class="text-sm fp-muted">${esc(s.name)}</code></h2>
          ${s.description ? `<p class="fp-muted">${esc(s.description)}</p>` : ''}
          <p class="text-sm">${s.modules} módulo(s) · ${s.pages} página(s) · <b>${percent} %</b> ready${s.needs ? ` · <span class="text-warning">${s.needs} needs</span>` : ''}${s.errors ? ` · <span class="text-error">${s.errors} error(es)</span>` : ''}</p>
          <progress class="progress progress-success w-full" value="${percent}" max="100"></progress>
        </div></a>`;
    })
    .join('');
  return `<!doctype html>
<html lang="es" data-theme="feel-light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Apps del proyecto · feel preview</title>
${stylesheets.map((href) => `<link rel="stylesheet" href="${esc(href)}">`).join('\n')}
<style>${SHELL_CSS}</style>
</head>
<body>
<nav class="fp-top">
  <span class="fp-brand">feel preview · ${summaries.length} app(s)</span>
  <span class="text-xs fp-muted">generado ${esc(generatedAt.toLocaleString('es'))}</span>
  <select id="fp-theme" class="select select-sm w-auto" aria-label="Tema" data-light="feel-light" data-dark="feel-dark">
    ${['feel-light', 'feel-dark', 'light', 'dark'].map((t) => `<option>${t}</option>`).join('')}
  </select>
</nav>
<div class="fp-pad fp-map"><div class="fp-modules">${cards}</div></div>
<script>${SHELL_JS}</script>
</body>
</html>
`;
}

/** El lienzo de cada página con frame de Figma: Map<archivo de la página, pageShot>. */
export function pageShots(model, figma) {
  const shots = new Map();
  if (!figma) return shots;
  const layoutKeys = layoutLayerKeys(model, figma);
  // Frame de Figma → página, para saber a qué página lleva cada enlace del prototipo.
  const framePages = new Map();
  for (const module of model.modules) {
    for (const page of module.pages) {
      const key = nodeKey(page.data?.reference?.figma);
      if (key) framePages.set(key, `${module.name}/${page.name}`);
    }
  }
  for (const module of model.modules) {
    for (const page of module.pages) {
      const shot = page.data ? pageShot(model, module, page, figma, { layoutKeys, framePages }) : null;
      if (shot) shots.set(page.file, shot);
    }
  }
  return shots;
}

/**
 * CHK-FIGMA-REGION: lo que impide ver y medir el layout sobre los frames. Una región (no outlet) que no tiene
 * capa en el frame de ninguna de sus páginas (el clic en el preview no resalta nada y la puerta de fidelidad no
 * la mide), y una sección que cita un nodo que incluye una región (su ancla mediría también la región). Y
 * CHK-FIGMA-STATE: una sección cuyo nodo queda fuera del frame junto a hermanas que están dentro (un estado). Y
 * CHK-FIGMA-MODAL: un modal cuyo nodo mide como la pantalla (la página con él abierto, no su panel).
 * @returns [{ id, file, message }] con el archivo absoluto del layout o de la página
 */
export function figmaLayoutIssues(model, figma, shots = pageShots(model, figma)) {
  const issues = [];
  const byLayout = new Map();
  for (const module of model.modules) {
    for (const page of module.pages) {
      const shot = shots.get(page.file);
      if (!shot) continue;
      const layout = layoutOf(model, module, page);
      if (layout) {
        const entry = byLayout.get(layout.file) ?? byLayout.set(layout.file, { layout, missing: null }).get(layout.file);
        entry.missing = entry.missing ? entry.missing.filter((id) => shot.missing.includes(id)) : [...shot.missing];
      }
      for (const { section, region } of shot.wraps) {
        issues.push({
          id: 'CHK-FIGMA-REGION',
          file: page.file,
          message: `sections.${section}: su reference.figma es un nodo que incluye la región ${region} del layout; cita el nodo interior de la sección`
        });
      }
    }
  }
  for (const module of model.modules) {
    for (const page of module.pages) {
      for (const modal of shots.get(page.file)?.screens ?? []) {
        issues.push({
          id: 'CHK-FIGMA-MODAL',
          file: page.file,
          message: `modals.${modal.id}: su reference.figma mide como la pantalla entera: es la página con el ${modal.kind} abierto, no el ${modal.kind}. Cita el nodo del panel (selecciónalo dentro de esa pantalla → Copy link to selection) y deja la pantalla en reference.notes`
        });
      }
      for (const section of shots.get(page.file)?.states ?? []) {
        issues.push({
          id: 'CHK-FIGMA-STATE',
          file: page.file,
          message: `sections.${section}: su reference.figma está fuera del frame de la página y sus secciones hermanas, dentro. Si es un estado de otra sección (un menú abierto, un hover, un acordeón desplegado), no es una sección: decláralo en reference.states de la sección que lo contiene (su nodo y los pasos que llevan a él) y la puerta de fidelidad lo medirá`
        });
      }
    }
  }
  for (const [file, { layout, missing }] of byLayout) {
    for (const id of missing) {
      issues.push({
        id: 'CHK-FIGMA-REGION',
        file,
        message: `la región ${id} del layout ${layout.name} no tiene capa en el frame de sus páginas: añade su reference.figma (Copy link to selection sobre su nodo)`
      });
    }
  }
  return issues;
}

/**
 * El preview completo de una app como un único documento HTML.
 *
 * @param model       el de loadApp()
 * @param report      el de validateApp(): { errors, warnings, pending } con `file` relativo a `root`
 * @param root        raíz del workspace, para casar los hallazgos con cada archivo
 * @param stylesheets hojas de estilo que enlaza el documento (feel.css, themes.css)
 * @param imageUrl    (archivoYaml, reference.image) → URL publicada de la captura, o null
 * @param figma       lo leído con fetchFigma() ({ frames, nodes }), o null: sin él, cada página es una maqueta
 * @param blueprint   el plano de appBlueprint(), o null si el diseño aún no se puede modelar (`blueprintProblem`: por qué)
 * @param plans       los de readPlans(): cómo queda el proyecto de cada generador
 * @param approval    el de approvalStatus(): si el plano está aprobado y qué cambió desde entonces
 * @param apps        { current, others, project } si el workspace tiene más apps con preview: el selector de la barra
 */
export function renderPreview(model, { report = { errors: [], warnings: [], pending: [] }, root, stylesheets = [], imageUrl = () => null, figma = null, apps = null, blueprint = null, blueprintProblem = null, plans = [], approval = null, generatedAt = new Date() } = {}) {
  const rel = (file) => path.relative(root, file).split(path.sep).join('/');
  const byFile = new Map();
  for (const bucket of ['errors', 'warnings', 'pending']) {
    for (const issue of report[bucket]) byFile.set(issue.file, [...(byFile.get(issue.file) ?? []), { ...issue, bucket }]);
  }
  const issuesFor = (file) => byFile.get(rel(file)) ?? [];

  const shots = pageShots(model, figma);

  const app = model.manifest.data ?? {};
  // Sin theme.dark la app tiene un solo tema: el preview lo usa también con el sistema en oscuro.
  const light = app.theme?.default ?? 'feel-light';
  const themes = { light, dark: app.theme?.dark ?? light };
  const themeOptions = [...new Set([themes.light, themes.dark, 'feel-light', 'feel-dark', 'light', 'dark'])];
  const views = [
    renderMap(model, { issuesFor, report, shots, plans }),
    `<article class="fp-view" data-route="${PROJECT_HASH}" hidden>${renderProject(blueprint, plans, { problem: blueprintProblem, approval })}</article>`,
    ...model.modules.flatMap((module) => module.pages.map((page) => renderPage(model, module, page, { issuesFor, shots, imageUrl, blueprint, plans, approval, figma })))
  ].join('\n');

  return `<!doctype html>
<html lang="es" data-theme="${esc(themes.light)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(app.app?.title ?? model.name)} · feel preview</title>
${stylesheets.map((href) => `<link rel="stylesheet" href="${esc(href)}">`).join('\n')}
<style>${SHELL_CSS}</style>
</head>
<body>
<nav class="fp-top">
  <a class="fp-brand" href="#/">feel preview · ${esc(app.app?.title ?? model.name)}</a>
  <a href="${PROJECT_HASH}">Proyecto</a>
  ${renderAppSwitcher(apps)}
  <div class="fp-legend">${LAYERS.map(([k, label]) => `<label><input type="checkbox" class="checkbox checkbox-xs" data-layer="${k}" checked><i style="--c:var(--c-${k})"></i>${label}</label>`).join('')}</div>
  <span class="text-xs fp-muted">generado ${esc(generatedAt.toLocaleString('es'))}</span>
  <select id="fp-theme" class="select select-sm w-auto" aria-label="Tema" data-light="${esc(themes.light)}" data-dark="${esc(themes.dark)}">
    ${themeOptions.map((t) => `<option>${esc(t)}</option>`).join('')}
  </select>
</nav>
${views}
<script>${SHELL_JS}</script>
</body>
</html>
`;
}
