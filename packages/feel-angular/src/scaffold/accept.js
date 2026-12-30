// Pruebas de aceptación: las pruebas, el servidor de mocks con estado y sus datos salen de feel-core (neutrales, derivadas del
// spec); aquí solo va lo de Angular: el adaptador (cuándo está lista la página, cómo se entra con una sesión, el texto del
// botón de confirmar) y la configuración de Playwright, que sirve la app construida contra el servidor de mocks (sin MSW).

import { ACCEPT_DIR, FIDELITY_EXCEPTIONS, FIDELITY_PLAN, MOCKS_PORT, acceptanceFiles, acceptanceLabels } from '@feel-system/feel-core/gen';
import { authOf } from './auth.js';
import { multiLocale } from './i18n.js';
import { ACCEPT_PORT } from './project.js';
import { HEADER, generated, seed, str } from './render.js';

function adapterFile(model) {
  const auth = authOf(model);
  const storage = auth?.token.storage === 'local' ? 'localStorage' : 'sessionStorage';
  // Con auth, el servidor de mocks guarda la sesión: la app la confirma al arrancar (auth.me) como con el backend.
  const serverSession = auth
    ? `
  await fetch(\`\${MOCKS_URL}/__feel/session\`, { method: 'POST', body: JSON.stringify({ roles, permissions, signedIn: true }) });`
    : '';
  const token = auth?.token.storage === 'cookie' ? 'null' : "'acceptance'";
  // Varios idiomas (D7): el selector del layout; elegir uno recarga la app en él.
  const locales = multiLocale(model);
  const labelKeys = [...acceptanceLabels(model), ...(locales ? ['language'] : [])];
  const chooseLocale = locales
    ? `

/** Switches the language with the selector of the layout: the app reloads in it. */
export async function chooseLocale(page: Page, locale: string) {
  await Promise.all([page.waitForEvent('load'), page.getByRole('combobox', { name: labels.language, exact: true }).first().selectOption(locale)]);
  await ready(page);
}`
    : '';
  return generated(
    `${ACCEPT_DIR}/adapter.ts`,
    `${HEADER(model.name)}// What the acceptance tests need to know about this Angular app; the tests themselves are neutral.
import type { Page } from '@playwright/test';
import { messages } from '../src/common/messages';

/** The stateful mock server the app is built against (see playwright.config.ts). */
export const MOCKS_URL = 'http://localhost:${MOCKS_PORT}';

/** Texts of the shared components the tests press. */
export const labels = { ${labelKeys.map((key) => `${key}: messages.${key}`).join(', ')} };

/** The page has loaded its route and its data. */
export async function ready(page: Page) {
  await page.waitForLoadState('networkidle');
}

/**
 * Enters with a session holding these roles and permissions: the persisted session store, written before any
 * script runs${auth ? ', and the same user in the session of the mock server' : ''}.
 */
export async function signIn(page: Page, roles: string[], permissions: string[] = []) {${serverSession}
  const session = { state: { user: { id: 'acceptance', name: 'Acceptance', roles, permissions }, token: ${token} }, version: 0 };
  await page.addInitScript((value) => ${storage}.setItem(${JSON.stringify(`${model.name}.session`)}, value), JSON.stringify(session));
}${chooseLocale}
`
  );
}

