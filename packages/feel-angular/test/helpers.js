// Los workspaces de prueba son los de feel-react: el mismo diseño, otro generador.
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export { feel, fixtureWorkspace, readyWorkspace } from '../../feel-react/test/helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CLI = path.join(here, '..', 'src', 'cli.js');
const env = { ...process.env, NO_COLOR: '1' };

export const feelAngular = (cwd, ...args) => {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
};
/** Igual, sin bloquear: para lanzar varias a la vez. */
export const feelAngularAsync = (cwd, ...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd, env }, (error, stdout, stderr) => resolve({ status: error ? 1 : 0, out: `${stdout}${stderr}` }));
  });

export const appDir = (ws, app) => path.join(ws, 'apps', `${app}-angular`);
export const projectDir = (ws) => appDir(ws, 'shop');
export const read = (ws, relative) => fs.readFileSync(path.join(projectDir(ws), relative), 'utf8');

export const feelCheck = (dir, ...args) => {
  const result = spawnSync(process.execPath, ['scripts/feel-check.js', ...args], { cwd: dir, encoding: 'utf8' });
  return { status: result.status, out: `${result.stdout}${result.stderr}`, errors: result.stderr.split('\n').filter((line) => line.startsWith('✖')) };
};

/** Cambia un archivo (null: lo quita), ejecuta `fn` y lo deja como estaba. */
export function changing(dir, file, change, fn) {
  const full = path.join(dir, file);
  const before = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  const after = change(before);
  if (after === before) throw new Error(`el sabotaje de ${file} no cambia nada`);
  try {
    if (after === null) fs.rmSync(full);
    else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, after);
    }
    return fn();
  } finally {
    if (before === null) fs.rmSync(full);
    else fs.writeFileSync(full, before);
  }
}

export function tree(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? tree(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });
}
