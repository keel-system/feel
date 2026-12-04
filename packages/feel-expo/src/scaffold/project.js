// Los archivos de proyecto: package.json, app.config.ts (variantes por entorno), eas.json (perfiles de EAS Build,
// del usuario), la configuración de Metro, Babel, NativeWind, TypeScript, ESLint y Jest, el servidor de mocks y el
// README. Los builds nativos son SIEMPRE de EAS, en la nube (requisito de feel-expo).

import { readAsset } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES, SDK, versionsOf } from '../lib/stack-catalog.js';
import { ACCEPT_DIST, ACCEPT_TSCONFIG } from './accept.js';
import { pageUses } from './pages.js';
import { HEADER, generated, seed } from './render.js';

export const EAS_PROJECT_FILE = 'eas-project.json';

/** El nombre del esquema de deep links: el de la app, solo letras y dígitos (store://, store-dev://). */
export const schemeOf = (app) => app.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app';

/** Los usos opcionales del catálogo que pide el diseño (stack-catalog.js: `use`). */
function optionalUses(model) {
  const uses = pageUses(model);
  return new Set([uses.files ? 'files' : null, uses.download ? 'download' : null, model.errors?.offline ? 'offline' : null].filter(Boolean));
}

function packageJson(model) {
  const pkg = {
    name: `${model.name}-expo`,
    version: model.app.version,
    private: true,
    main: 'expo-router/entry',
    scripts: {
      start: 'expo start --dev-client',
      web: 'expo start --web',
      mocks: 'node accept/mock-server.mjs',
      typecheck: `node scripts/typegen.cjs && tsc --noEmit && tsc --noEmit -p ${ACCEPT_TSCONFIG}`,
      lint: 'expo lint',
      test: 'jest',
      doctor: 'expo-doctor',
      'export:web': 'expo export -p web',
      'native:check': 'expo prebuild --no-install --clean',
      check: 'npm run typecheck && npm run lint && npm test && npm run export:web',
      accept: 'playwright test --project=acceptance',
      'design:screens': 'playwright test --project=design-screens',
      // Maestro is installed apart (it is not an npm package): see .maestro/README.md.
      'accept:native': 'maestro test .maestro',
      'build:dev': 'npx eas-cli@latest build --profile development',
      'build:preview': 'npx eas-cli@latest build --profile preview',
      'build:prod': 'npx eas-cli@latest build --profile production'
    },
    dependencies: versionsOf(DEPENDENCIES, optionalUses(model)),
    devDependencies: versionsOf(DEV_DEPENDENCIES),
    jest: { preset: 'jest-expo', setupFiles: ['<rootDir>/src/test/setup.ts'] },
    engines: { node: `>=${SDK.node}` }
  };
  return generated('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
}

function appConfig(model, stack) {
  const scheme = schemeOf(model.name);
  return generated(
    'app.config.ts',
    `${HEADER(model.name)}// The native app, per build variant. APP_VARIANT comes from the EAS build profile (eas.json): development and
// preview get their own id, name and scheme, so the three install side by side on one phone.
// The identity of the app in the stores is appId in feel-stack.json: change it with \`feel-expo build --refresh --app-id\`.
import type { ConfigContext, ExpoConfig } from 'expo/config';
import project from './${EAS_PROJECT_FILE}';

type Variant = 'development' | 'preview' | 'production';

const VARIANT = (process.env.APP_VARIANT ?? 'development') as Variant;
const APP_ID = '${stack.appId}';
const NAME = ${JSON.stringify(model.app.title).replace(/"/g, "'")};
const SUFFIX: Record<Variant, string> = { development: '.dev', preview: '.preview', production: '' };
const LABEL: Record<Variant, string> = { development: ' (Dev)', preview: ' (Preview)', production: '' };

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: \`\${NAME}\${LABEL[VARIANT]}\`,
  slug: '${model.name}',
  ...(project.owner ? { owner: project.owner } : {}),
  version: '${model.app.version}',
  orientation: 'portrait',
  scheme: \`${scheme}\${VARIANT === 'production' ? '' : \`-\${VARIANT}\`}\`,
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: \`\${APP_ID}\${SUFFIX[VARIANT]}\`,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: \`\${APP_ID}\${SUFFIX[VARIANT]}\`,
  },
  web: { output: 'single' },
  plugins: ['expo-router', 'expo-dev-client', 'expo-secure-store', 'expo-localization'],
  experiments: { typedRoutes: true, reactCompiler: true },
  // An update (EAS Update) only reaches builds of the same app version: native changes need a new version.
  runtimeVersion: { policy: 'appVersion' },
  ...(project.projectId
    ? { updates: { url: \`https://u.expo.dev/\${project.projectId}\` }, extra: { eas: { projectId: project.projectId } } }
    : {}),
});
`
  );
}

function easProject() {
  return seed(
    EAS_PROJECT_FILE,
    `${JSON.stringify(
      {
        $comment: 'Your EAS project: `npx eas-cli@latest init` prints its id and owner. See docs/expo/02-development-build.md.',
        owner: null,
        projectId: null
      },
      null,
      2
    )}\n`
  );
}

function easJson() {
  const profile = (variant, extra) => ({ environment: variant, channel: variant, env: { APP_VARIANT: variant }, ...extra });
  return seed(
    'eas.json',
    `${JSON.stringify(
      {
        cli: { version: '>= 16.0.0', appVersionSource: 'remote' },
        build: {
          development: profile('development', { developmentClient: true, distribution: 'internal' }),
          preview: profile('preview', { distribution: 'internal', android: { buildType: 'apk' } }),
          production: profile('production', { autoIncrement: true })
        },
        submit: { production: {} }
      },
      null,
      2
    )}\n`
  );
}

function configFiles(model) {
  const header = HEADER(model.name);
  return [
    generated(
      'babel.config.js',
      `${header}module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
`
    ),
    generated(
      'metro.config.js',
      `${header}const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

module.exports = withNativeWind(getDefaultConfig(__dirname), { input: './src/global.css' });
`
    ),
    generated(
      'nativewind-env.d.ts',
      `${header}/// <reference types="nativewind/types" />

// TypeScript 6 checks side-effect imports: the global stylesheet is one.
declare module '*.css';
`
    ),
    generated(
      'tsconfig.json',
      `${JSON.stringify(
        {
          extends: 'expo/tsconfig.base',
          compilerOptions: { strict: true, types: ['jest'] },
          include: ['**/*.ts', '**/*.tsx', '.expo/types/**/*.ts', 'expo-env.d.ts', 'nativewind-env.d.ts'],
          // The acceptance runs in Node with its own types (tsconfig.accept.json).
          exclude: ['node_modules', 'dist', 'android', 'ios', 'accept', 'playwright.config.ts']
        },
        null,
        2
      )}\n`
    ),
    generated(
      'eslint.config.js',
      `${header}const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([expoConfig, { ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'] }]);
`
    ),
    generated('scripts/typegen.cjs', `${header}${readAsset('project/typegen.cjs')}`),
    generated(
      '.gitignore',
      `# @generated by feel-expo
node_modules/
.expo/
dist/
${ACCEPT_DIST}/
web-build/
expo-env.d.ts
# Native projects are generated by EAS Build (Continuous Native Generation): never commit them.
android/
ios/
# Signing material lives in EAS, never in the repo.
*.jks
*.keystore
*.p8
*.p12
*.key
*.mobileprovision
# Local environment
.env
.env*.local
test-results/
playwright-report/
accept/design-screens/
`
    ),
    seed(
      '.env.example',
      `# Copy to .env. EXPO_PUBLIC_* values end up inside the app: never put a secret here.
# Backend API. Unset in development: the app talks to the mocks (npm run mocks) on the computer that serves Metro.
EXPO_PUBLIC_API_BASE_URL=
EXPO_PUBLIC_API_MOCKS=true
# Feature flags on in this build, comma-separated (unset: the defaults of the design).
EXPO_PUBLIC_FEATURES=
`
    )
  ];
}

function readme(model, stack) {
  return generated(
    'README.md',
    `# ${model.app.title}

Android and iOS app generated by \`feel-expo\` from \`specs/${model.name}\`: Expo SDK ${SDK.expo} (React Native ${SDK.reactNative}),
Expo Router, TanStack Query, Zustand, React Hook Form + Zod and NativeWind with the tokens of \`@feel-system/ui\`.

**Native builds run in the cloud with EAS Build**: you never need Android Studio or Xcode. You need a free Expo
account for the first build on a phone, and the Apple and Google developer accounts only to publish.
Start with [docs/expo/](docs/expo/) — each step says what it is, why, and how to check it worked.

\`\`\`bash
npm install
npm run mocks      # the stateful mock backend (another terminal)
npm run web        # the app in the browser
npm run check      # typecheck, lint, tests and web export: what CI runs
npm run accept     # the acceptance derived from the spec, on the web export in a phone-sized Chromium
npm run build:dev  # a development build for your phone, built by EAS (needs your Expo account)
\`\`\`

## Layout

| Path | What |
|---|---|
| \`src/app/\` | Expo Router: one file per route (generated, no logic). Every file in it is a route. |
| \`src/theme/tokens.ts\` | The design system: colors and radii, light and dark. The only place with colors. |
| \`src/common/components/\` | Base components with their variants (\`*.variants.ts\`) and \`catalog.json\`: look there before creating one. |
| \`src/common/sections/\` | One renderer per section type of the design (form, table, list, cards, detail…). |
| \`src/common/\` | Everything else shared: navigation guard, stores, typed env, storage, HTTP, formats, texts. |
| \`src/api/<service>/\` | Typed client, queries and mutations of each backend contract. |
| \`src/modules/<module>/\` | One folder per module: its screens, components and texts. |
| \`app.config.ts\` · \`eas.json\` | The native app per variant (development, preview, production) and its EAS build profiles. |

App id: \`${stack.appId}\` (\`.dev\` and \`.preview\` for the other variants). Files with the \`@generated\` header are rewritten
by \`feel-expo build --refresh\`; every other file is yours. A module never imports another module.
`
  );
}

export function projectFiles(model, stack) {
  return [packageJson(model), appConfig(model, stack), easProject(), easJson(), ...configFiles(model), readme(model, stack)];
}
