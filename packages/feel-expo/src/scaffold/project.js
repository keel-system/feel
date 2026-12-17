// Los archivos de proyecto: package.json, app.config.ts (variantes por entorno, iconos, splash, privacidad y
// permisos), eas.json (perfiles de EAS Build y Submit, del usuario), la configuración de Metro, Babel, NativeWind, TypeScript, ESLint y Jest, el servidor de mocks y el
// README. Los builds nativos son SIEMPRE de EAS, en la nube (requisito de feel-expo).

import { readAsset } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES, SDK, versionsOf } from '../lib/stack-catalog.js';
import { ACCEPT_DIST, ACCEPT_TSCONFIG } from './accept.js';
import { EXPO_PLUGIN } from './agent.js';
import { pageUses } from './pages.js';
import { pushOf } from './push.js';
import { HEADER, generated, seed } from './render.js';

export const EAS_PROJECT_FILE = 'eas-project.json';

/** El nombre del esquema de deep links: el de la app, solo letras y dígitos (store://, store-dev://). */
export const schemeOf = (app) => app.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app';

/** Los usos opcionales del catálogo que pide el diseño (stack-catalog.js: `use`). */
function optionalUses(model) {
  const uses = pageUses(model);
  return new Set([uses.files ? 'files' : null, uses.download ? 'download' : null, model.errors?.offline ? 'offline' : null, pushOf(model) ? 'push' : null].filter(Boolean));
}

function packageJson(model) {
  // EAS CLI is a requirement installed globally (npm install -g eas-cli): `npm run doctor` checks it.
  const eas = (command) => `eas ${command}`;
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
      // expo-doctor is not a dependency (Expo runs it with npx, always the current one); `eas --version` fails first
      // when EAS CLI is not installed.
      doctor: 'eas --version && npx expo-doctor@latest',
      'export:web': 'expo export -p web',
      'native:check': 'expo prebuild --no-install --clean',
      // The architecture rules ESLint cannot see (docs/feel/conventions/), and the catalog of the common components.
      'feel:check': 'node scripts/feel-check.mjs',
      'feel:catalog': 'node scripts/feel-check.mjs --write-catalog',
      check: 'npm run typecheck && npm run lint && npm run feel:check && npm test && npm run export:web',
      // El navegador no es un paquete npm: lo descarga la primera ejecución (como en feel-react). Sin esto, en un equipo
      // sin Chromium en caché la aceptación no arrancaba (lo destapó expo-check en un sandbox limpio).
      preaccept: 'playwright install chromium',
      accept: 'playwright test --project=acceptance',
      'predesign:screens': 'playwright install chromium',
      'design:screens': 'playwright test --project=design-screens',
      // Maestro is installed apart (it is not an npm package): see .maestro/README.md.
      'accept:native': 'maestro test .maestro',
      'build:dev': eas('build --profile development'),
      'build:preview': eas('build --profile preview'),
      'build:prod': eas('build --profile production'),
      // Upload the latest production build to TestFlight / the Play track of eas.json (submit.production).
      'submit:ios': eas('submit --platform ios --profile production --latest'),
      'submit:android': eas('submit --platform android --profile production --latest'),
      // The App Store listing (store.config.json) to App Store Connect, and back.
      'metadata:push': eas('metadata:push --profile production'),
      'metadata:pull': eas('metadata:pull --profile production'),
      'metadata:lint': eas('metadata:lint'),
      // Over-the-air updates (docs/expo/08-updates.md): add -m "what changed". Production starts with 10% of the phones.
      'update:preview': eas('update --channel preview --environment preview'),
      'update:production': eas('update --channel production --environment production --rollout-percentage 10'),
      // The workflows of .eas/workflows/ on demand, with this folder as it is (docs/expo/10-ci-cd.md).
      'workflow:checks': eas('workflow:run .eas/workflows/checks.yml'),
      'workflow:preview': eas('workflow:run .eas/workflows/preview.yml'),
      'workflow:e2e': eas('workflow:run .eas/workflows/e2e.yml'),
      // Once per clone and person: Expo's official skills for Claude Code (.claude/settings.json only enables them).
      'agent:setup': `claude plugin install ${EXPO_PLUGIN} --scope project`
    },
    dependencies: versionsOf(DEPENDENCIES, optionalUses(model)),
    devDependencies: versionsOf(DEV_DEPENDENCIES),
    // 15 s: recién instalado (CI, o Windows con el antivirus), el primer test que monta un formulario pasa de los 5 s
    // por defecto mientras jest-expo transforma React Native; en caliente tarda menos de uno.
    jest: { preset: 'jest-expo', setupFiles: ['<rootDir>/src/test/setup.ts'], testTimeout: 15000 },
    engines: { node: `>=${SDK.node}` }
  };
  return generated('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
}

