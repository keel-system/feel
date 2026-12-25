// Los frames que el diseño dibuja de una página además del suyo: cada modal, la página y sus piezas a otros anchos
// (`reference.variants`), las secciones de las pestañas que no son la primera, los estados dibujados
// (`reference.states`) y el diálogo de «salir con cambios» (`unsaved.reference`). El visor los pinta todos con
// `--figma`: lo que no se ve antes de generar se descubre después, con el agente ya trabajando.
//
// Puro: del spec salen las piezas (`extraFrames`) y, con lo leído de Figma, lo que se pinta (`extraShots`).

import { drawnStates } from './design-states.js';
import { parseFigmaUrl } from './figma.js';

const keyOf = (url) => {
  const { fileKey, nodeId } = parseFigmaUrl(url);
  return fileKey && nodeId ? { fileKey, nodeId, key: `${fileKey}/${nodeId}` } : null;
};

const variantsOf = (reference) => (Array.isArray(reference?.variants) ? reference.variants : []);

/** Dónde vive cada sección de la página: en qué pestaña (y si es la primera de su grupo) o en qué modal. */
function placedSections(data) {
  const out = [];
  const walk = (sections, place) => {
    for (const section of sections ?? []) {
      if (!section || typeof section !== 'object') continue;
      out.push({ section, ...place });
      (section.tabs ?? []).forEach((tab, i) => walk(tab.sections, { ...place, tab: tab.label ?? tab.id, firstTab: (place.firstTab ?? true) && i === 0 }));
    }
  };
  walk(data.sections, { modal: null, tab: null });
  for (const modal of data.modals ?? []) walk(modal.sections, { modal: modal.id, tab: null });
  return out;
}

const stepText = (step) =>
  step.open !== undefined ? `abrir «${step.open}»` : step.press !== undefined ? `pulsar «${step.press}»` : step.check !== undefined ? `marcar «${step.check}»` : `rellenar «${step.fill}»${step.value !== undefined ? ` con «${step.value}»` : ''}`;

/**
 * Las piezas de una página con frame propio, en el orden en que se enseñan. Cada una: `kind` (variant, modal, tab,
 * state), `id`, `title`, `figma` (su URL), `width` (el ancho al que corresponde, o null: el principal), `node` (la
 * pieza del visor a la que pertenece) y `inside` (las piezas con nodo propio que se recuadran sobre su render).
 */
export function extraFrames(data, layout = null) {
  const frames = [];
  const sections = placedSections(data);
  const regions = layout?.regions ?? [];
  const at = (reference, width) => (width === null ? reference?.figma : variantsOf(reference).find((v) => v.width === width)?.figma);
  const widths = variantsOf(data.reference).map((v) => v.width);
  const top = (width) => [
    ...regions.map((region) => ({ label: `LAYOUT ${region.id}`, cls: 'layout', node: `L:${region.id}`, figma: at(region.reference, width) })),
    ...(data.sections ?? []).map((section) => ({ label: `SECCIÓN ${section.type} · ${section.id}`, cls: 'section', node: `S:${section.id}`, figma: at(section.reference, width) }))
  ].filter((piece) => piece.figma);

  for (const width of widths) {
    frames.push({ kind: 'variant', id: `@${width}`, title: `La página a ${width} px`, figma: at(data.reference, width), width, node: 'P', inside: top(width) });
  }
  for (const width of [null, ...widths]) {
    const suffix = width === null ? '' : ` a ${width} px`;
    for (const modal of data.modals ?? []) {
      const figma = at(modal.reference, width);
      if (!figma) continue;
      frames.push({
        kind: 'modal',
        id: `${modal.id}${width === null ? '' : `@${width}`}`,
        title: `${modal.kind === 'drawer' ? 'Drawer' : 'Modal'} ${modal.id}${modal.title ? ` · ${modal.title}` : ''}${suffix}`,
        figma,
        width,
        node: `M:${modal.id}`,
        inside: (modal.sections ?? []).map((s) => ({ label: `SECCIÓN ${s.type} · ${s.id}`, cls: 'section', node: `S:${s.id}`, figma: at(s.reference, width) })).filter((p) => p.figma)
      });
    }
    for (const { section, tab, firstTab, modal } of sections) {
      // La sección de la primera pestaña ya se ve en el frame de la página; las de las demás, solo en su nodo.
      const own = tab && !modal && (width !== null || !firstTab) ? at(section.reference, width) : null;
      if (own) frames.push({ kind: 'tab', id: `${section.id}${width === null ? '' : `@${width}`}`, title: `Pestaña ${tab} · ${section.id}${suffix}`, figma: own, width, node: `S:${section.id}`, inside: [] });
      for (const state of drawnStates(section)) {
        const figma = width === null ? state.figma : variantsOf(state).find((v) => v.width === width)?.figma;
        if (!figma) continue;
        frames.push({
          kind: 'state',
          id: `${section.id}@${state.id}${width === null ? '' : `@${width}`}`,
          title: `${state.id === 'unsaved' && section.unsaved?.reference ? 'Salir con cambios' : `Estado ${state.id}`} · ${section.id}${suffix}`,
          note: (state.when ?? []).map(stepText).join(', '),
          figma,
          width,
          node: `S:${section.id}`,
          inside: []
        });
      }
    }
  }
  return frames.filter((frame) => keyOf(frame.figma));
}

