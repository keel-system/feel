// Archivos raíz del proyecto: package.json, angular.json, TypeScript, ESLint, PostCSS, entornos e index.html.

import { MOCKS_PORT, motionOf } from '@feel-system/feel-core/gen';
import { MOTION_CSS } from '@feel-system/feel-core/gen/code';
import { DEPENDENCIES, DEV_DEPENDENCIES, versionsOf } from '../lib/stack-catalog.js';
import { usesFeatures } from './features.js';
import { multiLocale } from './i18n.js';
import { generated, seed } from './render.js';

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Carpeta del proyecto con las imágenes de los ejemplos del contrato (mediaFiles de mocks.js), fuera de public/. */
export const MEDIA_DIR = 'mocks/feel-media';
export const ACCEPT_PORT = 4317;

function angularJson(model) {
  const name = `${model.name}-angular`;
  const media = (model.media ?? []).length > 0 ? [{ glob: '**/*', input: MEDIA_DIR, output: '/feel-media' }] : [];
  const publicAssets = { glob: '**/*', input: 'public' };
  const worker = { glob: 'mockServiceWorker.js', input: 'node_modules/msw/lib', output: '/' };
  const environment = (id) => [{ replace: 'src/environments/environment.ts', with: `src/environments/environment.${id}.ts` }];
  const release = { optimization: true, outputHashing: 'all', sourceMap: false, extractLicenses: true };
  const builder = (target) => `@angular/build:${target}`;
  return {
    $schema: './node_modules/@angular/cli/lib/config/schema.json',
    version: 1,
    cli: { analytics: false, packageManager: 'npm' },
    newProjectRoot: 'projects',
    projects: {
      [name]: {
        projectType: 'application',
        root: '',
        sourceRoot: 'src',
        prefix: 'app',
        architect: {
          build: {
            builder: builder('application'),
            options: {
              browser: 'src/main.ts',
              index: 'src/index.html',
              tsConfig: 'tsconfig.app.json',
              outputPath: { base: 'dist', browser: '' },
              styles: ['src/app/theme/theme.css', ...(motionOf(model) ? [MOTION_CSS] : [])],
              assets: [publicAssets]
            },
            configurations: {
              production: { ...release, budgets: [{ type: 'initial', maximumWarning: '700kB', maximumError: '1MB' }] },
              development: {
                optimization: false,
                sourceMap: true,
                extractLicenses: false,
                fileReplacements: environment('development'),
                assets: [publicAssets, worker, ...media]
              },
              // An optimized build that answers from the mocks, for a demo without a backend.
              mocks: { ...release, fileReplacements: environment('development'), assets: [publicAssets, worker, ...media] },
              // What `npm run accept` serves: the app against the stateful mock server, without MSW.
              accept: { ...release, fileReplacements: environment('accept'), assets: [publicAssets, ...media] }
            },
            defaultConfiguration: 'production'
          },
          serve: {
            builder: builder('dev-server'),
            options: { buildTarget: `${name}:build:development` },
            configurations: { accept: { buildTarget: `${name}:build:accept`, port: ACCEPT_PORT, liveReload: false, watch: false } }
          },
          test: {
            builder: builder('unit-test'),
            options: {
              buildTarget: `${name}:build:development`,
              tsConfig: 'tsconfig.spec.json',
              runner: 'vitest',
              setupFiles: [...(multiLocale(model) ? ['src/test/locale.ts'] : []), 'src/test/setup.ts'],
              include: ['src/**/*.spec.ts']
            }
          }
        }
      }
    }
  };
}

