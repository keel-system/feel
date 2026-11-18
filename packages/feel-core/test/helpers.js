import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CLI = path.join(here, '..', 'src', 'cli.js');
export const FIXTURES = path.join(here, 'fixtures');

/** Ejecuta `feel …` en `cwd` y devuelve { status, out } (stdout + stderr, sin colores). */
export function feel(cwd, ...args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' }
  });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

/**
 * Workspace con una app `shop`, el contrato `catalog`, un módulo `catalog` y una página
 * `product-list`: el punto de partida de cada test.
 */
export function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-'));
  for (const args of [
    ['init'],
    ['new', 'shop'],
    ['contract', 'add', 'catalog', '--from', path.join(FIXTURES, 'catalog.openapi.yaml')],
    ['add', 'module', 'catalog'],
    ['add', 'page', 'catalog/product-list', '--route', '/', '--figma', 'https://www.figma.com/design/x?node-id=1-2']
  ]) {
    const { status, out } = feel(dir, ...args);
    if (status !== 0) throw new Error(`feel ${args.join(' ')} falló:\n${out}`);
  }
  return dir;
}

export const appDir = (ws) => path.join(ws, 'specs', 'shop');
export const pageFile = (ws, module, page) => path.join(appDir(ws), 'modules', module, 'pages', `${page}.page.feel.yaml`);

export function readYamlFile(file) {
  return YAML.parse(fs.readFileSync(file, 'utf8'));
}

export function writeYamlFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, YAML.stringify(data));
}

/** Modifica un YAML del workspace con una función sobre su contenido. */
export function editYaml(file, fn) {
  const data = readYamlFile(file);
  fn(data);
  writeYamlFile(file, data);
}
