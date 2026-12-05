// Observabilidad (E10 de PLAN-FEEL-EXPO.md): Sentry desactivado sin DSN, el layout raíz envuelto y con ErrorBoundary,
// source maps solo con token en EAS, e Insights.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { scaffoldApp } from '../src/scaffold/index.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const files = new Map((await scaffoldApp(model, { stack: { appId: 'com.example.store' } })).map((f) => [f.path, f]));
const content = (p) => {
  assert.ok(files.has(p), `falta ${p}`);
  return files.get(p).content;
};

test('Sentry: no envía nada sin DSN ni en desarrollo; entorno = canal y la actualización como etiqueta', () => {
  const lib = content('src/common/lib/observability.ts');
  assert.equal(files.get('src/common/lib/observability.ts').owner, 'generator');
  assert.match(lib, /enabled: Boolean\(env\.sentryDsn\) && !__DEV__,/);
  assert.match(lib, /environment: Updates\.channel \|\| 'development',/);
  assert.match(lib, /sendDefaultPii: false,/);
  assert.match(lib, /'expo\.update': Updates\.isEmbeddedLaunch \? 'embedded' : \(Updates\.updateId \?\? 'unknown'\),/);
  // La fixture tiene login: el usuario va solo por su id.
  assert.match(lib, /Sentry\.setUser\(state\.user \? \{ id: state\.user\.id \} : null\)/);
  const env = content('src/common/lib/env.ts');
  assert.match(env, /EXPO_PUBLIC_SENTRY_DSN: z\.string\(\)\.url\(\)\.optional\(\),/);
  assert.match(env, /sentryDsn: parsed\.EXPO_PUBLIC_SENTRY_DSN \?\? null,/);
  assert.match(content('.env.example'), /^EXPO_PUBLIC_SENTRY_DSN=$/m);
});

test('layout raíz: envuelto por Sentry, con la navegación trazada y un ErrorBoundary que informa', () => {
  const layout = content('src/app/_layout.tsx');
  assert.match(layout, /export \{ ErrorBoundary \} from '\.\.\/common\/navigation\/error-boundary';/);
  assert.match(layout, /function RootLayout\(\) \{\n  useNavigationTracing\(\);/);
  assert.match(layout, /\nexport default withErrorReporting\(RootLayout\);\n$/);
  assert.doesNotMatch(layout, /export default function RootLayout/);
  const boundary = content('src/common/navigation/error-boundary.tsx');
  assert.match(boundary, /reportError\(error\);/);
  assert.match(boundary, /<ThemeProvider>/, 'sustituye todo el árbol: trae su tema');
  assert.match(boundary, /onPress=\{\(\) => void retry\(\)\}/);
});

test('build: Metro con debug ids, plugin que sube source maps solo con token, Insights y la privacidad', () => {
  assert.match(content('metro.config.js'), /withNativeWind\(getSentryExpoConfig\(__dirname\), \{ input: '\.\/src\/global\.css' \}\)/);
  const config = content('app.config.ts');
  assert.match(config, /'@sentry\/react-native\/expo',[\s\S]*organization: process\.env\.SENTRY_ORG,\n\s+project: process\.env\.SENTRY_PROJECT,\n\s+disableAutoUpload: !process\.env\.SENTRY_AUTH_TOKEN,/);
  const pkg = JSON.parse(content('package.json'));
  assert.equal(pkg.dependencies['@sentry/react-native'], '~8.28.1');
  assert.equal(pkg.dependencies['expo-insights'], '~58.0.11');
  assert.match(content('docs/expo/store-compliance.md'), /crash logs and diagnostics if you set `EXPO_PUBLIC_SENTRY_DSN` \(Sentry: app functionality, linked to the user by id\)/);
  assert.match(content('docs/expo/11-observability.md'), /--name SENTRY_AUTH_TOKEN --value <token> --visibility sensitive/);
});
