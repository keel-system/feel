// Los frames de Figma de cada página, para la puerta de fidelidad visual (gen/fidelity.js): el render del frame
// (PNG a escala 1, en el mismo espacio de píxeles que una captura del navegador a ese ancho), su caja y, dentro
// de él, la caja y el número de imágenes de cada sección y región del layout que cita un nodo propio.
//
// Se leen de la API de Figma con FIGMA_TOKEN y se guardan en specs/<app>/.preview/fidelity/ (no se versiona):
// sin token, sin red o en `check`, vale lo guardado; sin nada guardado, lo que dejó `feel preview --figma`
// (cajas de las capas de primer nivel y el render), y si tampoco, la página queda sin frame y la puerta lo dice.

import fs from 'node:fs';
import path from 'node:path';
import { fetchNodeTrees, findFigmaToken, renderNodes } from './figma-api.js';
import { parseFigmaUrl } from './figma.js';

const CACHE_DIR = path.join('.preview', 'fidelity');
const CACHE_FILE = 'fidelity.json';
const CACHE_VERSION = 1;
const PREVIEW_CACHE = path.join('.preview', 'figma');

const boxOf = (node) => {
  const b = node?.absoluteBoundingBox;
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
};

/** Imágenes que se ven dentro de un nodo: capas visibles con relleno de imagen. */
function imagesIn(node) {
  if (!node || node.visible === false) return 0;
  const own = (node.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false) ? 1 : 0;
  return own + (node.children ?? []).reduce((sum, child) => sum + imagesIn(child), 0);
}

/** Busca un nodo por id dentro de un árbol (las secciones suelen estar dentro del frame de la página). */
function findNode(tree, id) {
  if (!tree) return null;
  if (tree.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

const apiId = (urlId) => urlId.replace(/-/g, ':');

/**
 * Qué nodos necesita la puerta: por página con frame, el frame y los nodos de sus secciones de primer nivel y de
 * las regiones de su layout, del mismo archivo de Figma. [{ page, fileKey, frame, anchors: [{ kind, id, node }] }]
 */
export function frameTargets(model) {
  const layoutOf = (page) => model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope) ?? null;
  const targets = [];
  for (const page of model.pages) {
    const { fileKey, nodeId } = parseFigmaUrl(page.spec.reference?.figma);
    if (!fileKey || !nodeId) continue;
    const anchors = [];
    const add = (kind, id, url) => {
      const ref = parseFigmaUrl(url);
      if (ref.fileKey === fileKey && ref.nodeId && ref.nodeId !== nodeId) anchors.push({ kind, id, node: ref.nodeId });
    };
    for (const region of layoutOf(page)?.regions ?? []) add('region', region.id, region.reference?.figma);
    for (const section of page.spec.sections ?? []) add('section', section.id, section.reference?.figma);
    targets.push({ page: page.id, fileKey, frame: nodeId, anchors });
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

/** Lo que dejó `feel preview --figma`: la caja de las capas de primer nivel del frame y su render. */
function fromPreview(dir, target) {
  const cache = readJson(path.join(dir, PREVIEW_CACHE, 'figma.json'));
  const summary = cache?.files?.[target.fileKey]?.summaries?.[target.frame];
  const png = path.join(dir, PREVIEW_CACHE, `${target.fileKey}_${target.frame}.png`);
  if (!summary?.box || !fs.existsSync(png)) return null;
  const layers = new Map((summary.layers ?? []).map((l) => [l.id, l.box]));
  return {
    box: summary.box,
    png: fs.readFileSync(png),
    nodes: Object.fromEntries(target.anchors.filter((a) => layers.has(a.node)).map((a) => [a.node, { box: layers.get(a.node), images: null }]))
  };
}

/**
 * Los frames de las páginas de `model`. `online`: si se puede ir a Figma (con token). Devuelve
 * { frames: Map<pageId, { box, png: Buffer, nodes: { nodeId: { box, images } } }>, warnings, source }.
 */
export async function loadDesignFrames(model, { online = true, fetch: fetchFn } = {}) {
  const targets = frameTargets(model);
  const frames = new Map();
  const warnings = [];
  if (targets.length === 0) return { frames, warnings, source: null };

  const dir = path.join(model.dir, CACHE_DIR);
  const cacheFile = path.join(dir, CACHE_FILE);
  const cache = readJson(cacheFile);
  const stored = cache?.version === CACHE_VERSION ? cache : { version: CACHE_VERSION, frames: {} };
  const token = online ? findFigmaToken(model.root) : null;
  let source = 'cache';

  if (token) {
    const options = { token, ...(fetchFn ? { fetch: fetchFn } : {}) };
    try {
      for (const [fileKey, group] of Map.groupBy(targets, (t) => t.fileKey)) {
        const trees = await fetchNodeTrees(fileKey, group.map((t) => t.frame), options);
        const renders = await renderNodes(fileKey, group.map((t) => t.frame), { ...options, format: 'png', scale: 1 });
        fs.mkdirSync(dir, { recursive: true });
        for (const target of group) {
          const tree = trees.get(target.frame);
          const png = renders.get(target.frame);
          if (!tree || !png) {
            warnings.push(`${target.page}: Figma no devolvió el frame ${target.frame}.`);
            continue;
          }
          const nodes = {};
          for (const anchor of target.anchors) {
            const node = findNode(tree, apiId(anchor.node));
            if (node) nodes[anchor.node] = { box: boxOf(node), images: imagesIn(node) };
            else warnings.push(`${target.page}: el nodo ${anchor.node} (${anchor.kind} ${anchor.id}) no está dentro del frame ${target.frame}; no se mide.`);
          }
          const png_ = `${fileKey}_${target.frame}.png`;
          fs.writeFileSync(path.join(dir, png_), png);
          stored.frames[`${fileKey}/${target.frame}`] = { box: boxOf(tree), png: png_, nodes };
        }
      }
      fs.writeFileSync(path.join(dir, '.gitignore'), '*\n');
      fs.writeFileSync(cacheFile, JSON.stringify(stored));
      source = 'figma';
    } catch (error) {
      warnings.push(`Figma: ${error.message}. Uso los frames guardados.`);
    }
  }

  for (const target of targets) {
    const entry = stored.frames[`${target.fileKey}/${target.frame}`];
    const png = entry ? path.join(dir, entry.png) : null;
    if (entry?.box && png && fs.existsSync(png)) {
      frames.set(target.page, { box: entry.box, png: fs.readFileSync(png), nodes: entry.nodes ?? {} });
      continue;
    }
    const preview = fromPreview(model.dir, target);
    if (preview) {
      frames.set(target.page, preview);
      if (source !== 'figma') source = 'preview';
    }
  }
  const missing = targets.filter((t) => !frames.has(t.page)).map((t) => t.page);
  if (missing.length) {
    warnings.push(`Sin frame de Figma para ${missing.join(', ')}: la puerta de fidelidad no podrá medirlas (FIGMA_TOKEN o feel preview --figma).`);
  }
  return { frames, warnings, source };
}
