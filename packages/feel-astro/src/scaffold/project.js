// Archivos raíz del proyecto: package.json, astro.config.mjs, TypeScript, ESLint, entorno y la prueba de las guardas.

import { MOCKS_PORT } from '@feel-system/feel-core/gen';
import { DEPENDENCIES, DEV_DEPENDENCIES, versionsOf } from '../lib/stack-catalog.js';
import { usesFeatures } from '@feel-system/feel-core/gen/code';
import { redirects } from './pages.js';
import { HEADER, generated, str } from './render.js';

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function packageJson(model, uiDependency) {
  return {
    name: `${model.name}-astro`,
    private: true,
    version: model.app.version,
    type: 'module',
    engines: { node: '^22.23.4 || >=24' },
    scripts: {
      dev: 'astro dev',
      build: 'npm run typecheck && astro build',
      start: 'node dist/server/entry.mjs',
      typecheck: 'astro check && tsc --noEmit -p tsconfig.accept.json',
      lint: 'eslint .',
      test: 'vitest run',
      mocks: `node accept/mock-server.mjs ${MOCKS_PORT}`,
      'feel:check': 'node scripts/feel-check.js',
      'feel:catalog': 'node scripts/feel-check.js --write-catalog',
      // El navegador no es un paquete npm: lo descarga la primera ejecución (después, `install` sale al momento).
      preaccept: 'playwright install chromium',
      accept: 'playwright test --project acceptance',
      'predesign:screens': 'playwright install chromium',
      'design:screens': 'playwright test --project design-screens',
      'predesign:fidelity': 'playwright install chromium',
      'design:fidelity': 'playwright test --project design-fidelity',
      'prejs:budget': 'playwright install chromium',
      'js:budget': 'playwright test --project javascript-budget'
    },
    dependencies: { ...versionsOf(DEPENDENCIES), ...(uiDependency ? { '@feel-system/ui': uiDependency } : {}) },
    devDependencies: versionsOf(DEV_DEPENDENCIES)
  };
}

const tsconfig = {
  extends: 'astro/tsconfigs/strict',
  include: ['.astro/types.d.ts', 'src'],
  compilerOptions: {
    jsx: 'react-jsx',
    jsxImportSource: 'react',
    noUncheckedIndexedAccess: true,
    noUnusedLocals: true,
    noFallthroughCasesInSwitch: true
  }
};

/** Las pruebas de la aceptación son de Node y del navegador, y las comparten todos los generadores web. */
const tsconfigAccept = {
  extends: 'astro/tsconfigs/strict',
  include: ['.astro/types.d.ts', 'accept/**/*.ts', 'playwright.config.ts'],
  compilerOptions: { jsx: 'react-jsx', jsxImportSource: 'react', types: ['node'] }
};

function astroConfig(model) {
  const moved = Object.entries(redirects(model));
  const media = model.media?.length > 0;
  return `${HEADER(model.name)}import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
${media ? "import { feelMedia } from './astro.feel-media.mjs';\n" : ''}
export default defineConfig({
  // The menu, the session, the language and the flags are of each request: every page renders on demand.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()${media ? ', feelMedia()' : ''}],
  devToolbar: { enabled: false },
  // src/middleware.ts checks where a request comes from (isOwnRequest). The check of Astro compares with its own address,
  // which behind a proxy is localhost: it would refuse the uploads of the app.
  security: { checkOrigin: false },${moved.length ? `
  redirects: {
${moved.map(([from, to]) => `    ${str(from)}: { status: 302, destination: ${str(to)} },`).join('\n')}
  },` : ''}
  vite: { plugins: [tailwindcss()] },
});
`;
}

/** Las imágenes de los ejemplos de los contratos: se sirven en desarrollo y en la aceptación, y nunca se publican. */
const mediaIntegration = (header) => `${header}import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const MEDIA = fileURLToPath(new URL('./mocks/feel-media', import.meta.url));
const TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif' };

/**
 * The images of the contract examples (/feel-media/<service>/<file>), which the mocks name: served in development, and copied
 * to the build only for the acceptance (FEEL_MEDIA=true). A normal build never publishes them.
 */
export function feelMedia() {
  return {
    name: 'feel-media',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/feel-media', (request, response, next) => {
          const file = path.join(MEDIA, decodeURIComponent((request.url ?? '').split('?')[0]));
          if (!file.startsWith(MEDIA + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
          response.setHeader('content-type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
          fs.createReadStream(file).pipe(response);
        });
      },
      'astro:build:done': ({ dir }) => {
        if (process.env.FEEL_MEDIA === 'true') fs.cpSync(MEDIA, path.join(fileURLToPath(dir), 'feel-media'), { recursive: true });
      },
    },
  };
}
`;

