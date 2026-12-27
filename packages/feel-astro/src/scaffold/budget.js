// El límite de JavaScript por página: lo que un visitante descarga al abrirla, medido en el navegador contra la app compilada,
// con los datos y la sesión de la aceptación. Cada página en HTML se la gana aquí; subir el límite de una pide un motivo.

import { ACCEPT_DIR, screensPlan } from '@feel-system/feel-core/gen';
import { HEADER, generated, seed } from './render.js';

/** kB comprimidos por página. Medido en la fixture: de 89 (solo el layout) a 149 (tabla con filtros, formulario y modales). */
export const PAGE_BUDGET_KB = 175;

const EXCEPTIONS = `${ACCEPT_DIR}/javascript-budget.exceptions.json`;

export function budgetFiles(model) {
  const pages = screensPlan(model)
    .filter((screen) => !screen.open)
    .map(({ id, url, signIn, features }) => ({ id, url, signIn, features: features ?? null }));
  if (!pages.length) return [];
  const flags = pages.some((page) => page.features);
  const session = pages.some((page) => page.signIn);
  const test = `${HEADER(model.name)}// The JavaScript each page makes a visitor download, compressed (\`npm run js:budget\`). A block without client:load costs nothing: when a
// page goes over, look first for a block that could be HTML or a library that a component of src/common already replaces.
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { ready${session ? ', signIn' : ''} } from './adapter';
import { ${flags ? 'features, ' : ''}mocks } from './feel.gen';

const BUDGET_KB = ${PAGE_BUDGET_KB};

interface Exception { page: string; kb: number; reason: string }
const file = '${EXCEPTIONS}';
const exceptions = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { exceptions: Exception[] }).exceptions : [];

const pages: { id: string; url: string; signIn: { roles: string[]; permissions: string[] } | null; features: string[] | null }[] = [
${pages.map((page) => `  ${JSON.stringify(page)},`).join('\n')}
];

test.describe('javascript-budget', () => {
  test.beforeEach(async () => {
    await mocks.reset();
  });

  for (const entry of pages) {
    test(entry.id, async ({ page }) => {
      const sizes: Promise<number>[] = [];
      page.on('response', (response) => {
        if (/javascript/.test(response.headers()['content-type'] ?? '')) sizes.push(response.body().then((body) => gzipSync(body).length));
      });
${flags ? '      if (entry.features) await features(page, entry.features);\n' : ''}${session ? '      if (entry.signIn) await signIn(page, entry.signIn.roles, entry.signIn.permissions);\n' : ''}      await page.goto(entry.url);
      await ready(page);
      const kb = Math.round((await Promise.all(sizes)).reduce((sum, size) => sum + size, 0) / 1000);
      const limit = exceptions.find((e) => e.page === entry.id && e.reason.trim())?.kb ?? BUDGET_KB;
      console.log(\`javascript \${entry.id}: \${kb} kB of \${limit}\`);
      expect(kb, 'kB of compressed JavaScript').toBeLessThanOrEqual(limit);
    });
  }
});
`;
  return [generated(`${ACCEPT_DIR}/javascript-budget.gen.ts`, test), seed(EXCEPTIONS, '{\n  "exceptions": []\n}\n')];
}
