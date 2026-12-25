import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Payload del agente y archivos del proyecto que no son plantillas: agents/, docs/, project/. */
export const assetsDir = path.join(packageRoot, 'assets');

export const GENERATOR = 'feel-angular';
// Versiones del DSL feel que este generador sabe traducir.
export const SUPPORTED_DSL = Object.freeze(['0.1', '0.2', '0.3']);
export const SKILL = 'feel-generate-angular';

export function packageVersion() {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

/** Carpeta del proyecto generado: apps/<app>-angular/ dentro del workspace. */
export const projectDirFor = (workspace, app) => path.join(workspace, 'apps', `${app}-angular`);
