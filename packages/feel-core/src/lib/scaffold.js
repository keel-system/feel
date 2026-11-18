import fs from 'node:fs';
import path from 'node:path';
import { templatesDir } from './assets.js';

export const NAME = /^[a-z][a-z0-9-]*$/;

export function assertName(value, what) {
  if (!NAME.test(value ?? '')) {
    throw new Error(`${what} «${value}» no es válido: en inglés y kebab-case (product-list, auth).`);
  }
}

/** product-list → Product list */
export function titleOf(name) {
  const words = name.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Lee una plantilla de assets/core/templates y sustituye sus marcadores __CLAVE__. */
export function renderTemplate(relative, vars) {
  const text = fs.readFileSync(path.join(templatesDir, relative), 'utf8');
  return text.replace(/__([A-Z_]+)__/g, (match, key) => (key in vars ? vars[key] : match));
}

/** Escribe un archivo nuevo; nunca pisa uno existente. Devuelve la ruta. */
export function writeNew(file, content) {
  if (fs.existsSync(file)) throw new Error(`Ya existe ${file}: no se sobrescribe.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}
