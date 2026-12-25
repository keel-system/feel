// Lectura de Figma por su API REST, para `feel preview --figma`. Dos llamadas por archivo:
//
//   GET /v1/files/<archivo>/nodes?ids=…   el árbol de cada nodo pedido
//   GET /v1/images/<archivo>?ids=…        el render PNG de cada frame (URL temporal)
//
// Del árbol solo se queda un resumen por nodo (summarize): sus capas de primer nivel con el componente del
// que son instancia, y los enlaces de su prototipo. Ese resumen es lo que se guarda en la caché: si Figma
// no responde, vale la última lectura. Las imágenes solo se vuelven a pedir cuando cambia el lastModified
// del archivo: /v1/images es la llamada cara y con límite de uso.

import fs from 'node:fs';
import path from 'node:path';
import { visibleTexts } from './figma-texts.js';

const CACHE_FILE = 'figma.json';
const CACHE_VERSION = 2;

/** El node-id de las URLs (12-34) en el formato de la API (12:34), y al revés. */
export const apiNodeId = (nodeId) => nodeId.replace(/-/g, ':');
const urlNodeId = (nodeId) => nodeId.replace(/:/g, '-');

const box = (node) => {
  const b = node?.absoluteBoundingBox;
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
};
const area = (b) => b.w * b.h;
const visible = (node) => node.visible !== false && box(node);

/** El componente del que sale una capa: el de una instancia, o el propio si es la definición. */
const componentOf = (node) => (node.type === 'INSTANCE' ? node.componentId ?? null : node.type === 'COMPONENT' ? node.id : null);

/**
 * Las capas de primer nivel de un frame. Si el frame envuelve todo en un único contenedor que lo ocupa casi
 * entero ("Body", "Wrapper"…), se baja a sus hijos: los bloques reales están ahí.
 */
function topLayers(frame) {
  const wrappers = [];
  let node = frame;
  for (;;) {
    const children = (node.children ?? []).filter(visible);
    const only = children.length === 1 ? children[0] : null;
    if (!only?.children?.some(visible) || area(box(only)) < 0.9 * area(box(frame))) {
      return { wrappers, layers: children };
    }
    wrappers.push(only.name);
    node = only;
  }
}

/** Texto visible de una capa (su primer texto), para nombrar un botón por lo que dice. */
function textOf(node, depth = 0) {
  if (node.type === 'TEXT' && node.characters?.trim()) return node.characters.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (depth > 4) return null;
  for (const child of (node.children ?? []).filter(visible)) {
    const text = textOf(child, depth + 1);
    if (text) return text;
  }
  return null;
}

/** Destinos de las interacciones de una capa: navegar a un frame, abrirlo encima, o abrir una URL. */
function destinations(node) {
  const actions = (node.interactions ?? []).flatMap((i) => i.actions ?? (i.action ? [i.action] : []));
  const out = [];
  for (const a of actions) {
    if (a?.type === 'NODE' && a.destinationId && ['NAVIGATE', 'OVERLAY', 'SWAP'].includes(a.navigation)) {
      out.push({ kind: a.navigation === 'NAVIGATE' ? 'navigate' : 'overlay', to: urlNodeId(a.destinationId) });
    } else if (a?.type === 'URL' && a.url) {
      out.push({ kind: 'url', url: a.url });
    }
  }
  if (!out.length && node.transitionNodeID) out.push({ kind: 'navigate', to: urlNodeId(node.transitionNodeID) });
  return out;
}

/** Los enlaces del prototipo dentro de un frame: la capa que se pulsa, su caja y a dónde lleva. */
function prototypeLinks(frame) {
  const links = [];
  const walk = (node) => {
    for (const target of destinations(node)) {
      if (node !== frame) links.push({ id: urlNodeId(node.id), label: textOf(node) ?? node.name, box: box(node), ...target });
    }
    for (const child of (node.children ?? []).filter(visible)) walk(child);
  };
  walk(frame);
  return links;
}

const layerOf = (node) => ({ id: urlNodeId(node.id), name: node.name, box: box(node), component: componentOf(node) });

/** Lo que el preview necesita de un nodo, compacto para la caché. */
function summarize(document) {
  const { wrappers, layers } = topLayers(document);
  const texts = visibleTexts(document, [], 1, '');
  return {
    ...layerOf(document),
    wrappers,
    layers: layers.map(layerOf),
    links: document.children ? prototypeLinks(document) : [],
    // Lo que se lee en el nodo: CHK-FIGMA-TEXT compara con ello los textos del spec.
    texts: texts.map((t) => t.text),
    // Y dónde está cada uno en el árbol (mismo orden): CHK-FIGMA-DATA sabe así qué importes son de qué fila.
    paths: texts.map((t) => t.path)
  };
}

