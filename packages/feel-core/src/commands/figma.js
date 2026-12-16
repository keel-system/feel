// `feel figma export`: los recursos estáticos de un diseño (logos, fotos editoriales, iconos, decoración) como
// archivos, renderizados por la API de Figma. Es la vía sin servidor MCP para que el agente que compone las vistas
// use las imágenes reales del frame en lugar de huecos grises. Funciona desde el workspace o desde un proyecto
// generado dentro de él: el token se busca en el entorno o en el .env más cercano hacia arriba.

import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { kebabCase } from '../gen/naming.js';
import { fetchNodeTrees, findFigmaToken, renderNodes } from '../lib/figma-api.js';
import { parseFigmaUrl } from '../lib/figma.js';

export { findFigmaToken };

const FORMATS = new Set(['png', 'jpg', 'svg']);
/** Un nodo más ancho que esto se exporta a escala 1 si no se pide otra: a 2 pesaría el cuádruple sin verse mejor. */
const WIDE = 1200;

const visible = (node) => node && node.visible !== false;
const opaque = (fill) => fill?.visible !== false && (fill.opacity ?? 1) >= 1 && (fill.type !== 'SOLID' || (fill.color?.a ?? 1) >= 1);

/** La foto más grande dentro de un nodo (capa visible con relleno de imagen) y si hay alguna. */
function photoOf(node) {
  let best = null;
  const walk = (n) => {
    if (!visible(n)) return;
    if ((n.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false)) {
      const b = n.absoluteBoundingBox;
      const area = b ? b.width * b.height : 0;
      if (!best || area > best.area) best = { node: n, area };
    }
    for (const child of n.children ?? []) walk(child);
  };
  walk(node);
  return best;
}

/**
 * Formato y escala de un nodo cuando no se piden: svg si es vectorial (sin fotos); jpg si tiene fotos y cubre su caja
 * sin transparencias (un fondo opaco, o una foto sin esquinas redondeadas que lo llena); png si una foto necesita
 * transparencia (esquinas, recortes). Escala 2, o 1 si el nodo es más ancho de 1200 px.
 */
export function exportChoice(node) {
  const box = node?.absoluteBoundingBox;
  const scale = box && box.width > WIDE ? 1 : 2;
  const photo = photoOf(node);
  if (!photo) return { format: 'svg', scale };
  const area = box ? box.width * box.height : 0;
  const filled = (node.fills ?? []).some((f) => f?.type !== 'IMAGE' && opaque(f)) && !node.cornerRadius;
  const covers = area > 0 && photo.area >= 0.98 * area && !photo.node.cornerRadius && !node.cornerRadius && !(photo.node.rectangleCornerRadii ?? []).some(Boolean);
  return { format: filled || covers ? 'jpg' : 'png', scale };
}

const kb = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

/**
 * Exporta cada nodo (URL de Figma con node-id) a `out`. El nombre del archivo es `--name` (con una sola URL) o el
 * de la capa en kebab-case; dos capas con el mismo nombre se distinguen por su node-id. Sin `--format` ni `--scale`, cada
 * nodo toma los suyos (exportChoice).
 */
export async function exportFigma(urls, { out = '.', format = null, scale = null, name = null, fetch: fetchFn } = {}) {
  if (!urls?.length) throw new Error('Indica al menos una URL de Figma con node-id (en Figma: clic derecho → Copy link to selection).');
  if (format && !FORMATS.has(format)) throw new Error(`--format ${format} no vale: png, jpg o svg.`);
  if (name && urls.length > 1) throw new Error('--name solo vale con una URL: con varias, cada archivo toma el nombre de su capa.');
  const nodes = urls.map((url) => ({ url, ...parseFigmaUrl(url) }));
  const bad = nodes.find((n) => !n.fileKey || !n.nodeId);
  if (bad) throw new Error(`«${bad.url}» no es una URL de Figma con node-id.`);
  const token = findFigmaToken();
  if (!token) {
    throw new Error('feel figma export necesita un token de Figma: FIGMA_TOKEN en el entorno o en el .env del workspace (Figma → Settings → Security → Personal access tokens, con lectura de archivos).');
  }

  const options = { token, ...(fetchFn ? { fetch: fetchFn } : {}) };
  const dir = path.resolve(out);
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  for (const [fileKey, group] of Map.groupBy(nodes, (n) => n.fileKey)) {
    const ids = group.map((n) => n.nodeId);
    // El árbol entero: el nombre de la capa y, para elegir formato, sus fotos y transparencias.
    const trees = await fetchNodeTrees(fileKey, ids, options);
    const choice = new Map(ids.map((id) => {
      const auto = exportChoice(trees.get(id));
      return [id, { format: format ?? auto.format, scale: scale === null || scale === undefined ? auto.scale : Number(scale) }];
    }));
    // Una llamada de render por formato y escala.
    const renders = new Map();
    for (const [key, list] of Map.groupBy(ids, (id) => `${choice.get(id).format}@${choice.get(id).scale}`)) {
      const { format: f, scale: k } = choice.get(list[0]);
      for (const [id, buffer] of await renderNodes(fileKey, list, { ...options, format: f, scale: k })) renders.set(id, buffer);
    }
    const names = new Map();
    for (const id of ids) {
      const base = name ?? (kebabCase(trees.get(id)?.name ?? '') || `node-${id}`);
      names.set(id, ids.some((other) => other !== id && (trees.get(other)?.name ?? '') === (trees.get(id)?.name ?? '')) ? `${base}-${id}` : base);
    }
    for (const id of ids) {
      const buffer = renders.get(id);
      if (!buffer) {
        console.log(`  ${pc.yellow('!')} ${id}: Figma no devolvió render (¿nodo vacío o invisible?)`);
        continue;
      }
      const { format: f, scale: k } = choice.get(id);
      const file = path.join(dir, `${names.get(id)}.${f}`);
      fs.writeFileSync(file, buffer);
      written.push(file);
      const heavy = buffer.length > 400 * 1024 ? pc.yellow(' · pesado: ¿se pinta tan grande? (--scale 1, o jpg si es una foto)') : '';
      console.log(`  ${pc.green('+')} ${path.relative(process.cwd(), file).split(path.sep).join('/')} ${pc.dim(`(${id} · ${f} ×${f === 'svg' ? 1 : k} · ${kb(buffer.length)})`)}${heavy}`);
    }
  }
  if (written.length === 0) throw new Error('No exporté nada.');
  console.log(pc.green(`✔ ${written.length} recurso(s) de Figma en ${path.relative(process.cwd(), dir).split(path.sep).join('/') || '.'}.`));
  return written;
}
