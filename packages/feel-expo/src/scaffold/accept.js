// Aceptación web (E6): las pruebas, el servidor de mocks y sus datos salen de feel-core, neutrales y derivadas del
// spec; aquí va lo del móvil. La app se exporta para la web (`expo export -p web`) contra el servidor de mocks y se
// prueba en Chromium con el tamaño de un teléfono. React Native Web traduce `role` y `aria-*` a ARIA, así que las
// pruebas por rol y etiqueta valen; lo que en el móvil se pinta de otro modo (la tabla es una lista de tarjetas, un
// `<select>` es una hoja con opciones, no hay migas ni título de pestaña) lo escribe el dialecto (`MOBILE_DIALECT`).

import { ACCEPT_DIR, MOCKS_PORT, acceptanceFiles, acceptanceLabels } from '@feel-system/feel-core/gen';
import { authOf } from '@feel-system/feel-react/shared';
import { HEADER, generated, str } from './render.js';

export const ACCEPT_PORT = 4317;
/** Carpeta del export web de la aceptación (fuera de `dist/`, que es el de `npm run export:web`). */
export const ACCEPT_DIST = 'dist-accept';
/** Ancho de un teléfono (CSS px): el de las pruebas y el de las capturas para la revisión de diseño. */
export const PHONE = { width: 412, height: 915 };
/** El tsconfig de las pruebas de aceptación y de la configuración de Playwright (corren en Node). */
export const ACCEPT_TSCONFIG = 'tsconfig.accept.json';

const q = (text) => JSON.stringify(text);

const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', txt: 'text/plain' };
const mimeOf = (name) => MIME[name.split('.').pop()?.toLowerCase()] ?? 'application/octet-stream';

/** Rellenar un campo: las elecciones abren una hoja de opciones y un archivo se elige con el selector del sistema. */
function fillCode(step, scope) {
  const control = `field(${scope}, ${q(step.fill)})`;
  if (step.kind === 'select') return `await pickFirst(${control});`;
  if (step.kind === 'next') return `await pickNext(${control});`;
  if (step.kind === 'option') return `await chooseOption(${control}, ${q(step.option ?? step.value)});`;
  if (step.kind === 'search') return `await pickSearched(${control});`;
  if (step.kind === 'file') {
    // En la web, expo-document-picker / expo-image-picker abren el selector de archivos del navegador.
    return `await Promise.all([page.waitForEvent('filechooser').then((chooser) => chooser.setFiles({ name: ${q(step.value)}, mimeType: ${q(mimeOf(step.value))}, buffer: Buffer.from('feel') })), ${control}.click()]);
    await expect(${scope}.getByText(${q(step.value)}, { exact: true })).toBeVisible();`;
  }
  return undefined;
}

