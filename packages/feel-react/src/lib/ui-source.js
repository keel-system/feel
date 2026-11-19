// De dónde obtiene el proyecto generado @feel-system/ui (`--ui`, guardado en feel-stack.json):
//   · registry: `^<versión>` desde npm (cuando el paquete esté publicado);
//   · vendor:   `npm pack` de la librería que acompaña a feel-react en <proyecto>/vendor/, y
//               `file:vendor/<tgz>`: se versiona con el proyecto y `npm i` funciona en cualquier máquina;
//   · link:     `file:<ruta a la carpeta de la librería>`: ve cada `npm run build` de feel-ui sin
//               reinstalar (desarrollo de feel; la ruta es de esta máquina).

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

export const UI_PACKAGE = '@feel-system/ui';
export const UI_MODES = ['registry', 'vendor', 'link'];
export const VENDOR_DIR = 'vendor';

const require = createRequire(import.meta.url);

/** La librería que acompaña a esta instalación de feel-react: carpeta, versión y nombre de su .tgz. */
export function locateUi() {
  const manifest = require.resolve(`${UI_PACKAGE}/package.json`);
  const { name, version } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  return { dir: path.dirname(manifest), version, tgz: `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz` };
}

/** ¿Está compilada? Sin feel.css ni el objeto de temas, el .tgz no serviría a ninguna app. */
export function assertCompiled(ui) {
  const missing = ['feel.css', 'theme/object.js'].filter((f) => !fs.existsSync(path.join(ui.dir, f)));
  if (missing.length) {
    throw new Error(`${UI_PACKAGE} no está compilado (falta ${missing.join(', ')} en ${ui.dir}): ejecuta \`npm run build\` en feel-system y repite.`);
  }
}

/** Lo que escribe package.json para @feel-system/ui según el modo. */
export function uiDependency(mode, ui, projectDir) {
  if (mode === 'vendor') return `file:${VENDOR_DIR}/${ui.tgz}`;
  if (mode === 'link') return `file:${path.relative(projectDir, ui.dir).split(path.sep).join('/')}`;
  return `^${ui.version}`;
}

/**
 * Empaqueta la librería en <proyecto>/vendor/ y retira los .tgz de otras versiones. `npm pack` es
 * reproducible: repetirlo con la misma librería deja el mismo archivo.
 */
export function vendorUi(ui, projectDir) {
  const dir = path.join(projectDir, VENDOR_DIR);
  fs.mkdirSync(dir, { recursive: true }); // npm pack no crea la carpeta de destino
  const quote = (p) => `"${p}"`;
  const result = spawnSync('npm', ['pack', quote(ui.dir), '--pack-destination', quote(dir), '--silent'], {
    encoding: 'utf8',
    shell: true
  });
  if (result.status !== 0) throw new Error(`npm pack de ${UI_PACKAGE} falló:\n${result.stdout}${result.stderr}`);
  const stale = fs.readdirSync(dir).filter((f) => f.startsWith(ui.tgz.replace(/-[^-]+\.tgz$/, '-')) && f.endsWith('.tgz') && f !== ui.tgz);
  for (const file of stale) fs.rmSync(path.join(dir, file));
  return { file: `${VENDOR_DIR}/${ui.tgz}`, removed: stale.map((f) => `${VENDOR_DIR}/${f}`) };
}