const eslintConfig = (model) => `${HEADER(model.name)}import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import boundaries from 'eslint-plugin-boundaries';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Architecture boundaries: pages → modules → common → api. A module never imports another module.
export default tseslint.config(
  { ignores: ['dist', 'dist-accept', '.astro', 'test-results', 'accept/mock-server.mjs', 'accept/design-fidelity', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  // TypeScript already knows which names exist, also those of the browser and of Node.
  { files: ['src/**/*.{ts,tsx,astro}'], rules: { 'no-undef': 'off' } },
  { files: ['scripts/**/*.js', '*.{js,mjs}'], languageOptions: { globals: globals.node } },
  { files: ['src/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
  { files: ['src/**/*.tsx'], ...jsxA11y.configs.recommended },
  {
    files: ['src/**/*.{ts,tsx,astro}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.astro'] } },
      'boundaries/elements': [
        { type: 'test', pattern: 'src/test' },
        { type: 'route', pattern: 'src/pages' },
        { type: 'server', pattern: 'src/server' },
        { type: 'theme', pattern: 'src/app' },
        { type: 'module', pattern: 'src/modules/*', capture: ['name'] },
        { type: 'common', pattern: 'src/common' },
        { type: 'api', pattern: 'src/api/*', capture: ['service'] },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: ['test', 'route'] } }, allow: { to: { element: { type: ['route', 'server', 'theme', 'module', 'common', 'api'] } } } },
            { from: { element: { type: 'server' } }, allow: { to: { element: { type: ['server', 'common', 'api'] } } } },
            {
              from: { element: { type: 'module' } },
              allow: {
                to: [
                  { element: { type: 'module', captured: { name: '{{ from.element.captured.name }}' } } },
                  { element: { type: ['common', 'api'] } },
                ],
              },
              message: 'A module only imports itself, common and api. Share code by moving it to src/common.',
            },
            { from: { element: { type: 'common' } }, allow: { to: { element: { type: ['common', 'api', 'theme'] } } } },
            { from: { element: { type: 'api' } }, allow: { to: { element: { type: ['api', 'common'] } } } },
          ],
        },
      ],
    },
  },
);
`;

function guardsTest(model) {
  const pathOf = (ref) => (ref ? (model.page(ref)?.path ?? null) : null);
  const [login, forbidden] = [pathOf(model.routing.login), pathOf(model.routing.forbidden)];
  return `${HEADER(model.name)}import { describe, expect, it } from 'vitest';
import { guard, isOwnRequest } from '../server/guards';

const page = (roles: string[] = [], permissions: string[] = []) => ({ exists: () => true, access: { authenticated: true, roles, permissions } });
const user = { id: '1', name: 'Ada', roles: ['editor'], permissions: ['orders:read'] };
const REFUSED = ${forbidden ? `{ redirect: ${str(forbidden)} }` : "'not-found'"};

describe('guard', () => {
  it('lets anyone into a public page', () => {
    expect(guard({ ...page(), access: { ...page().access, authenticated: false } }, null, '/')).toBe('render');
  });

  it('stops an anonymous visitor at an authenticated page', () => {
    expect(guard(page(), null, '/private?q=1')).toEqual(${login ? `{ redirect: '${login}?redirect=%2Fprivate%3Fq%3D1' }` : "'not-found'"});
  });

  it('requires one of the roles and all the permissions', () => {
    expect(guard(page(['admin']), user, '/')).toEqual(REFUSED);
    expect(guard(page(['admin', 'editor']), user, '/')).toBe('render');
    expect(guard(page([], ['orders:read', 'orders:write']), user, '/')).toEqual(REFUSED);
    expect(guard(page(['editor'], ['orders:read']), user, '/')).toBe('render');
  });

  it('does not show a page whose flag is off', () => {
    expect(guard({ ...page(), exists: () => false }, user, '/')).toBe('not-found');
  });
});

describe('isOwnRequest', () => {
  const from = (headers: Record<string, string>, method = 'POST') => isOwnRequest(new Request('http://localhost:4321/api/orders', { method, headers }));

  it('accepts this app behind a proxy and refuses another site', () => {
    expect(from({ 'sec-fetch-site': 'same-origin' })).toBe(true);
    expect(from({ 'sec-fetch-site': 'cross-site' })).toBe(false);
    expect(from({ 'sec-fetch-site': 'same-site' })).toBe(false);
    expect(from({ origin: 'https://shop.example', host: 'shop.example' })).toBe(true);
    expect(from({ origin: 'https://evil.example', host: 'shop.example' })).toBe(false);
    expect(from({ host: 'shop.example' })).toBe(false);
    expect(from({ 'sec-fetch-site': 'cross-site' }, 'GET')).toBe(true);
  });
});
`;
}

export function projectFiles(model, { uiDependency = null } = {}) {
  const header = HEADER(model.name);
  return [
    generated('package.json', json(packageJson(model, uiDependency))),
    generated('tsconfig.json', json(tsconfig)),
    generated('tsconfig.accept.json', json(tsconfigAccept)),
    generated('astro.config.mjs', astroConfig(model)),
    generated('eslint.config.js', eslintConfig(model)),
    ...(model.media?.length ? [generated('astro.feel-media.mjs', mediaIntegration(header))] : []),
    generated('vitest.config.ts', `${header}import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['./src/test/setup.ts'], css: false },
});
`),
    generated('src/test/setup.ts', `${header}import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);
`),
    generated('src/env.d.ts', `${header}/// <reference types="astro/client" />\n`),
    generated('src/test/guards.test.ts', guardsTest(model)),
    generated('.gitignore', 'node_modules\ndist\ndist-accept\ntest-results\nplaywright-report\naccept/design-screens\naccept/design-fidelity\n.astro\ncoverage\n*.local\n.env\n'),
    generated('.env.example', `# Base URL of the backend APIs (each contract path is appended to it). Only the server reads it.
API_URL=http://localhost:4318
${usesFeatures(model) ? '# Feature flags on in this deployment, comma-separated ids; without it, the defaults of the design.\n# FEATURES=\n' : ''}`)
  ];
}
