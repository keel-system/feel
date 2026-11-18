import path from 'node:path';
import pc from 'picocolors';
import { APP_FILE, requireWorkspace } from '../lib/assets.js';
import { resolveAppDir } from '../lib/app.js';
import { designFiles } from '../lib/coverage.js';
import { COPY_LINK_HINT, isDesignUrl, parseFigmaUrl } from '../lib/figma.js';
import { readDocument, writeDocument } from '../lib/yaml.js';

/**
 * Registra un archivo de Figma en la app: el diseño llega por entregas y no todo vive en design.figma.
 * El primero que se registra pasa a ser el principal (design.figma); los demás van a design.files.
 */
export function addDesignFile(url, { app, scope, notes } = {}) {
  const root = requireWorkspace();
  const parsed = parseFigmaUrl(url);
  if (!isDesignUrl(parsed)) throw new Error(`«${url}» no es la URL de un archivo de diseño de Figma (figma.com/design/…).`);
  if (parsed.nodeId) {
    throw new Error(`Esa URL es la de un frame (node-id=${parsed.nodeId}). Pasa la del ARCHIVO: la barra del navegador sin node-id. (${COPY_LINK_HINT} es para las páginas.)`);
  }

  const appDir = resolveAppDir(root, app);
  const file = path.join(appDir, APP_FILE);
  const relative = path.relative(root, file).split(path.sep).join('/');
  const doc = readDocument(file);
  const current = doc.toJS() ?? {};
  if (designFiles(current).some((f) => f.fileKey === parsed.fileKey)) {
    console.log(pc.yellow(`! El archivo ${parsed.fileKey} ya es de la app: no cambio nada.`));
    return;
  }

  if (!current.design?.figma) {
    doc.setIn(['design', 'figma'], url);
    writeDocument(file, doc);
    console.log(`  ${pc.green('~')} ${relative} ${pc.dim(`(design.figma: ${parsed.fileKey}, principal)`)}`);
  } else {
    const entry = { figma: url, ...(scope ? { scope } : {}), ...(notes ? { notes } : {}) };
    doc.setIn(['design', 'files'], doc.createNode([...(current.design.files ?? []), entry]));
    writeDocument(file, doc);
    console.log(`  ${pc.green('~')} ${relative} ${pc.dim(`(design.files: + ${parsed.fileKey}${scope ? ` · ${scope}` : ''})`)}`);
  }
  console.log(pc.green(`✔ Archivo de Figma ${parsed.fileKey} registrado: sus frames ya pueden ser páginas, layouts o modales de la app.`));
}