function configFile(model) {
  return generated(
    'playwright.config.ts',
    `${HEADER(model.name)}import { defineConfig, devices } from '@playwright/test';

// The app built against the stateful mock server (no MSW), one test at a time because the mock state
// is shared. \`npm run accept\`: the acceptance derived from the spec. \`npm run design:screens\`: screenshots
// for the design review against Figma (accept/design-screens/, width from FEEL_SCREEN_WIDTH).
export default defineConfig({
  testDir: './${ACCEPT_DIR}',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:${ACCEPT_PORT}', trace: 'retain-on-failure'${model.i18n ? `, locale: ${str(model.i18n.default)}` : ''} },
  projects: [
    { name: 'acceptance', testMatch: '**/*.accept.gen.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'design-screens', testMatch: 'design-screens.gen.ts', use: { ...devices['Desktop Chrome'] } },
    // The design fidelity gate: each page against its Figma frame, section by section (accept/design-fidelity/).
    { name: 'design-fidelity', testMatch: 'design-fidelity.gen.ts', timeout: 120_000, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node ${ACCEPT_DIR}/mock-server.mjs ${MOCKS_PORT}',
      port: ${MOCKS_PORT},
      reuseExistingServer: false, // a server left running answers with an older build
    },
    {
      command: 'node ${ACCEPT_DIR}/serve.mjs ${ACCEPT_PORT}', // builds the app only when something changed since the last time
      url: 'http://localhost:${ACCEPT_PORT}',
      timeout: 180_000,
      reuseExistingServer: false, // a server left running answers with an older build
    },
  ],
});
`
  );
}

/** Sirve la app construida para las pruebas, y solo la reconstruye si cambió algo de lo que sale: cada orden de Playwright la pedía de cero (F107). */
function serveFile(model) {
  return generated(
    `${ACCEPT_DIR}/serve.mjs`,
    `${HEADER(model.name)}// What the tests open: the app built against the stateful mock server (the "accept" configuration of angular.json), as a static server
// gives it. It is built again only when a file it is made of changed since the last build: node accept/serve.mjs <port>
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const OUT = 'dist-accept';
const STAMP = path.join(OUT, 'built-from.txt');
const TYPES = { '.css': 'text/css', '.gif': 'image/gif', '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

/** A digest of everything the build reads: the sources, the public files, the media of the mocks, the packages and their settings. */
function madeOf() {
  const digest = createHash('sha256');
  const add = (file) => {
    if (!fs.existsSync(file)) return;
    if (fs.statSync(file).isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) add(path.join(file, name));
      return;
    }
    digest.update(file.split(path.sep).join('/')).update('\\0').update(fs.readFileSync(file)).update('\\0');
  };
  const settings = fs.readdirSync('.').filter((name) => /^(angular|package|package-lock|tsconfig.*)\\.json$|^\\.postcssrc/.test(name)).sort();
  for (const entry of ['src', 'public', 'mocks', 'vendor', ...settings]) add(entry);
  return digest.digest('hex');
}

const now = madeOf();
if (!fs.existsSync(STAMP) || fs.readFileSync(STAMP, 'utf8') !== now) {
  fs.rmSync(OUT, { recursive: true, force: true });
  const { status } = spawnSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build', '--configuration', 'accept', '--output-path', OUT], { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
  fs.writeFileSync(STAMP, now);
}

const root = path.resolve(OUT, 'browser');
http
  .createServer((request, response) => {
    const asked = path.join(root, path.normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)));
    const found = asked.startsWith(root) && fs.existsSync(asked) && fs.statSync(asked).isFile();
    // An address of the app is its index.html; a file that is not there is missing.
    const file = found ? asked : path.join(root, 'index.html');
    if (!found && TYPES[path.extname(asked)] && path.extname(asked) !== '.html') return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  })
  .listen(Number(process.argv[2]));
`
  );
}

export function acceptFiles(model) {
  // feel-core pone la cabecera @generated en todo menos en los JSON (no admiten comentarios) y los PNG de los frames.
  const neutral = acceptanceFiles(model, { header: HEADER(model.name) }).map((file) => generated(file.path, file.content));
  // Las excepciones de la puerta de fidelidad son del agente: cada una, con su motivo (las revisa el revisor de diseño).
  const exceptions = neutral.some((file) => file.path === FIDELITY_PLAN) ? [seed(FIDELITY_EXCEPTIONS, '{\n  "exceptions": []\n}\n')] : [];
  return [...neutral, adapterFile(model), serveFile(model), configFile(model), ...exceptions];
}
