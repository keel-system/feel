// Aceptación: las pruebas, el servidor de mocks con estado y sus datos salen de feel-core (neutrales, derivadas del spec),
// con `served`: la app la sirve un servidor propio que pide a la API bajo /api. Aquí va lo de Astro: el adaptador (cuándo
// responden las islas, cómo se entra con una sesión) y la configuración de Playwright, que compila la app y la arranca.

import { ACCEPT_DIR, FIDELITY_EXCEPTIONS, FIDELITY_PLAN, MOCKS_PORT, acceptanceFiles, acceptanceLabels } from '@feel-system/feel-core/gen';
import { multiLocale } from '@feel-system/feel-core/gen/code';
import { mediaFiles } from '@feel-system/feel-react/shared';
import { budgetFiles } from './budget.js';
import { guardsWithoutAuth, serverAuth, userCookieName } from './session.js';
import { HEADER, generated, seed, str } from './render.js';

export const ACCEPT_PORT = 4317;
const ORIGIN = `http://localhost:${ACCEPT_PORT}`;

function adapterFile(model) {
  const { auth } = model;
  // Sin `me` que preguntar, quién entró lo dice una cookie de la app.
  const keepsUser = auth ? !serverAuth(model).ops.me : guardsWithoutAuth(model);
  // El servidor de mocks guarda la sesión; la cookie de la app solo dice que hay una.
  const cookieSession = auth?.token.storage === 'cookie';
  const locales = multiLocale(model);
  const cookies = [
    auth ? `{ name: ${str(`${model.name}.session`)}, value: '${cookieSession ? '1' : 'acceptance'}', url: '${ORIGIN}', httpOnly: true }` : null,
    keepsUser ? `{ name: ${str(userCookieName(model))}, value: encodeURIComponent(JSON.stringify(user)), url: '${ORIGIN}' }` : null
  ].filter(Boolean);
  const signInLines = [
    auth ? "  await fetch(`${MOCKS_URL}/__feel/session`, { method: 'POST', body: JSON.stringify({ roles, permissions, signedIn: true }) });" : null,
    keepsUser ? "  const user = { id: 'acceptance', name: 'Acceptance', roles, permissions };" : null,
    cookies.length ? `  await page.context().addCookies([${cookies.join(', ')}]);` : '  void page;\n  void roles;\n  void permissions;'
  ].filter(Boolean);
  const labelKeys = [...acceptanceLabels(model), ...(locales ? ['language'] : [])];
  return generated(
    `${ACCEPT_DIR}/adapter.ts`,
    `${HEADER(model.name)}// What the acceptance tests need to know about this Astro app; the tests themselves are neutral.
import type { Page } from '@playwright/test';
import { messages } from '../src/common/messages';

/** The stateful mock server the app asks (see playwright.config.ts). */
export const MOCKS_URL = 'http://localhost:${MOCKS_PORT}';

/** Texts of the shared components the tests press. */
export const labels = { ${labelKeys.map((key) => `${key}: messages.${key}`).join(', ')} };

/** The page has loaded its data and its islands answer. */
export async function ready(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
}

/** Enters with a session holding these roles and permissions: ${[auth ? 'its cookie, and its user in the mock server' : null, keepsUser ? 'the cookie that says who it is' : null].filter(Boolean).join('; ') || 'this app has no private pages'}. */
export async function signIn(page: Page, roles: string[], permissions: string[] = []) {
${signInLines.join('\n')}
}${locales ? `

/** Switches the language with the selector of the layout: the app reloads in it. */
export async function chooseLocale(page: Page, locale: string) {
  await Promise.all([page.waitForEvent('load'), page.getByRole('combobox', { name: labels.language, exact: true }).first().selectOption(locale)]);
  await ready(page);
}` : ''}
`
  );
}

const configFile = (model) =>
  generated(
    'playwright.config.ts',
    `${HEADER(model.name)}import { defineConfig, devices } from '@playwright/test';

// The built app against the stateful mock server, one test at a time because the mock state is shared. \`npm run accept\`: the
// acceptance derived from the spec. \`npm run design:screens\`: screenshots for the design review against Figma
// (accept/design-screens/, width from FEEL_SCREEN_WIDTH).
export default defineConfig({
  testDir: './${ACCEPT_DIR}',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: '${ORIGIN}', trace: 'retain-on-failure'${model.i18n ? `, locale: ${str(model.i18n.default)}` : ''} },
  projects: [
    { name: 'acceptance', testMatch: '**/*.accept.gen.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'design-screens', testMatch: 'design-screens.gen.ts', use: { ...devices['Desktop Chrome'] } },
    // The design fidelity gate: each page against its Figma frame, section by section (accept/design-fidelity/).
    { name: 'design-fidelity', testMatch: 'design-fidelity.gen.ts', timeout: 120_000, use: { ...devices['Desktop Chrome'] } },
    // The JavaScript each page downloads (accept/javascript-budget.exceptions.json).
    { name: 'javascript-budget', testMatch: 'javascript-budget.gen.ts', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node ${ACCEPT_DIR}/mock-server.mjs ${MOCKS_PORT}',
      port: ${MOCKS_PORT},
      reuseExistingServer: false, // a server left running answers with an older build
    },
    {
      command: 'npx astro build --outDir dist-accept && node dist-accept/server/entry.mjs',
      port: ${ACCEPT_PORT},
      env: { PORT: '${ACCEPT_PORT}', HOST: 'localhost', API_URL: 'http://localhost:${MOCKS_PORT}'${model.media?.length ? ", FEEL_MEDIA: 'true'" : ''} },
      timeout: 180_000,
      reuseExistingServer: false, // a server left running answers with an older build
    },
  ],
});
`
  );

export function acceptFiles(model) {
  // feel-core pone la cabecera @generated en todo menos en los JSON (no admiten comentarios) y los PNG de los frames.
  // feel-core pone la cabecera @generated en todo menos en los JSON (no admiten comentarios) y los PNG de los frames.
  const neutral = acceptanceFiles(model, { header: HEADER(model.name), served: { api: '/api', origin: ORIGIN } })
    .map((file) => generated(file.path, file.content));
  // Las excepciones de la puerta de fidelidad son del agente: cada una, con su motivo (las revisa el revisor de diseño).
  const exceptions = neutral.some((file) => file.path === FIDELITY_PLAN) ? [seed(FIDELITY_EXCEPTIONS, '{\n  "exceptions": []\n}\n')] : [];
  return [...neutral, adapterFile(model), configFile(model), ...exceptions, ...budgetFiles(model), ...mediaFiles(model)];
}
