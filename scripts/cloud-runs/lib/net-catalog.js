// El catálogo de las redes que nets.js lanza en sandboxes. Se DERIVA del repo, sin listas a mano:
//   unit      el script `test` de cada paquete (node --test)
//   react     `react-check --app <app>` por cada app de packages/feel-react/fixtures/workspace (store y las sondas)
//   angular   `angular-check --app <app>` por cada una de esas mismas apps
//   parity    `parity-check --app <app>`: la misma app en React y en Angular, comparadas pantalla a pantalla
//   expo      `expo-check` de feel-expo (la más lenta: npm ci de Expo, export web, aceptación y prebuild)
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './sandbox.js';

// Por defecto medium (4 CPU, 8 GB): react-check instala un proyecto, construye con Vite y corre Playwright.
export const NET_SIZE = 'medium';
export const NET_SIZES = { 'feel-expo:expo-check': 'large' };

/** El tamaño de una red: el de su entrada en NET_SIZES (también con argumentos detrás) o NET_SIZE. */
export function sizeFor(id) {
  const key = Object.keys(NET_SIZES).find((candidate) => id === candidate || id.startsWith(`${candidate} `));
  return key ? NET_SIZES[key] : NET_SIZE;
}

const packageDirs = (root) => fs.readdirSync(path.join(root, 'packages'))
  .filter((dir) => fs.existsSync(path.join(root, 'packages', dir, 'package.json')))
  .sort();

/** Las apps del workspace de la fixture de feel-react (las que tienen app.feel.yaml). */
export function fixtureApps(root = REPO_ROOT) {
  const specs = path.join(root, 'packages', 'feel-react', 'fixtures', 'workspace', 'specs');
  if (!fs.existsSync(specs)) return [];
  return fs.readdirSync(specs).filter((name) => fs.existsSync(path.join(specs, name, 'app.feel.yaml'))).sort();
}

/**
 * Una red: su id (`<paquete>:<script>[ args]`), su grupo, la orden que la ejecuta desde la raíz del repo y las
 * herramientas globales que pide (`eas`: EAS CLI, requisito de expo-check).
 */
function net({ pkg, script, args = [], group, tools = [] }) {
  const id = [`${pkg}:${script}`, ...args].join(' ');
  const command = ['npm', 'run', script, '--workspace', `packages/${pkg}`, ...(args.length ? ['--', ...args] : [])];
  return { id, pkg, script, args, group, tools, command };
}

export function catalog(root = REPO_ROOT) {
  const nets = [];
  for (const pkg of packageDirs(root)) {
    const scripts = JSON.parse(fs.readFileSync(path.join(root, 'packages', pkg, 'package.json'), 'utf8')).scripts ?? {};
    if (scripts.test) nets.push(net({ pkg, script: 'test', group: 'unit' }));
    if (scripts['react-check']) for (const app of fixtureApps(root)) nets.push(net({ pkg, script: 'react-check', args: ['--app', app], group: 'react' }));
    if (scripts['angular-check']) for (const app of fixtureApps(root)) nets.push(net({ pkg, script: 'angular-check', args: ['--app', app], group: 'angular' }));
    if (scripts['parity-check']) for (const app of fixtureApps(root)) nets.push(net({ pkg, script: 'parity-check', args: ['--app', app], group: 'parity' }));
    if (scripts['expo-check']) nets.push(net({ pkg, script: 'expo-check', group: 'expo', tools: ['eas'] }));
  }
  const order = ['unit', 'react', 'angular', 'parity', 'expo'];
  return nets.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

/**
 * Las redes pedidas: por grupo (`unit`, `react`, `angular`, `parity`, `expo`, `all`) o por spec (`<paquete>:<script>[ args]`). Una spec que no
 * está en el catálogo es un error: se lanzaría a ciegas.
 */
export function selectNets({ groups = null, specs = null } = {}, nets = catalog()) {
  if (!groups?.length && !specs?.length) throw new Error('di qué redes: --group unit,react,angular,parity,expo,all o --nets "<paquete>:<script>[ args];…"');
  const chosen = [];
  for (const group of groups ?? []) {
    const found = group === 'all' ? nets : nets.filter((entry) => entry.group === group);
    if (!found.length) throw new Error(`grupo sin redes: ${group} (${[...new Set(nets.map((n) => n.group))].join(', ')}, all)`);
    chosen.push(...found);
  }
  for (const spec of specs ?? []) {
    const found = nets.find((entry) => entry.id === spec.trim());
    if (!found) throw new Error(`red desconocida: ${spec} (node scripts/cloud-runs/nets.js list)`);
    chosen.push(found);
  }
  return [...new Map(chosen.map((entry) => [entry.id, entry])).values()];
}

/**
 * El nombre corto de una red para su carpeta y su sandbox, con el paquete (dos `test` no chocan):
 * `feel-react:react-check --app store` → `react-react-check-store`, `feel-core:test` → `core-test`.
 */
export function netSlug(id) {
  const [pkg, rest] = id.split(':');
  return `${pkg.replace(/^feel-/, '')}-${rest.replace(/--app\s+/, '')}`.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
}
