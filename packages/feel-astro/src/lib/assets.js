import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Carpeta de assets del paquete (payload del agente, S5). */
export const assetsDir = path.join(packageRoot, 'assets');

export const GENERATOR = 'feel-astro';
// Versiones del DSL feel que este generador sabe traducir.
export const SUPPORTED_DSL = Object.freeze(['0.1', '0.2', '0.3']);
export const SKILL = 'feel-generate-astro';

export function packageVersion() {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

/** Carpeta del proyecto generado: apps/<app>-astro/ dentro del workspace. */
export const projectDirFor = (workspace, app) => path.join(workspace, 'apps', `${app}-astro`);