/** Los pasos que en el móvil se escriben de otro modo; `undefined`: como en la web, `null`: no tiene equivalente. */
function mobileStep(step, scope) {
  // La cabecera nativa también es un h1 con el título: vale cualquiera de los dos.
  if (step.heading) return `await expect(page.getByRole('heading', { level: 1, name: ${q(step.heading)} }).filter({ visible: true }).first()).toBeVisible();`;
  // Un teléfono no tiene título de pestaña ni <html lang> (el idioma es el del teléfono).
  if (step.title !== undefined || step.lang) return null;
  // La tabla es una lista de tarjetas (role=listitem): el campo con su etiqueta, la primera columna como título y las
  // ordenables en una barra de botones encima (aria-selected y una flecha en la que ordena).
  if (step.columnheader) return `await expect(column(page, ${q(step.columnheader)})).toBeVisible();`;
  if (step.noColumnheader) return `await expect(page.getByText(${q(step.noColumnheader)}, { exact: true }).filter({ visible: true })).toHaveCount(0);`;
  if (step.cell) return `await expect(page.getByText(${q(step.cell)}, { exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.sortBy) return `await page.getByRole('button', { name: ${q(step.sortBy)}, exact: true }).click();`;
  if (step.sorted) {
    const chip = `page.getByRole('button', { name: ${q(step.sorted)}, exact: true })`;
    return `await expect(${chip}).toHaveAttribute('aria-selected', 'true');
    await expect(${chip}).toContainText(${q(step.direction === 'desc' ? '↓' : '↑')});`;
  }
  if (step.firstRow) return `await expect(page.getByRole('listitem').filter({ visible: true }).first()).toContainText(${q(step.firstRow)});`;
  if (step.selectRow) return `await page.getByRole('listitem').filter({ hasText: ${q(step.selectRow)} }).first().getByRole('checkbox').click();`;
  if (step.fill) return fillCode(step, scope);
  // Una elección vacía no tiene value: su texto accesible (aria-valuetext) está vacío.
  if (step.emptyField) return `await expectEmpty(field(${scope}, ${q(step.emptyField)}));`;
  // Una colección sin fin pide más con su botón (o, en una pantalla que solo es la lista, al llegar al final).
  if (step.scrollEnd) return `await action(page, labels.loadMore).click();`;
  return undefined;
}

/**
 * Cómo se escriben los pasos de la aceptación neutral con las vistas del móvil (feel-core: `acceptanceFiles`,
 * `dialect`). Las migas no existen en el móvil (la cabecera nativa lleva el título y el botón atrás): sus casos no
 * se generan.
 */
export const MOBILE_DIALECT = {
  screenWidth: PHONE.width,
  adapter: ['chooseOption', 'column', 'expectEmpty', 'pickFirst', 'pickNext', 'pickSearched'],
  skipCase: (c) => c.steps.some((step) => step.crumb || step.openCrumb),
  step: mobileStep
};

/** Textos de los componentes del móvil que pulsan las pruebas, además de los comunes (acceptanceLabels). */
const MOBILE_LABELS = ['done', 'loadMore'];

function adapterFile(model) {
  const auth = authOf(model);
  // Dónde guarda la sesión la app en la web (src/common/lib/storage.ts): en memoryStorage (la sesión del navegador)
  // o en appStorage (MMKV, que en la web es localStorage con la clave «<id>\<nombre>»).
  const local = auth?.token.storage === 'local';
  const storage = local ? 'localStorage' : 'sessionStorage';
  const key = local ? `${model.name}\\${model.name}.session` : `${model.name}.session`;
  const serverSession = auth
    ? `
  await fetch(\`\${MOCKS_URL}/__feel/session\`, { method: 'POST', body: JSON.stringify({ roles, permissions, signedIn: true }) });`
    : '';
  const token = auth?.token.storage === 'cookie' ? 'null' : "'acceptance'";
  const locales = (model.i18n?.locales.length ?? 0) > 1;
  const chooseLocale = locales
    ? `

/**
 * The phone in another language: the app reads it once at launch (expo-localization, navigator.languages on the
 * web), so the language is set before any script runs and the app starts again.
 */
export async function chooseLocale(page: Page, locale: string) {
  await page.addInitScript((value) => Object.defineProperty(navigator, 'languages', { get: () => [value] }), locale);
  await page.reload();
  await ready(page);
}`
    : '';
  return generated(
    `${ACCEPT_DIR}/adapter.ts`,
    `${HEADER(model.name)}// What the acceptance tests need to know about this Expo app (exported for the web); the tests themselves are neutral.
import { expect, type Locator, type Page } from '@playwright/test';
import { messages } from '../src/common/messages';

/** The stateful mock server the app is built against (see playwright.config.ts). */
export const MOCKS_URL = 'http://localhost:${MOCKS_PORT}';

/** Texts of the shared components the tests press. */
export const labels = { ${[...new Set([...acceptanceLabels(model), ...MOBILE_LABELS])].map((key) => `${key}: messages.${key}`).join(', ')} };

/** A column of a table, which on a phone is a list of cards: its label on each card or its sort button. */
export const column = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).or(page.getByRole('button', { name: label, exact: true })).filter({ visible: true }).first();

/** Where the options of a choice are: a radio group on screen, or the sheet that its box opens. */
async function optionsOf(control: Locator): Promise<{ within: Locator; options: Locator }> {
  if ((await control.getAttribute('role')) !== 'radiogroup') await control.click();
  const within = (await control.getAttribute('role')) === 'radiogroup' ? control : control.page().getByRole('dialog').last();
  return { within, options: within.getByRole('radio').or(within.getByRole('checkbox')) };
}

/** Picks an option: a single choice closes its sheet; a multiple one is closed with its button. */
async function pick(within: Locator, option: Locator) {
  await option.click();
  if ((await option.getAttribute('role')) === 'checkbox') await within.getByRole('button', { name: labels.done, exact: true }).click();
}

/** Picks the first option of a choice (waiting for options that load from an operation). */
export async function pickFirst(control: Locator) {
  const { within, options } = await optionsOf(control);
  await pick(within, options.first());
}

/** Picks an option other than the current one (to change a choice that others depend on). */
export async function pickNext(control: Locator) {
  const { within, options } = await optionsOf(control);
  await pick(within, options.and(within.locator('[aria-checked="false"]')).first());
}

/** Picks the option with this text. */
export async function chooseOption(control: Locator, label: string) {
  const { within, options } = await optionsOf(control);
  await pick(within, options.filter({ hasText: label }).first());
}

/** Picks the first option of a searchable choice: the ones it lists or, if it searches, those it finds for a letter. */
export async function pickSearched(control: Locator) {
  const { within, options } = await optionsOf(control);
  if (!(await options.first().isVisible())) await within.getByRole('searchbox').fill('a');
  await pick(within, options.first());
}

/** A control without a value: an empty text box, or a choice whose accessible value (aria-valuetext) is empty. */
export async function expectEmpty(control: Locator) {
  const value = () =>
    control.evaluate((element) =>
      element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : (element.getAttribute('aria-valuetext') ?? ''),
    );
  await expect.poll(value).toBe('');
}

/** The screen has loaded its route and its data. */
export async function ready(page: Page) {
  await page.waitForLoadState('networkidle');
}

/**
 * Enters with a session holding these roles and permissions: the persisted session store, written before any
 * script runs${auth ? ', and the same user in the session of the mock server' : ''}.
 */
export async function signIn(page: Page, roles: string[], permissions: string[] = []) {${serverSession}
  const session = { state: { user: { id: 'acceptance', name: 'Acceptance', roles, permissions }, token: ${token} }, version: 0 };
  await page.addInitScript(([key, value]) => ${storage}.setItem(key, value), [${q(key)}, JSON.stringify(session)]);
}${chooseLocale}
`
  );
}

function configFile(model) {
  return generated(
    'playwright.config.ts',
    `${HEADER(model.name)}import { defineConfig, devices } from '@playwright/test';

// The app exported for the web against the stateful mock server, on a phone-sized Chromium, one test at a time
// because the mock state is shared. \`npm run accept\`: the acceptance derived from the spec. \`npm run design:screens\`:
// screenshots for the design review against Figma (accept/design-screens/, width from FEEL_SCREEN_WIDTH).
const phone = { ...devices['Desktop Chrome'], viewport: { width: ${PHONE.width}, height: ${PHONE.height} } };

export default defineConfig({
  testDir: './${ACCEPT_DIR}',
  // The tests run in Node: ${ACCEPT_TSCONFIG} swaps the native modules that the shared texts import for stubs.
  tsconfig: './${ACCEPT_TSCONFIG}',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:${ACCEPT_PORT}', trace: 'retain-on-failure'${model.i18n ? `, locale: ${str(model.i18n.default)}` : ''} },
  projects: [
    { name: 'acceptance', testMatch: '**/*.accept.gen.ts', use: phone },
    { name: 'design-screens', testMatch: 'design-screens.gen.ts', use: phone },
  ],
  webServer: [
    {
      command: 'node ${ACCEPT_DIR}/mock-server.mjs ${MOCKS_PORT}',
      port: ${MOCKS_PORT},
      reuseExistingServer: false, // a server left running answers with an older build
    },
    {
      command: 'npx expo export -p web --output-dir ${ACCEPT_DIST} && node ${ACCEPT_DIR}/web-server.mjs ${ACCEPT_DIST} ${ACCEPT_PORT}',
      url: 'http://localhost:${ACCEPT_PORT}',
      env: { EXPO_PUBLIC_API_BASE_URL: 'http://localhost:${MOCKS_PORT}', EXPO_PUBLIC_API_MOCKS: 'false' },
      timeout: 300_000,
      reuseExistingServer: false, // a server left running answers with an older build
    },
  ],
});
`
  );
}

/** Sirve el export web como una SPA: lo que no es un archivo es index.html (`expo serve` no lo hace con output single). */
function webServerFile(model) {
  return generated(
    `${ACCEPT_DIR}/web-server.mjs`,
    `${HEADER(model.name)}// Serves a web export as a single-page app: any path that is not a file gets index.html.
// Usage: node accept/web-server.mjs <dir> <port>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? ${ACCEPT_PORT});
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };

http
  .createServer((request, response) => {
    let file = path.join(root, decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  })
  .listen(port, () => console.log(\`web export of \${root} on http://localhost:\${port}\`));
`
  );
}

/**
 * Las pruebas corren en Node, con sus tipos y no con los de la app: su propio tsconfig. El adaptador lee los textos
 * de `messages.ts`, que con varios idiomas importa `expo-localization` (código nativo): `paths` lo cambia por un
 * sustituto con el idioma por defecto, el de las pruebas. También mira `app.config.ts`, que corre en Node (lee el
 * entorno y, con push, si existe `google-services.json`) y no en el teléfono.
 */
function tsconfigFiles(model) {
  const stub = `${ACCEPT_DIR}/stubs/expo-localization.ts`;
  const locale = model.i18n?.default ?? 'en';
  return [
    generated(
      ACCEPT_TSCONFIG,
      `${JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2023',
            lib: ['ES2023', 'DOM'],
            module: 'ESNext',
            moduleResolution: 'bundler',
            types: ['node'],
            strict: true,
            skipLibCheck: true,
            noEmit: true,
            resolveJsonModule: true,
            paths: { 'expo-localization': [`./${stub}`] }
          },
          include: ['app.config.ts', 'playwright.config.ts', `${ACCEPT_DIR}/**/*.ts`]
        },
        null,
        2
      )}\n`
    ),
    generated(
      stub,
      `${HEADER(model.name)}// expo-localization for the tests, which run in Node: the phone speaks the default language of the app.
export const getLocales = () => [{ languageTag: ${str(locale)}, languageCode: ${str(locale.split('-')[0])} }];
`
    )
  ];
}

export function acceptFiles(model) {
  // feel-core pone la cabecera @generated en todo menos en mocks.gen.json (JSON no admite comentarios).
  const neutral = acceptanceFiles(model, { header: HEADER(model.name), dialect: MOBILE_DIALECT }).map((file) => generated(file.path, file.content));
  return [...neutral, adapterFile(model), configFile(model), webServerFile(model), ...tsconfigFiles(model)];
}
