// EAS Update y EAS Workflows (E9 de PLAN-FEEL-EXPO.md): la búsqueda de actualizaciones, el build e2e contra los mocks,
// los workflows y los scripts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import YAML from 'yaml';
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

test('EAS Update: busca al volver al primer plano y aplica en el siguiente arranque', () => {
  const updates = content('src/common/lib/updates.ts');
  assert.equal(files.get('src/common/lib/updates.ts').owner, 'generator');
  assert.match(updates, /if \(__DEV__ \|\| !Updates\.isEnabled \|\| Date\.now\(\) - lastCheck < INTERVAL\) return false;/);
  assert.match(updates, /await Updates\.fetchUpdateAsync\(\);/);
  assert.doesNotMatch(updates, /reloadAsync/, 'nunca recarga con el usuario dentro');
  assert.match(content('src/app/_layout.tsx'), /import \{ AppUpdates \} from '\.\.\/common\/lib\/updates';[\s\S]*<AppUpdates \/>/);
  const pkg = JSON.parse(content('package.json'));
  assert.equal(pkg.scripts['update:preview'], 'npx eas-cli@latest update --channel preview --environment preview');
  assert.equal(pkg.scripts['update:production'], 'npx eas-cli@latest update --channel production --environment production --rollout-percentage 10');
  assert.equal(pkg.scripts['workflow:e2e'], 'npx eas-cli@latest workflow:run .eas/workflows/e2e.yml');
});

