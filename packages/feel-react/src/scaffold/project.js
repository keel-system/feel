// Archivos raíz del proyecto: package.json, TypeScript, Vite, ESLint, index.html.

import fs from 'node:fs';
import path from 'node:path';
import { assetsDir } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES, versionsOf } from '../lib/stack-catalog.js';
import { multiLocale } from './i18n.js';
import { generated } from './render.js';

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Carpeta del proyecto con las imágenes de los ejemplos del contrato (mediaFiles de mocks.js), fuera de public/. */
export const MEDIA_DIR = 'mocks/feel-media';

export function projectFiles(model, { header, uiDependency = null }) {
  // Con imágenes en los ejemplos del contrato, el plugin que las sirve sin publicarlas (vite.feel-media.ts).
  const media = (model.media ?? []).length > 0;
  const packageJson = {
    name: `${model.name}-react`,
    private: true,
    version: model.app.version,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'npm run typecheck && vite build',
      preview: 'vite preview',
      typecheck: 'tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json',
      lint: 'eslint .',
      'feel:check': 'node scripts/feel-check.js',
      'feel:catalog': 'node scripts/feel-check.js --write-catalog',
      test: 'vitest run',
      'test:watch': 'vitest',
      // El navegador no es un paquete npm: lo descarga la primera ejecución (después, `install` sale al momento).
      // En `postinstall` costaría ~150 MB en cada `npm ci`, también en los builds que no prueban.
      preaccept: 'playwright install chromium',
      accept: 'playwright test --project acceptance',
      'predesign:screens': 'playwright install chromium',
      'design:screens': 'playwright test --project design-screens',
      'predesign:fidelity': 'playwright install chromium',
      'design:fidelity': 'playwright test --project design-fidelity'
    },
    dependencies: { ...versionsOf(DEPENDENCIES), ...(uiDependency ? { '@feel-system/ui': uiDependency } : {}) },
    devDependencies: versionsOf(DEV_DEPENDENCIES)
  };

  const tsconfig = {
    compilerOptions: {
      target: 'ES2023',
      lib: ['ES2023', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      types: ['vite/client'],
      strict: true,
      noUncheckedIndexedAccess: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noFallthroughCasesInSwitch: true,
      exactOptionalPropertyTypes: false,
      verbatimModuleSyntax: true,
      isolatedModules: true,
      skipLibCheck: true,
      noEmit: true
    },
    include: ['src']
  };

  const tsconfigNode = {
    compilerOptions: {
      target: 'ES2023',
      // DOM: the acceptance tests run callbacks inside the page (sessionStorage, <option>).
      lib: ['ES2023', 'DOM'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      types: ['node'],
      strict: true,
      verbatimModuleSyntax: true,
      skipLibCheck: true,
      noEmit: true
    },
    include: ['vite.config.ts', ...(media ? ['vite.feel-media.ts'] : []), 'eslint.config.js', 'playwright.config.ts', 'accept/**/*.ts']
  };

  const viteConfig = `${header}/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vite';
${media ? "import { feelMedia } from './vite.feel-media';\n" : ''}
export default defineConfig({
  // React Compiler memoizes components and hooks: no manual useMemo/useCallback.
  // msw() serves the mock service worker script (VITE_API_MOCKS=true).
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss(), msw()${media ? ', feelMedia()' : ''}],
  build: {
    rolldownOptions: {
      output: {
        // Stable vendor chunks: they change only when a dependency changes, so browsers keep them cached.
        // No catch-all group: it would pull MSW and the form libraries into the shell.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\\\/](react|react-dom|scheduler)[\\\\/]/, priority: 30 },
            { name: 'tanstack', test: /node_modules[\\\\/]@tanstack[\\\\/]/, priority: 20 },
            { name: 'zod', test: /node_modules[\\\\/]zod[\\\\/]/, priority: 20 },
            { name: 'forms', test: /node_modules[\\\\/](react-hook-form|@hookform)[\\\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: [${multiLocale(model) ? "'./src/test/locale.ts', " : ''}'./src/test/setup.ts'],
    css: false,
    // Route tests import page chunks on demand: leave room for a cold transform.
    testTimeout: 15_000,
  },
});
`;

  const eslintConfig = `${header}import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Architecture boundaries: app → modules → common → api. A module never imports another module.
export default tseslint.config(
  { ignores: ['dist', 'dist-accept', 'coverage', 'test-results', 'playwright-report'] },
  { files: ['scripts/**/*.js', 'accept/**/*.mjs'], languageOptions: { globals: globals.node } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js'] } },
      'boundaries/elements': [
        { type: 'test', pattern: 'src/test' },
        { type: 'app', pattern: 'src/app' },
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
            { from: { element: { type: 'test' } }, allow: { to: { element: { type: ['app', 'common', 'api', 'module'] } } } },
            { from: { element: { type: 'app' } }, allow: { to: { element: { type: ['app', 'module', 'common', 'api'] } } } },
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
            { from: { element: { type: 'common' } }, allow: { to: { element: { type: ['common', 'api'] } } } },
            { from: { element: { type: 'api' } }, allow: { to: { element: { type: ['api', 'common'] } } } },
          ],
        },
      ],
    },
  },
);
`;

  const indexHtml = `<!doctype html>
<html lang="${model.i18n?.default ?? 'en'}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(model.app.title)}</title>
  </head>
  <body class="bg-base-100 text-base-content">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

  const viteEnv = `${header}/// <reference types="vite/client" />
/// <reference types="msw/vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_API_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
`;

  const gitignore = `node_modules
dist
dist-accept
coverage
test-results
playwright-report
accept/design-screens
*.local
.env
`;

  const envExample = `# Base URL of the backend APIs (each contract path is appended to it).
VITE_API_BASE_URL=/api
# Serve the API from MSW mocks instead of the real backend.
VITE_API_MOCKS=true
`;

  return [
    generated('package.json', json(packageJson)),
    generated('tsconfig.json', json(tsconfig)),
    generated('tsconfig.node.json', json(tsconfigNode)),
    generated('vite.config.ts', viteConfig),
    ...(media ? [generated('vite.feel-media.ts', `${header}${fs.readFileSync(path.join(assetsDir, 'project', 'vite.feel-media.ts'), 'utf8')}`)] : []),
    generated('eslint.config.js', eslintConfig),
    generated('index.html', indexHtml),
    generated('src/vite-env.d.ts', viteEnv),
    generated('.gitignore', gitignore),
    generated('.env.example', envExample)
  ];
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