async function getJson(fetchFn, url, token) {
  const response = await fetchFn(url, { headers: { 'X-Figma-Token': token } });
  if (!response.ok) {
    const hint = response.status === 403 ? ' (¿FIGMA_TOKEN válido y con acceso al archivo?)' : response.status === 429 ? ' (límite de uso de la API: reintenta en un rato)' : '';
    throw new Error(`Figma respondió ${response.status} a ${new URL(url).pathname}${hint}`);
  }
  return response.json();
}

function readCache(cacheDir) {
  try {
    const cache = JSON.parse(fs.readFileSync(path.join(cacheDir, CACHE_FILE), 'utf8'));
    if (cache.version === CACHE_VERSION) return cache;
  } catch {
    // sin caché, o de otra versión
  }
  return { version: CACHE_VERSION, files: {} };
}

/**
 * Lee de Figma los frames pedidos y los nodos que los anotan.
 *
 * @param requests  [{ fileKey, frames, measure, nodes }] (listas de node-id) — frames se renderizan; measure da
 *                  sus capas sin imagen (el frame de un layout); nodes solo se miden
 * @returns {
 *   frames: Map<"fileKey/nodeId", { name, box, image, wrappers, children, links }>,
 *   nodes: Map<"fileKey/nodeId", { name, box, component }>,
 *   warnings
 * }
 *   image: el PNG dentro de cacheDir (null si solo se midió) · wrappers: contenedores atravesados ·
 *   children: capas de primer nivel { id, name, box, component } · links: enlaces del prototipo
 *   { id, label, box, kind: navigate|overlay|url, to | url }
 */
export async function fetchFigma(requests, { token, cacheDir, api = 'https://api.figma.com', fetch: fetchFn = globalThis.fetch }) {
  const frames = new Map();
  const nodes = new Map();
  const warnings = [];
  const cache = readCache(cacheDir);
  fs.mkdirSync(cacheDir, { recursive: true });

  for (const { fileKey, frames: frameIds, measure = [], nodes: nodeIds } of requests) {
    try {
      const ids = [...new Set([...frameIds, ...measure, ...nodeIds])];
      const cached = cache.files[fileKey];
      let lastModified;
      let summaries;
      try {
        const tree = await getJson(fetchFn, `${api}/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(ids.map(apiNodeId).join(','))}`, token);
        lastModified = tree.lastModified;
        summaries = {};
        for (const id of ids) {
          const document = tree.nodes?.[apiNodeId(id)]?.document;
          if (document) summaries[id] = summarize(document);
        }
      } catch (error) {
        // Sin red, sin token o con el límite de uso agotado: vale la última lectura, si cubre lo que se pide.
        if (!ids.every((id) => cached?.summaries?.[id])) throw error;
        warnings.push(`${fileKey}: ${error.message}. Uso la última lectura guardada.`);
        lastModified = cached.lastModified;
        summaries = cached.summaries;
      }
      cache.files[fileKey] = { ...cached, summaries: { ...cached?.summaries, ...summaries } };

      for (const id of ids) {
        const summary = summaries[id];
        if (!summary) {
          warnings.push(`El nodo ${id} no existe en el archivo ${fileKey} (¿frame borrado o movido?).`);
          continue;
        }
        nodes.set(`${fileKey}/${id}`, { name: summary.name, box: summary.box, component: summary.component, texts: summary.texts ?? null, paths: summary.paths ?? null });
      }

      const rendered = frameIds.filter((id) => nodes.has(`${fileKey}/${id}`));
      const fileOf = (id) => `${fileKey}_${id}.png`;
      const fresh = cached?.lastModified === lastModified && rendered.every((id) => fs.existsSync(path.join(cacheDir, fileOf(id))));

      if (!fresh && rendered.length) {
        const images = await getJson(
          fetchFn,
          `${api}/v1/images/${fileKey}?ids=${encodeURIComponent(rendered.map(apiNodeId).join(','))}&format=png&scale=1&use_absolute_bounds=true`,
          token
        );
        if (images.err) throw new Error(`Figma no pudo renderizar: ${images.err}`);
        for (const id of rendered) {
          const url = images.images?.[apiNodeId(id)];
          if (!url) {
            warnings.push(`Figma no devolvió imagen para el frame ${id} de ${fileKey}.`);
            continue;
          }
          const response = await fetchFn(url);
          if (!response.ok) throw new Error(`No pude descargar el render de ${id} (${response.status}).`);
          fs.writeFileSync(path.join(cacheDir, fileOf(id)), Buffer.from(await response.arrayBuffer()));
        }
        cache.files[fileKey].lastModified = lastModified;
      }

      const frameOf = (id, image) => {
        const { name, box: frameBox, wrappers, layers, links } = summaries[id];
        frames.set(`${fileKey}/${id}`, { name, box: frameBox, image, wrappers, children: layers, links });
      };
      for (const id of measure) if (summaries[id]) frameOf(id, null);
      for (const id of rendered) if (fs.existsSync(path.join(cacheDir, fileOf(id)))) frameOf(id, fileOf(id));
    } catch (error) {
      warnings.push(`${fileKey}: ${error.message}`);
    }
  }

  fs.writeFileSync(path.join(cacheDir, CACHE_FILE), JSON.stringify(cache));
  return { frames, nodes, warnings };
}