export function projectFiles(model, { header, uiDependency = null }) {
  const packageJson = {
    name: `${model.name}-angular`,
    private: true,
    version: model.app.version,
    type: 'module',
    scripts: {
      ng: 'ng',
      dev: 'ng serve',
      build: 'npm run typecheck && ng build',
      typecheck: 'ngc -p tsconfig.app.json --noEmit && ngc -p tsconfig.spec.json --noEmit && tsc --noEmit -p tsconfig.node.json',
      lint: 'eslint .',
      'feel:check': 'node scripts/feel-check.js',
      'feel:catalog': 'node scripts/feel-check.js --write-catalog',
      test: 'ng test --watch=false',
      'test:watch': 'ng test',
      // El navegador no es un paquete npm: lo descarga la primera ejecución (después, `install` sale al momento).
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
      lib: ['ES2024', 'DOM', 'DOM.Iterable'],
      module: 'preserve',
      moduleResolution: 'bundler',
      types: [],
      strict: true,
      noImplicitOverride: true,
      noImplicitReturns: true,
      noUncheckedIndexedAccess: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noFallthroughCasesInSwitch: true,
      isolatedModules: true,
      importHelpers: true,
      skipLibCheck: true
    },
    angularCompilerOptions: { strictInjectionParameters: true, strictInputAccessModifiers: true, strictTemplates: true },
    files: [],
    references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.spec.json' }]
  };
  const tsconfigApp = {
    extends: './tsconfig.json',
    compilerOptions: { outDir: './out-tsc/app' },
    include: ['src/**/*.ts'],
    exclude: ['src/**/*.spec.ts', 'src/test/**']
  };
  const tsconfigSpec = { extends: './tsconfig.json', compilerOptions: { outDir: './out-tsc/spec', types: ['vitest/globals'] }, include: ['src/**/*.ts'] };
  const tsconfigNode = {
    compilerOptions: {
      target: 'ES2023',
      // DOM: the acceptance tests run callbacks inside the page (sessionStorage, <option>).
      lib: ['ES2024', 'DOM'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      types: ['node'],
      strict: true,
      verbatimModuleSyntax: true,
      skipLibCheck: true,
      noEmit: true
    },
    include: ['eslint.config.js', 'playwright.config.ts', 'accept/**/*.ts']
  };

  const eslintConfig = `${header}import js from '@eslint/js';
import angular from 'angular-eslint';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Architecture boundaries: app → modules → common → api. A module never imports another module.
export default tseslint.config(
  { ignores: ['.angular', 'dist', 'dist-accept', 'out-tsc', 'coverage', 'test-results', 'playwright-report', 'vendor'] },
  { files: ['scripts/**/*.js', 'accept/**/*.mjs'], extends: [js.configs.recommended], languageOptions: { globals: globals.node } },
  { files: ['accept/**/*.ts', 'playwright.config.ts'], extends: [js.configs.recommended, ...tseslint.configs.recommended] },
  {
    files: ['src/**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    languageOptions: { globals: globals.browser },
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.js'] } },
      'boundaries/elements': [
        { type: 'test', pattern: 'src/test' },
        { type: 'environment', pattern: 'src/environments' },
        { type: 'app', pattern: 'src/app' },
        { type: 'module', pattern: 'src/modules/*', capture: ['name'] },
        { type: 'common', pattern: 'src/common' },
        { type: 'api', pattern: 'src/api/*', capture: ['service'] },
      ],
    },
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: 'app', style: 'kebab-case' },
          { type: 'attribute', prefix: 'app', style: 'camelCase' },
        ],
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // A selector on a native element (button[appButton]) keeps its semantics and its keyboard.
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'app', style: 'camelCase' }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-signals': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: 'test' } }, allow: { to: { element: { type: ['app', 'common', 'api', 'module', 'environment'] } } } },
            { from: { element: { type: 'environment' } }, allow: { to: { element: { type: ['environment', 'app'] } } } },
            { from: { element: { type: 'app' } }, allow: { to: { element: { type: ['app', 'module', 'common', 'api', 'environment'] } } } },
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
            { from: { element: { type: 'common' } }, allow: { to: { element: { type: ['common', 'api', 'environment'] } } } },
            { from: { element: { type: 'api' } }, allow: { to: { element: { type: ['api', 'common'] } } } },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
  },
);
`;

  const indexHtml = `<!doctype html>
<html lang="${model.i18n?.default ?? 'en'}">
  <head>
    <meta charset="UTF-8" />
    <base href="/" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(model.app.title)}</title>
  </head>
  <body class="bg-base-100 text-base-content">
    <app-root></app-root>
  </body>
</html>
`;

  const flags = usesFeatures(model);
  const environmentModel = `${header}/** What changes between the builds of the app. */
export interface Environment {
  /** Base URL of the backend APIs (each contract path is appended to it). */
  apiBaseUrl: string;${flags ? `
  /** Ids of the feature flags on in this build; null: the defaults of the spec. */
  features: readonly string[] | null;` : ''}
  /** Starts the MSW mocks before the app; null: the API is the real backend. */
  startMocks: (() => Promise<void>) | null;
}
`;
  const environment = (doc, base, mocks) => `import type { Environment } from './environment.model';

/** ${doc} */
export const environment: Environment = {
  apiBaseUrl: '${base}',${flags ? '\n  features: null,' : ''}
  startMocks: ${mocks},
};
`;

  const gitignore = `node_modules
.angular
dist
dist-accept
out-tsc
coverage
test-results
playwright-report
accept/design-screens
*.local
.env
`;

  return [
    generated('package.json', json(packageJson)),
    generated('angular.json', json(angularJson(model))),
    generated('tsconfig.json', json(tsconfig)),
    generated('tsconfig.app.json', json(tsconfigApp)),
    generated('tsconfig.spec.json', json(tsconfigSpec)),
    generated('tsconfig.node.json', json(tsconfigNode)),
    generated('eslint.config.js', eslintConfig),
    generated('.postcssrc.json', json({ plugins: { '@tailwindcss/postcss': {} } })),
    generated('.gitignore', gitignore),
    generated('src/index.html', indexHtml),
    generated('src/environments/environment.model.ts', environmentModel),
    seed('src/environments/environment.ts', environment('Production: the real backend, on the origin of the app unless you say otherwise.', '/api', 'null')),
    seed(
      'src/environments/environment.development.ts',
      environment(
        'Development and tests: the API answers from the MSW mocks. Set startMocks to null to use a backend.',
        '/api',
        "() => import('../app/start-mocks').then(({ startMocks }) => startMocks())"
      )
    ),
    generated('src/environments/environment.accept.ts', header + environment('Acceptance (npm run accept): the stateful mock server.', `http://localhost:${MOCKS_PORT}`, 'null')),
    generated('public/.gitkeep', '')
  ];
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
