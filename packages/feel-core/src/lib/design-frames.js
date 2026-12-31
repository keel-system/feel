// Los nodos de Figma que mide la puerta de fidelidad visual (gen/fidelity.js). Por página con frame:
//
//   - el frame de la página (render PNG a escala 1, en el mismo espacio de píxeles que una captura del navegador a
//     ese ancho) y, dentro de él, cada sección de primer nivel y región del layout con nodo propio;
//   - cada modal con nodo propio (render) y, dentro de él, sus secciones con nodo;
//   - cada sección de una pestaña con nodo propio (render: suele vivir en otro frame que la página).
//
// De cada nodo: su caja, cuántas imágenes se ven en él y el estilo de sus textos (tamaño, peso, color, interlineado),
// que la puerta compara con los estilos calculados del navegador.
//
// Se leen de la API de Figma con FIGMA_TOKEN y se guardan en specs/<app>/.preview/fidelity/ (no se versiona):
// sin token, sin red o en `check`, vale lo guardado; sin nada guardado, lo que dejó `feel preview --figma` (cajas
// de las capas de primer nivel y el render del frame), y si tampoco, el nodo falta y la puerta lo dice.

import fs from 'node:fs';
import path from 'node:path';
import { fetchNodeTrees, findFigmaToken, renderNodes } from './figma-api.js';
import { colorOf, visibleTexts } from './figma-texts.js';
import { drawnStates } from './design-states.js';
import { parseFigmaUrl } from './figma.js';

const CACHE_DIR = path.join('.preview', 'fidelity');
const CACHE_FILE = 'fidelity.json';
const CACHE_VERSION = 4;
// Qué se lee de cada nodo: sube al añadir un dato (2: fuentes, letras por tramo y hasta 300 textos; 3: líneas y alineación; 4: iconos; 5: fotos). Lo guardado con menos sigue
// valiendo, porque sin token no se puede volver a leer, pero se avisa de lo que no se mide (F126).
const CACHE_READS = 5;
const PREVIEW_CACHE = path.join('.preview', 'figma');

const boxOf = (node) => {
  const b = node?.absoluteBoundingBox;
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
};
const visible = (node) => node && node.visible !== false;
const apiId = (urlId) => urlId.replace(/-/g, ':');

/** Imágenes que se ven dentro de un nodo: capas visibles con relleno de imagen. */
function imagesIn(node) {
  if (!visible(node)) return 0;
  const own = (node.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false) ? 1 : 0;
  return own + (node.children ?? []).reduce((sum, child) => sum + imagesIn(child), 0);
}

/**
 * Las líneas que se ven en un nodo (F128): separadores (LINE o una caja de hasta 2 px) y bordes de uno o dos lados. El de
 * los cuatro es el de un recuadro o un control, y ya cuenta en la similitud. { x, y, w, h, color }, con el grosor en su lado corto.
 */
function linesOf(node, opacity = 1, out = []) {
  if (!visible(node) || out.length >= 80) return out;
  const alpha = opacity * (node.opacity ?? 1);
  const b = node.absoluteBoundingBox;
  if (b) {
    const add = (x, y, w, h, color) => {
      if (color && Math.max(w, h) >= 16 && !out.some((l) => Math.hypot(l.x - x, l.y - y, l.w - w, l.h - h) < 2)) out.push({ x, y, w, h, color });
    };
    const stroke = colorOf(node.strokes, alpha);
    const thick = node.strokeWeight ?? 1;
    const sides = node.individualStrokeWeights;
    if (node.type === 'LINE') {
      if (b.width >= b.height) add(b.x, b.y, b.width, thick, stroke);
      else add(b.x, b.y, thick, b.height, stroke);
    } else if (Math.min(b.width, b.height) <= 2 && ['RECTANGLE', 'FRAME'].includes(node.type)) add(b.x, b.y, b.width, b.height, colorOf(node.fills, alpha) ?? stroke);
    else if (stroke && sides && ['top', 'right', 'bottom', 'left'].filter((side) => sides[side] > 0).length <= 2) {
      if (sides.top) add(b.x, b.y, b.width, sides.top, stroke);
      if (sides.bottom) add(b.x, b.y + b.height - sides.bottom, b.width, sides.bottom, stroke);
      if (sides.left) add(b.x, b.y, sides.left, b.height, stroke);
      if (sides.right) add(b.x + b.width - sides.right, b.y, sides.right, b.height, stroke);
    }
  }
  for (const child of node.children ?? []) linesOf(child, alpha, out);
  return out;
}

const SHAPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'REGULAR_POLYGON', 'RECTANGLE']);
/** Un icono dibujado con una fuente de iconos (F138): solo caracteres de uso privado. Es un dibujo, no un texto que se lea ni una fuente que cargar. */
const GLYPH = /^\p{Co}+$/u;
const HOLDERS = new Set(['GROUP', 'FRAME', 'INSTANCE', 'COMPONENT']);

/**
 * Los iconos que se ven en un nodo (F133): dibujos sin texto ni imagen, de 8 a 64 px. Los trazos sueltos de un dibujo mayor (las
 * letras de un logo) no lo son. Solo la caja: el color se mira en el render, que también tiene los degradados y las opacidades.
 */
function iconsOf(root) {
  const out = [];
  const drawing = (node) =>
    !visible(node) || ((SHAPES.has(node.type) || HOLDERS.has(node.type)) && !(node.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false) && (node.children ?? []).every(drawing));
  const strokes = (node) => visible(node) && (['VECTOR', 'BOOLEAN_OPERATION', 'STAR'].includes(node.type) || (node.children ?? []).some(strokes));
  const walk = (node, within = false) => {
    if (!visible(node) || out.length >= 120) return;
    const pure = drawing(node);
    const b = node.absoluteBoundingBox;
    const glyph = node.type === 'TEXT' && GLYPH.test((node.characters ?? '').trim());
    const loose = within && !['FRAME', 'INSTANCE', 'COMPONENT'].includes(node.type);
    if (b && (glyph || (pure && !loose && strokes(node))) && Math.min(b.width, b.height) >= 8 && Math.max(b.width, b.height) <= 64) {
      out.push({ x: b.x, y: b.y, w: b.width, h: b.height });
      return;
    }
    for (const child of node.children ?? []) walk(child, pure);
  };
  walk(root);
  return out;
}

const overlap = (a, b) => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  const [w, h] = [Math.min(a.x + a.w, b.x + b.w) - x, Math.min(a.y + a.h, b.y + b.h) - y];
  return w > 0 && h > 0 ? { x, y, w, h } : null;
};
const around = (boxes) => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

/**
 * Las fotos y los dibujos grandes (un logo, un adorno) que se ven en un nodo (F98), de más de 64 px: solo la parte que se ve, sin lo que
 * recorta lo que los contiene. Los dibujos sueltos de un mismo grupo van por separado. Como en los iconos, lo dibujado se mira en el render.
 */
function photosOf(root) {
  const out = [];
  const isImage = (node) => (node.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false);
  const drawing = (node) => !visible(node) || (node.type !== 'TEXT' && !isImage(node) && (node.children ?? []).every(drawing));
  const strokes = (node) => visible(node) && (['VECTOR', 'BOOLEAN_OPERATION', 'STAR'].includes(node.type) || (node.children ?? []).some(strokes));
  // La caja de un trazo girado no es donde se ve: `absoluteRenderBounds`, sí.
  const seenOf = (node) => {
    const b = node.absoluteRenderBounds;
    return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : boxOf(node);
  };
  const add = (box, clip, drawn = false) => {
    const seen = box && overlap(box, clip);
    if (!seen || Math.max(seen.w, seen.h) <= 64 || Math.min(seen.w, seen.h) < 16 || out.length >= 120) return;
    // Lo que tapa casi entera a otra es lo que se ve.
    const under = out.findIndex((other) => (overlap(other, seen)?.w ?? 0) * (overlap(other, seen)?.h ?? 0) > other.w * other.h * 0.9);
    if (under >= 0) out.splice(under, 1);
    out.push({ ...seen, ...(drawn ? { drawn } : {}) });
  };
  const split = (node, clip) => {
    const parts = (node.children ?? []).filter((child) => strokes(child) && boxOf(child));
    if (parts.length === 1) return split(parts[0], clip);
    const groups = [];
    for (const part of parts) {
      const box = seenOf(part);
      const near = groups.filter((g) => g.some((p) => overlap({ x: box.x - 16, y: box.y - 16, w: box.w + 32, h: box.h + 32 }, seenOf(p))));
      for (const g of near) groups.splice(groups.indexOf(g), 1);
      groups.push([...near.flat(), part]);
    }
    if (groups.length < 2) return add(parts.length ? around(parts.map(seenOf)) : seenOf(node), clip, true);
    for (const g of groups) if (g.length === 1) split(g[0], clip); else add(around(g.map(seenOf)), clip, true);
  };
  const walk = (node, clip) => {
    if (!visible(node) || !clip) return;
    const box = boxOf(node);
    if (box && isImage(node)) add(box, clip);
    else if (box && drawing(node) && strokes(node)) return split(node, clip);
    const inner = node.clipsContent && box ? overlap(clip, box) : clip;
    for (const child of node.children ?? []) walk(child, inner);
  };
  walk(root, boxOf(root));
  return out;
}

