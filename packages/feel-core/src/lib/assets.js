import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const coreDir = path.join(packageRoot, 'assets', 'core');
// Fuente **neutral** de las skills: no se copia, se proyecta a cada harness (lib/harness.js).
export const skillsSourceDir = path.join(packageRoot, 'assets', 'skills');
export const agentsSourceDir = path.join(packageRoot, 'assets', 'agents');
export const schemaDir = path.join(coreDir, 'schema');
export const templatesDir = path.join(coreDir, 'templates');

// Nombres de archivo del DSL. Un archivo por pieza: la app, cada módulo, cada layout y cada página.
export const APP_FILE = 'app.feel.yaml';
export const MODULE_FILE = 'module.feel.yaml';
export const LAYOUT_SUFFIX = '.layout.feel.yaml';
export const PAGE_SUFFIX = '.page.feel.yaml';
export const FRAGMENT_SUFFIX = '.fragment.feel.yaml';

export function schemaPathFor(name) {
  return path.join(schemaDir, `${name}.schema.json`);
}

export function packageVersion() {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

// Versiones del DSL que entiende esta CLI: por definición, el enum del schema del manifiesto.
export function supportedDsl() {
  const schema = JSON.parse(fs.readFileSync(schemaPathFor('app'), 'utf8'));
  return Object.freeze([...schema.properties.feel.enum]);
}

/**
 * Archivos del payload que el workspace puede editar: `feel init --force` no los pisa
 * y `feel init --check` no los reporta como desfasados.
 */
export const CUSTOMIZABLE_PAYLOAD = [
  'README.md',
  'AGENTS.md',
  'CLAUDE.md',
  '.gitignore',
  '.gitattributes',
  'contracts/README.md',
  'specs/README.md',
  '.vscode/settings.json'
];

// Generadores conocidos: un paquete npm por framework, con CLI propia (`feel-react build specs/<app>`).
export const KNOWN_GENERATORS = {
  react: '@feel-system/feel-react',
  expo: '@feel-system/feel-expo',
  angular: '@feel-system/feel-angular',
  astro: '@feel-system/feel-astro'
};

/** Los generadores con `plan <app>`: enseñan en el visor los archivos del proyecto sin generarlo. */
export const PLANNERS = ['react', 'angular', 'astro', 'expo'].map((tech) => KNOWN_GENERATORS[tech].split('/')[1]);

export function isFeelWorkspace(dir) {
  return fs.existsSync(path.join(dir, 'schema', 'app.schema.json'));
}

/** Directorio de trabajo, exigiendo que sea un workspace feel. */
export function requireWorkspace() {
  const root = process.cwd();
  if (!isFeelWorkspace(root)) {
    throw new Error('Este directorio no es un workspace feel (falta schema/app.schema.json). Ejecuta `feel init` primero.');
  }
  return root;
}
