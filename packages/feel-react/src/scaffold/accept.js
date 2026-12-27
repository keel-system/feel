// Pruebas de aceptación: las pruebas, el servidor de mocks con estado y sus datos salen de feel-core
// (neutrales, derivadas del spec); aquí solo va lo de React: el adaptador (cuándo está lista la página,
// cómo se entra con una sesión, el texto del botón de confirmar) y la configuración de Playwright, que
// construye la app contra el servidor de mocks (sin MSW) y la sirve con `vite preview`.

import { ACCEPT_DIR, FIDELITY_EXCEPTIONS, FIDELITY_PLAN, MOCKS_PORT, acceptanceFiles, acceptanceLabels } from '@feel-system/feel-core/gen';
import { authOf } from './auth.js';
import { multiLocale } from './i18n.js';
import { HEADER, generated, seed, str } from './render.js';

export const ACCEPT_PORT = 4317;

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
    `${HEADER(model.name)}// What the acceptance tests need to know about this React app; the tests themselves are neutral.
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
      command: 'npx vite build --outDir dist-accept --emptyOutDir && npx vite preview --outDir dist-accept --port ${ACCEPT_PORT} --strictPort',
      url: 'http://localhost:${ACCEPT_PORT}',
      env: { VITE_API_BASE_URL: 'http://localhost:${MOCKS_PORT}', VITE_API_MOCKS: 'false' },
      timeout: 180_000,
      reuseExistingServer: false, // a server left running answers with an older build
    },
  ],
});
`
  );
}

export function acceptFiles(model) {
  // feel-core pone la cabecera @generated en todo menos en los JSON (no admiten comentarios) y los PNG de los frames.
  const neutral = acceptanceFiles(model, { header: HEADER(model.name) }).map((file) => generated(file.path, file.content));
  // Las excepciones de la puerta de fidelidad son del agente: cada una, con su motivo (las revisa el revisor de diseño).
  const exceptions = neutral.some((file) => file.path === FIDELITY_PLAN) ? [seed(FIDELITY_EXCEPTIONS, '{\n  "exceptions": []\n}\n')] : [];
  return [...neutral, adapterFile(model), configFile(model), ...exceptions];
}
