// Pruebas de aceptación: las pruebas, el servidor de mocks con estado y sus datos salen de feel-core
// (neutrales, derivadas del spec); aquí solo va lo de React: el adaptador (cuándo está lista la página,
// cómo se entra con una sesión, el texto del botón de confirmar) y la configuración de Playwright, que
// construye la app contra el servidor de mocks (sin MSW) y la sirve con `vite preview`.

import { ACCEPT_DIR, MOCKS_PORT, acceptanceFiles, acceptanceLabels } from '@feel-system/feel-core/gen';
import { authOf } from './auth.js';
import { HEADER, generated } from './render.js';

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
  return generated(
    `${ACCEPT_DIR}/adapter.ts`,
    `${HEADER(model.name)}// What the acceptance tests need to know about this React app; the tests themselves are neutral.
import type { Page } from '@playwright/test';
import { messages } from '../src/common/messages';

/** The stateful mock server the app is built against (see playwright.config.ts). */
export const MOCKS_URL = 'http://localhost:${MOCKS_PORT}';

/** Texts of the shared components the tests press. */
export const labels = { ${acceptanceLabels(model).map((key) => `${key}: messages.${key}`).join(', ')} };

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
}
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
  use: { baseURL: 'http://localhost:${ACCEPT_PORT}', trace: 'retain-on-failure' },
  projects: [
    { name: 'acceptance', testMatch: '**/*.accept.gen.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'design-screens', testMatch: 'design-screens.gen.ts', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node ${ACCEPT_DIR}/mock-server.mjs ${MOCKS_PORT}',
      port: ${MOCKS_PORT},
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npx vite build --outDir dist-accept --emptyOutDir && npx vite preview --outDir dist-accept --port ${ACCEPT_PORT} --strictPort',
      url: 'http://localhost:${ACCEPT_PORT}',
      env: { VITE_API_BASE_URL: 'http://localhost:${MOCKS_PORT}', VITE_API_MOCKS: 'false' },
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
`
  );
}

export function acceptFiles(model) {
  // feel-core pone la cabecera @generated en todo menos en mocks.gen.json (JSON no admite comentarios).
  const neutral = acceptanceFiles(model, { header: HEADER(model.name) }).map((file) => generated(file.path, file.content));
  return [...neutral, adapterFile(model), configFile(model)];
}