/**
 * El token de Figma: del entorno o, si no lo trae, del .env del workspace (ignorado por git). `purpose` dice en
 * el error qué lo pedía.
 */
export function figmaToken(root, purpose = 'Leer Figma') {
  const envFile = path.join(root, '.env');
  if (!process.env.FIGMA_TOKEN && fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const token = process.env.FIGMA_TOKEN;
  if (!token) {
    throw new Error(
      `${purpose} necesita un token de Figma: FIGMA_TOKEN en el entorno o en el .env del workspace (Figma → Settings → Security → Personal access tokens, con lectura de archivos).`
    );
  }
  return token;
}

const figmaApi = (api) => api ?? process.env.FIGMA_API_URL ?? 'https://api.figma.com';

/**
 * El árbol completo de cada nodo pedido (node-id de URL, 12-34), para quien necesita algo más que el resumen
 * del preview: textos, rellenos de imagen, tachados. Devuelve Map<nodeId, document>; un nodo que no existe no está.
 */
export async function fetchNodeTrees(fileKey, nodeIds, { token, api, depth = null, fetch: fetchFn = globalThis.fetch }) {
  const ids = [...new Set(nodeIds)];
  const limit = depth ? `&depth=${depth}` : '';
  const tree = await getJson(fetchFn, `${figmaApi(api)}/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(ids.map(apiNodeId).join(','))}${limit}`, token);
  const out = new Map();
  for (const id of ids) {
    const document = tree.nodes?.[apiNodeId(id)]?.document;
    if (document) out.set(id, document);
  }
  return out;
}

/**
 * Render de nodos a archivo (png, jpg o svg), tal como se ven en Figma: recorte, máscara y efectos incluidos.
 * Devuelve Map<nodeId, Buffer>; el que Figma no pudo renderizar no está.
 */
export async function renderNodes(fileKey, nodeIds, { token, api, format = 'png', scale = 2, fetch: fetchFn = globalThis.fetch }) {
  const ids = [...new Set(nodeIds)];
  const out = new Map();
  if (ids.length === 0) return out;
  const scaleParam = format === 'svg' ? '' : `&scale=${scale}`;
  const images = await getJson(
    fetchFn,
    `${figmaApi(api)}/v1/images/${fileKey}?ids=${encodeURIComponent(ids.map(apiNodeId).join(','))}&format=${format}${scaleParam}`,
    token
  );
  if (images.err) throw new Error(`Figma no pudo renderizar: ${images.err}`);
  for (const id of ids) {
    const url = images.images?.[apiNodeId(id)];
    if (!url) continue;
    const response = await fetchFn(url);
    if (!response.ok) throw new Error(`No pude descargar el render de ${id} (${response.status}).`);
    out.set(id, Buffer.from(await response.arrayBuffer()));
  }
  return out;
}

/** FIGMA_TOKEN del entorno o del primer .env que lo tenga, de `dir` hacia arriba. */
export function findFigmaToken(dir = process.cwd()) {
  if (process.env.FIGMA_TOKEN) return process.env.FIGMA_TOKEN;
  for (let at = path.resolve(dir); ; at = path.dirname(at)) {
    const file = path.join(at, '.env');
    if (fs.existsSync(file)) {
      const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*FIGMA_TOKEN\s*=/.test(l));
      const value = line?.split('=').slice(1).join('=').trim().replace(/^['"]|['"]$/g, '');
      if (value) return value;
    }
    if (path.dirname(at) === at) return null;
  }
}