/** Lo que hay que pedir a Figma para pintarlos: cada frame se renderiza; lo de dentro solo se mide. */
export function extraFrameRequests(pages) {
  const requests = [];
  for (const { data, layout } of pages) {
    for (const frame of extraFrames(data, layout)) {
      const { fileKey, nodeId } = keyOf(frame.figma);
      requests.push({ fileKey, list: 'frames', nodeId });
      for (const piece of frame.inside) {
        const inner = keyOf(piece.figma);
        if (inner && inner.key !== `${fileKey}/${nodeId}`) requests.push({ fileKey: inner.fileKey, list: 'nodes', nodeId: inner.nodeId });
      }
    }
  }
  return requests;
}

const contains = (outer, inner) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.w <= outer.x + outer.w + 1 && inner.y + inner.h <= outer.y + outer.h + 1;

/**
 * Cada frame con su render y sus recuadros, o con el porqué de que no se pinte. Un modal que mide como el frame de
 * la página a su mismo ancho cita la pantalla con el modal abierto, no su panel.
 */
export function extraShots(data, layout, figma) {
  if (!figma) return [];
  const boxOf = (url) => {
    const ref = keyOf(url);
    return ref ? ((figma.frames.get(ref.key) ?? figma.nodes.get(ref.key))?.box ?? null) : null;
  };
  const pageBoxAt = (width) => boxOf(width === null ? data.reference?.figma : variantsOf(data.reference).find((v) => v.width === width)?.figma);
  return extraFrames(data, layout).map((frame) => {
    const { key } = keyOf(frame.figma);
    const drawn = figma.frames.get(key);
    const base = { kind: frame.kind, id: frame.id, title: frame.title, note: frame.note ?? null, href: frame.figma, width: frame.width, node: frame.node };
    if (!drawn?.box || !drawn.image) return { ...base, src: null, layers: [], missing: frame.inside.map((p) => p.label) };
    const layers = [];
    const missing = [];
    for (const piece of frame.inside) {
      const inner = keyOf(piece.figma);
      const box = inner && (inner.key === key ? null : (figma.nodes.get(inner.key) ?? figma.frames.get(inner.key))?.box);
      if (box && contains(drawn.box, box)) {
        layers.push({ label: piece.label, cls: piece.cls, node: piece.node, box: { x: ((box.x - drawn.box.x) / drawn.box.w) * 100, y: ((box.y - drawn.box.y) / drawn.box.h) * 100, w: (box.w / drawn.box.w) * 100, h: (box.h / drawn.box.h) * 100 } });
      } else if (inner && inner.key !== key) missing.push(piece.label);
    }
    const pageBox = pageBoxAt(frame.width);
    const screen = Boolean(frame.kind === 'modal' && pageBox && drawn.box.w >= pageBox.w * 0.95 && drawn.box.h >= pageBox.h * 0.9);
    return { ...base, src: `figma/${drawn.image}`, name: drawn.name, ratio: drawn.box.w / drawn.box.h, pixels: Math.round(drawn.box.w), layers, missing, screen };
  });
}

