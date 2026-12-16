// `feel figma export`: los recursos estáticos de un diseño (logos, fotos editoriales, iconos, decoración) como
// archivos, renderizados por la API de Figma. Es la vía sin servidor MCP para que el agente que compone las vistas
// use las imágenes reales del frame en lugar de huecos grises. Funciona desde el workspace o desde un proyecto
// generado dentro de él: el token se busca en el entorno o en el .env más cercano hacia arriba.

import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { fetchNodeTrees, renderNodes } from '../lib/figma-api.js';
import { parseFigmaUrl } from '../lib/figma.js';
import { kebabCase } from '../gen/naming.js';

const FORMATS = new Set(['png', 'jpg', 'svg']);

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

/**
 * Exporta cada nodo (URL de Figma con node-id) a `out`. El nombre del archivo es `--name` (con una sola URL) o el
 * de la capa en kebab-case; dos capas con el mismo nombre se distinguen por su node-id.
 */
export async function exportFigma(urls, { out = '.', format = 'png', scale = 2, name = null, fetch: fetchFn } = {}) {
  if (!urls?.length) throw new Error('Indica al menos una URL de Figma con node-id (en Figma: clic derecho → Copy link to selection).');
  if (!FORMATS.has(format)) throw new Error(`--format ${format} no vale: png, jpg o svg.`);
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
    const trees = name ? new Map() : await fetchNodeTrees(fileKey, ids, { ...options, depth: 1 });
    const renders = await renderNodes(fileKey, ids, { ...options, format, scale: Number(scale) });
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
      const file = path.join(dir, `${names.get(id)}.${format}`);
      fs.writeFileSync(file, buffer);
      written.push(file);
      console.log(`  ${pc.green('+')} ${path.relative(process.cwd(), file).split(path.sep).join('/')} ${pc.dim(`(${id})`)}`);
    }
  }
  if (written.length === 0) throw new Error('No exporté nada.');
  console.log(pc.green(`✔ ${written.length} recurso(s) de Figma en ${path.relative(process.cwd(), dir).split(path.sep).join('/') || '.'}.`));
  return written;
}