/** Busca un nodo por id dentro de un árbol. */
function findNode(tree, id) {
  if (!tree) return null;
  if (tree.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * Caja, imágenes y textos de un nodo. Cada texto, como se ve (con su caja de letra), con su estilo y su caja
 * relativa al nodo: la puerta empareja por texto y, si se repite, por posición.
 */
function describe(node) {
  const box = boxOf(node);
  const texts = visibleTexts(node).map(({ box: at, ...text }) => ({
    ...text,
    box: at && box ? { x: Math.round(at.x - box.x), y: Math.round(at.y - box.y), w: Math.round(at.w), h: Math.round(at.h) } : null
  }));
  const tenth = (n) => Math.round(n * 10) / 10;
  const lines = box ? linesOf(node).map((l) => ({ x: Math.round(l.x - box.x), y: Math.round(l.y - box.y), w: tenth(l.w), h: tenth(l.h), color: l.color })) : [];
  const icons = box ? iconsOf(node).map((i) => ({ x: Math.round(i.x - box.x), y: Math.round(i.y - box.y), w: Math.round(i.w), h: Math.round(i.h) })) : [];
  const photos = box ? photosOf(node).map((p) => ({ x: Math.round(p.x - box.x), y: Math.round(p.y - box.y), w: Math.round(p.w), h: Math.round(p.h), ...(p.drawn ? { drawn: true } : {}) })) : [];
  return { box, images: imagesIn(node), texts, ...(lines.length ? { lines } : {}), ...(icons.length ? { icons } : {}), ...(photos.length ? { photos } : {}) };
}

/**
 * Qué nodos necesita la puerta, por página con frame: [{ page, fileKey, frame, inside: [ids], modals: [{ id, node,
 * inside }], tabs: [{ tabs, tab, label, section, node }] }]. `inside`: nodos que se buscan dentro de su raíz (no se
 * renderizan); los demás (frame, modales, secciones de pestañas) se renderizan.
 */
export function frameTargets(model) {
  const layoutOf = (page) => model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope) ?? null;
  const targets = [];
  for (const page of model.pages) {
    const { fileKey, nodeId } = parseFigmaUrl(page.spec.reference?.figma);
    if (!fileKey || !nodeId) continue;
    const nodeOf = (url) => {
      const ref = parseFigmaUrl(url);
      return ref.fileKey === fileKey && ref.nodeId ? ref.nodeId : null;
    };
    const inside = [
      ...(layoutOf(page)?.regions ?? []).map((r) => nodeOf(r.reference?.figma)),
      ...(page.spec.sections ?? []).map((s) => nodeOf(s.reference?.figma))
    ].filter((n) => n && n !== nodeId);
    const modals = (page.spec.modals ?? [])
      .map((m) => ({ id: m.id, node: nodeOf(m.reference?.figma), inside: (m.sections ?? []).map((s) => nodeOf(s.reference?.figma)).filter(Boolean) }))
      .filter((m) => m.node);
    const tabs = [];
    const walk = (sections) => {
      for (const section of sections ?? []) {
        for (const tab of section.tabs ?? []) {
          for (const inner of tab.sections ?? []) {
            const node = nodeOf(inner.reference?.figma);
            if (node) tabs.push({ tabs: section.id, tab: tab.id, label: tab.label, section: inner.id, node });
          }
          walk(tab.sections);
        }
      }
    };
    walk(page.spec.sections);
    // reference.variants (DSL 0.3): la página a otros anchos, cada uno con su frame y con lo que tiene nodo a ese ancho.
    const at = (reference, width) => nodeOf((reference?.variants ?? []).find((v) => v.width === width)?.figma);
    const apartAt = (sections, width, tabbed = false) =>
      (sections ?? []).flatMap((section) => [
        ...(tabbed ? [at(section.reference, width)] : []),
        ...drawnStates(section).map((state) => at(state, width)),
        ...(section.tabs ?? []).flatMap((tab) => apartAt(tab.sections, width, true))
      ]).filter(Boolean);
    const variants = (page.spec.reference?.variants ?? [])
      .map(({ width }) => ({
        width,
        frame: at(page.spec.reference, width),
        inside: [...new Set([...(layoutOf(page)?.regions ?? []).map((r) => at(r.reference, width)), ...(page.spec.sections ?? []).map((s) => at(s.reference, width))].filter(Boolean))],
        modals: (page.spec.modals ?? [])
          .map((m) => ({ id: m.id, node: at(m.reference, width), inside: (m.sections ?? []).map((s) => at(s.reference, width)).filter(Boolean) }))
          .filter((m) => m.node),
        // Lo que se mide aparte a ese ancho: las secciones de las pestañas y los estados dibujados que tienen nodo en él.
        apart: [...new Set([...apartAt(page.spec.sections, width), ...(page.spec.modals ?? []).flatMap((m) => apartAt(m.sections, width, false))])]
      }))
      .filter((v) => v.frame)
      .map(({ apart, ...v }) => ({ ...v, inside: v.inside.filter((n) => n !== v.frame), ...(apart.length ? { apart } : {}) }));
    // reference.states (DSL 0.3): los estados de una sección que el diseño dibuja aparte, cada uno con su nodo.
    const states = [];
    const collectStates = (sections) => {
      for (const section of sections ?? []) {
        for (const state of drawnStates(section)) if (nodeOf(state.figma)) states.push({ section: section.id, id: state.id, node: nodeOf(state.figma) });
        for (const tab of section.tabs ?? []) collectStates(tab.sections);
      }
    };
    collectStates(page.spec.sections);
    for (const modal of page.spec.modals ?? []) collectStates(modal.sections);
    targets.push({ page: page.id, fileKey, frame: nodeId, inside: [...new Set(inside)], modals, tabs, ...(variants.length ? { variants } : {}), ...(states.length ? { states } : {}) });
  }
  return targets;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Lo que dejó `feel preview --figma` de un frame: su caja y render, y la caja de sus capas de primer nivel. */
function fromPreview(dir, fileKey, frame) {
  const cache = readJson(path.join(dir, PREVIEW_CACHE, 'figma.json'));
  const summary = cache?.files?.[fileKey]?.summaries?.[frame];
  const png = path.join(dir, PREVIEW_CACHE, `${fileKey}_${frame}.png`);
  if (!summary?.box || !fs.existsSync(png)) return null;
  const entries = new Map([[`${fileKey}/${frame}`, { box: summary.box, png: fs.readFileSync(png), images: null, texts: [] }]]);
  for (const layer of summary.layers ?? []) entries.set(`${fileKey}/${layer.id}`, { box: layer.box, png: null, images: null, texts: [] });
  return entries;
}

/**
 * Los nodos de Figma de las páginas de `model`. `online`: si se puede ir a Figma (con token). Devuelve
 * { nodes: Map<"fileKey/nodeId", { box, png: Buffer|null, images, texts }>, warnings, source }.
 */
export async function loadDesignFrames(model, { online = true, fetch: fetchFn } = {}) {
  const targets = frameTargets(model);
  const nodes = new Map();
  const warnings = [];
  if (targets.length === 0) return { nodes, warnings, source: null };

  const dir = path.join(model.dir, CACHE_DIR);
  const cacheFile = path.join(dir, CACHE_FILE);
  const cache = readJson(cacheFile);
  const stored = cache?.version === CACHE_VERSION ? cache : { version: CACHE_VERSION, nodes: {} };
  const token = online ? findFigmaToken(model.root) : null;
  let source = 'cache';

  if (token) {
    const options = { token, ...(fetchFn ? { fetch: fetchFn } : {}) };
    try {
      for (const [fileKey, group] of Map.groupBy(targets, (t) => t.fileKey)) {
        // Raíces: lo que se renderiza. Lo de dentro se busca en el árbol de su raíz.
        const roots = new Map();
        for (const t of group) {
          roots.set(t.frame, t.inside);
          for (const m of t.modals) roots.set(m.node, m.inside);
          for (const tab of t.tabs) roots.set(tab.node, []);
          for (const state of t.states ?? []) roots.set(state.node, []);
          for (const v of t.variants ?? []) {
            roots.set(v.frame, v.inside);
            for (const m of v.modals) roots.set(m.node, m.inside);
            for (const node of v.apart ?? []) if (!roots.has(node)) roots.set(node, []);
          }
        }
        const ids = [...roots.keys()];
        const trees = await fetchNodeTrees(fileKey, ids, options);
        const renders = await renderNodes(fileKey, ids, { ...options, format: 'png', scale: 1 });
        fs.mkdirSync(dir, { recursive: true });
        for (const [root, inside] of roots) {
          const tree = trees.get(root);
          const png = renders.get(root);
          if (!tree || !png) {
            warnings.push(`Figma no devolvió el nodo ${root} de ${fileKey}.`);
            continue;
          }
          const file = `${fileKey}_${root}.png`;
          fs.writeFileSync(path.join(dir, file), png);
          stored.nodes[`${fileKey}/${root}`] = { ...describe(tree), png: file };
          for (const id of inside) {
            const node = findNode(tree, apiId(id));
            if (node) stored.nodes[`${fileKey}/${id}`] = { ...describe(node), png: null };
            else warnings.push(`El nodo ${id} no está dentro de ${root} (${fileKey}): no se mide.`);
          }
        }
      }
      fs.writeFileSync(path.join(dir, '.gitignore'), '*\n');
      stored.reads = CACHE_READS;
      fs.writeFileSync(cacheFile, JSON.stringify(stored));
      source = 'figma';
    } catch (error) {
      warnings.push(`Figma: ${error.message}. Uso lo guardado.`);
    }
  }

  for (const [key, entry] of Object.entries(stored.nodes ?? {})) {
    const png = entry.png ? path.join(dir, entry.png) : null;
    if (png && !fs.existsSync(png)) continue;
    nodes.set(key, { box: entry.box, png: png ? fs.readFileSync(png) : null, images: entry.images ?? null, texts: (entry.texts ?? []).filter((text) => !GLYPH.test(text.text.trim())), ...(entry.lines ? { lines: entry.lines } : {}), ...(entry.icons ? { icons: entry.icons } : {}), ...(entry.photos ? { photos: entry.photos } : {}) });
  }
  for (const target of targets) {
    if (nodes.get(`${target.fileKey}/${target.frame}`)?.png) continue;
    const preview = fromPreview(model.dir, target.fileKey, target.frame);
    if (!preview) continue;
    for (const [key, entry] of preview) if (!nodes.has(key) || key.endsWith(`/${target.frame}`)) nodes.set(key, entry);
    if (source !== 'figma') source = 'preview';
  }
  if (source === 'cache' && nodes.size && (stored.reads ?? 1) < CACHE_READS) {
    const noFonts = ![...nodes.values()].some((node) => node.texts.some((text) => text.family));
    warnings.push(`Lo guardado de Figma es de una versión anterior: ${noFonts ? 'no trae las fuentes (la puerta no exigirá que se carguen) y ' : ''}no trae ${(stored.reads ?? 1) < 3 ? 'la alineación de los textos, las líneas, los iconos ni las fotos' : (stored.reads ?? 1) < 4 ? 'los iconos ni las fotos' : 'dónde va cada foto'}, que no se medirán. Vuelve a leerlo con FIGMA_TOKEN en el .env.`);
  }
  const missing = targets.filter((t) => !nodes.get(`${t.fileKey}/${t.frame}`)?.png).map((t) => t.page);
  if (missing.length) {
    warnings.push(`Sin frame de Figma para ${missing.join(', ')}: la puerta de fidelidad no podrá medirlas (FIGMA_TOKEN o feel preview --figma).`);
  }
  return { nodes, warnings, source };
}
