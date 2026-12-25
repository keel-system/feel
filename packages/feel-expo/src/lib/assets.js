import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Archivos del proyecto que no son plantillas (scripts que se copian tal cual). */
export const assetsDir = path.join(packageRoot, 'assets');

export const GENERATOR = 'feel-expo';
// Versiones del DSL feel que este generador sabe traducir.
export const SUPPORTED_DSL = Object.freeze(['0.1', '0.2', '0.3']);
export const SKILL = 'feel-generate-expo';

export function packageVersion() {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

/** Carpeta del proyecto generado: apps/<app>-expo/ dentro del workspace. */
export const projectDirFor = (workspace, app) => path.join(workspace, 'apps', `${app}-expo`);

/** Lee un asset del paquete (assets/<ruta>). */
export const readAsset = (relative) => fs.readFileSync(path.join(assetsDir, relative), 'utf8');