test('build e2e: la app de preview contra los mocks, con http solo fuera de producción', () => {
  const eas = JSON.parse(content('eas.json'));
  assert.deepEqual(eas.build.e2e, {
    environment: 'preview',
    channel: 'e2e',
    env: { APP_VARIANT: 'preview', EXPO_PUBLIC_E2E: 'true' },
    distribution: 'internal',
    android: { buildType: 'apk' },
    ios: { simulator: true }
  });
  const env = content('src/common/lib/env.ts');
  assert.match(env, /if \(parsed\.EXPO_PUBLIC_E2E\) return mocksUrl\(\);/);
  assert.match(env, /\(Platform\.OS === 'android' \? '10\.0\.2\.2' : 'localhost'\)/);
  const config = content('app.config.ts');
  assert.match(config, /!API_URL\?\.startsWith\('https:\/\/'\)\) \{\n  throw new Error\('EXPO_PUBLIC_API_BASE_URL must be an https:\/\/ URL/);
  assert.match(config, /const CLEARTEXT = VARIANT !== 'production' && \(process\.env\.EXPO_PUBLIC_E2E === 'true' \|\| Boolean\(API_URL\?\.startsWith\('http:\/\/'\)\)\);/);
  assert.match(config, /\['expo-build-properties', \{ android: \{ usesCleartextTraffic: CLEARTEXT \} \}\]/);
  assert.match(config, /\.\.\.\(CLEARTEXT \? \{ infoPlist: \{ NSAppTransportSecurity: \{ NSAllowsLocalNetworking: true \} \} \} : \{\}\),/);
  assert.equal(JSON.parse(content('package.json')).dependencies['expo-build-properties'], '~58.0.12');
});

test('Maestro llega a los mocks por localhost: sus scripts corren en el equipo, no en el teléfono', () => {
  assert.match(content('.maestro/scripts/mocks.js'), /MOCKS_URL : 'http:\/\/localhost:4318'/);
  assert.match(content('.maestro/README.md'), /\*\*e2e\*\* build \(`com\.example\.store\.preview`, profile `e2e` of eas\.json\)/);
});

test('workflows: semillas del usuario; preview gratis con huella (update o build) y e2e de pago a mano', () => {
  for (const name of ['checks', 'preview', 'e2e', 'release', 'hotfix']) assert.equal(files.get(`.eas/workflows/${name}.yml`)?.owner, 'agent', name);
  const checks = YAML.parse(content('.eas/workflows/checks.yml'));
  assert.deepEqual(checks.on, { pull_request: { branches: ['main'] } });
  assert.deepEqual(checks.jobs.checks.steps.slice(0, 2), [{ uses: 'eas/checkout' }, { uses: 'eas/install_node_modules' }]);
  assert.match(checks.jobs.checks.steps[3].run, /npm run accept/);

  // Nada llega a los testers sin las comprobaciones; con el mismo código nativo, solo el JavaScript.
  const preview = YAML.parse(content('.eas/workflows/preview.yml'));
  assert.deepEqual(preview.on, { push: { branches: ['main'] } });
  assert.deepEqual(preview.jobs.checks.steps, checks.jobs.checks.steps);
  assert.deepEqual(preview.jobs.fingerprint.needs, ['checks']);
  assert.deepEqual(preview.jobs.fingerprint.env, { APP_VARIANT: 'preview' });
  assert.equal(preview.jobs.get_android_build.params.profile, 'preview');
  assert.equal(preview.jobs.update_preview.if, '${{ needs.get_android_build.outputs.build_id }}');
  assert.deepEqual(preview.jobs.update_preview.params, { channel: 'preview' });
  assert.equal(preview.jobs.build_android.if, '${{ !needs.get_android_build.outputs.build_id }}');
  assert.ok(!Object.values(preview.jobs).some((job) => job.type === 'maestro'), 'Maestro pide un plan de pago');

  // Medido: el plan gratuito rechaza un workflow con un job maestro antes de empezar. e2e va a mano y sin update.
  const e2e = YAML.parse(content('.eas/workflows/e2e.yml'));
  assert.deepEqual(e2e.on, { workflow_dispatch: {} });
  assert.match(content('.eas/workflows/e2e.yml'), /Maestro jobs need a PAID Expo plan/);
  assert.deepEqual(e2e.jobs.fingerprint.env, { APP_VARIANT: 'preview', EXPO_PUBLIC_E2E: 'true' }, 'la huella del build e2e, no la de preview');
  assert.equal(e2e.jobs.get_android_build.params.profile, 'e2e');
  assert.equal(e2e.jobs.repack_android.if, '${{ needs.get_android_build.outputs.build_id }}');
  assert.equal(e2e.jobs.build_android.if, '${{ !needs.get_android_build.outputs.build_id }}');
  const maestro = e2e.jobs.maestro_android;
  assert.deepEqual(maestro.after, ['repack_android', 'build_android']);
  assert.deepEqual(maestro.params.flow_path, ['.maestro']);
  assert.match(maestro.hooks.before_maestro_tests[0].run, /nohup node accept\/mock-server\.mjs/);
  assert.equal(e2e.jobs.update_preview, undefined);

  const release = YAML.parse(content('.eas/workflows/release.yml'));
  assert.deepEqual(release.on, { push: { tags: ['v*'] } });
  assert.equal(release.jobs.submit_android.params.build_id, '${{ needs.build_android.outputs.build_id }}');
  const hotfix = YAML.parse(content('.eas/workflows/hotfix.yml'));
  assert.deepEqual(hotfix.jobs.update_production.params, { channel: 'production', rollout_percentage: 10 });
  assert.equal(JSON.parse(content('package.json')).scripts['workflow:preview'], 'npx eas-cli@latest workflow:run .eas/workflows/preview.yml');
});

test('docs/expo: actualizaciones (8) y CI/CD (10) en la ruta', () => {
  assert.match(content('docs/expo/08-updates.md'), /npm run update:preview -- -m/);
  assert.match(content('docs/expo/10-ci-cd.md'), /`preview\.yml` \| Every push to `main`/);
  assert.match(content('docs/expo/10-ci-cd.md'), /`e2e\.yml` \| By hand \| .* \| \*\*Paid\*\* \|/);
  assert.match(content('docs/expo/README.md'), /\| 8 \| \[Over-the-air updates\]\(08-updates\.md\)/);
});