// Las APIs de «motivo obligatorio» de Apple que usan React Native y esta pila (las del PrivacyInfo de la plantilla de
// React Native): sin declararlas, App Store Connect rechaza la subida.
const PRIVACY_MANIFEST = [
  ['NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'],
  ['NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1'],
  ['NSPrivacyAccessedAPICategorySystemBootTime', '35F9.1']
];

// Lo que añade expo-image-picker en Android y la app no usa (solo elige de la galería): fuera de la ficha de Play.
export const BLOCKED_PERMISSIONS = ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO'];

function appConfig(model, stack, brand) {
  const scheme = schemeOf(model.name);
  const uses = optionalUses(model);
  const asset = (file) => `./${file}`;
  const icons = Object.entries(brand.variants)
    .map(([variant, v]) => `  ${variant}: { icon: '${asset(v.icon)}', adaptiveIcon: '${asset(v.adaptiveIcon)}', background: '${v.background}' },`)
    .join('\n');
  const plugins = [
    "'expo-router'",
    "'expo-dev-client'",
    "'expo-secure-store'",
    "'expo-localization'",
    "['expo-build-properties', { android: { usesCleartextTraffic: CLEARTEXT } }]",
    `[
      '@sentry/react-native/expo',
      // Source maps go to Sentry on EAS Build only with SENTRY_AUTH_TOKEN (and SENTRY_ORG, SENTRY_PROJECT) in the EAS
      // environment: without them the build skips the upload (docs/expo/11-observability.md).
      {
        url: 'https://sentry.io/',
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        disableAutoUpload: !process.env.SENTRY_AUTH_TOKEN,
      },
    ]`,
    `[
      'expo-splash-screen',
      {
        image: '${asset(brand.splash.image)}',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '${brand.splash.background}',${
          brand.splash.dark ? `\n        dark: { image: '${asset(brand.splash.dark.image)}', backgroundColor: '${brand.splash.dark.background}' },` : ''
        }
      },
    ]`,
    uses.has('files')
      ? `[
      'expo-image-picker',
      {
        // Shown by iOS when the app first opens the photo library. Write it in the language of your users.
        photosPermission: 'Allow $(PRODUCT_NAME) to access your photos so you can attach them.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ]`
      : null,
    uses.has('push')
      ? `[
      'expo-notifications',
      // The small icon of a notification on Android: a white mark on transparent, tinted with the color of the variant.
      { icon: '${asset(brand.monochrome)}', color: ICON[VARIANT].background },
    ]`
      : null
  ].filter(Boolean);
  return generated(
    'app.config.ts',
    `${HEADER(model.name)}// The native app, per build variant. APP_VARIANT comes from the EAS build profile (eas.json): development and
// preview get their own id, name and scheme, so the three install side by side on one phone.
// The identity of the app in the stores is appId in feel-stack.json: change it with \`feel-expo build --refresh --app-id\`.
import type { ConfigContext, ExpoConfig } from 'expo/config';
${uses.has('push') ? "import { existsSync } from 'node:fs';\n" : ''}import project from './${EAS_PROJECT_FILE}';

type Variant = 'development' | 'preview' | 'production';

const VARIANT = (process.env.APP_VARIANT ?? 'development') as Variant;
const API_URL = process.env.EXPO_PUBLIC_API_BASE_URL;
// A store build without a backend would call the mocks of a computer that is not there, and one over http would
// send the session in clear text: stop both on EAS Build.
if (VARIANT === 'production' && process.env.EAS_BUILD && !API_URL?.startsWith('https://')) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL must be an https:// URL in the production environment of EAS: see docs/expo/03-environments.md.');
}
// Plain http is only for builds that talk to the mocks (the e2e build of eas.json) or to a test server on your network.
const CLEARTEXT = VARIANT !== 'production' && (process.env.EXPO_PUBLIC_E2E === 'true' || Boolean(API_URL?.startsWith('http://')));
const APP_ID = '${stack.appId}';${uses.has('push') ? `
// The Firebase config of the Android app, for push (docs/expo/09-push.md): an EAS file variable on EAS Build, or the
// file next to this one. Without it the app builds, but Android cannot get a push token.
const GOOGLE_SERVICES = process.env.GOOGLE_SERVICES_JSON ?? (existsSync('./google-services.json') ? './google-services.json' : undefined);` : ''}
const NAME = ${JSON.stringify(model.app.title).replace(/"/g, "'")};
const SUFFIX: Record<Variant, string> = { development: '.dev', preview: '.preview', production: '' };
const LABEL: Record<Variant, string> = { development: ' (Dev)', preview: ' (Preview)', production: '' };
// Each variant has its own icon color, to tell the three apart on one phone. The images are yours: replace them with
// the ones from Figma (same names and sizes; see docs/expo/store-compliance.md).
const ICON: Record<Variant, { icon: string; adaptiveIcon: string; background: string }> = {
${icons}
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: \`\${NAME}\${LABEL[VARIANT]}\`,
  slug: '${model.name}',
  ...(project.owner ? { owner: project.owner } : {}),
  version: '${model.app.version}',
  orientation: 'portrait',
  icon: ICON[VARIANT].icon,
  scheme: \`${scheme}\${VARIANT === 'production' ? '' : \`-\${VARIANT}\`}\`,
  userInterfaceStyle: '${model.theme.dark ? 'automatic' : 'light'}',
  ios: {
    bundleIdentifier: \`\${APP_ID}\${SUFFIX[VARIANT]}\`,
    // Phone only: an iPad app needs its own screenshots and review. iPads still run it, in a phone-sized window.
    supportsTablet: false,
    // Only HTTPS (exempt): App Store Connect stops asking about export compliance on every upload.
    config: { usesNonExemptEncryption: false },
    ...(CLEARTEXT ? { infoPlist: { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } } : {}),
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
${PRIVACY_MANIFEST.map(([type, reason]) => `        { NSPrivacyAccessedAPIType: '${type}', NSPrivacyAccessedAPITypeReasons: ['${reason}'] },`).join('\n')}
      ],
    },
  },
  android: {
    package: \`\${APP_ID}\${SUFFIX[VARIANT]}\`,
    adaptiveIcon: {
      foregroundImage: ICON[VARIANT].adaptiveIcon,
      monochromeImage: '${asset(brand.monochrome)}',
      backgroundColor: ICON[VARIANT].background,
    },${uses.has('push') ? '\n    ...(GOOGLE_SERVICES ? { googleServicesFile: GOOGLE_SERVICES } : {}),' : ''}${uses.has('files') ? `
    blockedPermissions: ${JSON.stringify(BLOCKED_PERMISSIONS).replace(/"/g, "'").replace(/,/g, ', ')},` : ''}
  },
  web: { output: 'single', favicon: '${asset(brand.favicon)}' },
  plugins: [
    ${plugins.join(',\n    ')},
  ],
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
        $comment: 'Your EAS project: `eas init` prints its id and owner. See docs/expo/02-development-build.md.',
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
          production: profile('production', { autoIncrement: true }),
          // The preview app wired to the mock server, for Maestro (.eas/workflows/e2e.yml): an Android emulator APK
          // and an iOS simulator app, which need no Apple account. Its own channel: updates never reach it.
          e2e: {
            environment: 'preview',
            channel: 'e2e',
            env: { APP_VARIANT: 'preview', EXPO_PUBLIC_E2E: 'true' },
            distribution: 'internal',
            android: { buildType: 'apk' },
            ios: { simulator: true }
          }
        },
        submit: {
          production: {
            // A new Play app only accepts draft releases: promote them in Play Console (docs/expo/06-submit.md).
            android: { track: 'internal', releaseStatus: 'draft' },
            ios: {}
          }
        }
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
      `${header}// Sentry's Expo config is Expo's default one plus a debug id in every bundle, to match it with its source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

module.exports = withNativeWind(getSentryExpoConfig(__dirname), { input: './src/global.css' });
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
          // What runs in Node (the acceptance and the app config) has its own types: tsconfig.accept.json.
          exclude: ['node_modules', 'dist', 'android', 'ios', 'accept', 'playwright.config.ts', 'app.config.ts']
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
# Where errors and crashes are reported (Sentry, docs/expo/11-observability.md). Unset: nothing is sent.
EXPO_PUBLIC_SENTRY_DSN=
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
account for the first build on a phone, EAS CLI installed globally (\`npm install -g eas-cli\`: the \`build:*\`,
\`update:*\` and \`workflow:*\` scripts call \`eas\`), and the Apple and Google developer accounts only to publish.
Start with [docs/expo/](docs/expo/) — each step says what it is, why, and how to check it worked.

\`\`\`bash
npm install
npm run mocks      # the stateful mock backend (another terminal)
npm run web        # the app in the browser
npm run check      # typecheck, lint, feel:check, tests and web export: what CI runs
npm run accept     # the acceptance derived from the spec, on the web export in a phone-sized Chromium
npm run build:dev  # a development build for your phone, built by EAS (needs your Expo account)
\`\`\`

## Layout

| Path | What |
|---|---|
| \`src/app/\` | Expo Router: one file per route (generated, no logic). Every file in it is a route. |
| \`src/theme/tokens.ts\` | The design system: colors and radii${model.theme.dark ? ', light and dark' : ' (one mode: the design has no dark mode)'}. The only place with colors. |
| \`src/common/components/\` | Base components with their variants (\`*.variants.ts\`) and \`catalog.json\`: look there before creating one. |
| \`src/common/sections/\` | One renderer per section type of the design (form, table, list, cards, detail…). |
| \`src/common/\` | Everything else shared: navigation guard, stores, typed env, storage, HTTP, formats, texts. |
| \`src/api/<service>/\` | Typed client, queries and mutations of each backend contract. |
| \`src/modules/<module>/\` | One folder per module: its screens, components and texts. |
| \`app.config.ts\` · \`eas.json\` | The native app per variant (development, preview, production) and its EAS build profiles. |

App id: \`${stack.appId}\` (\`.dev\` and \`.preview\` for the other variants). Files with the \`@generated\` header are rewritten
by \`feel-expo build --refresh\`; every other file is yours. A module never imports another module.

## With an agent (Claude Code or opencode)

\`/feel-generate-expo\` composes the screens faithfully to Figma: one builder per module, independent code and design
reviews, and the acceptance as the judge. The conventions are in [docs/feel/](docs/feel/), and the project's skills
(\`feel-expo-ui\`, \`-data\`, \`-routing\`, \`-forms\`, \`-state\` and the EAS ones: \`feel-expo-eas-build\`, \`-submit\`,
\`-update\`, \`-workflows\`, \`-release\`) load on their own. Optional, for generic Expo questions and to read build logs,
crashes and store reviews from the agent: Expo's official skills and MCP server
(\`npm run agent:setup\` once per clone in Claude Code, or \`npx skills add expo/skills\` in opencode; the server
is \`.mcp.json\`). Where they disagree with this project, this project wins.
`
  );
}

export function projectFiles(model, stack, brand) {
  return [packageJson(model), appConfig(model, stack, brand), easProject(), easJson(), ...configFiles(model), readme(model, stack)];
}
