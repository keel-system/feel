// E7 de PLAN-FEEL-EXPO.md: iconos y splash, app.config.ts para las tiendas, perfiles de submit, ficha de EAS Metadata,
// lista de cumplimiento y la ruta de docs/expo hasta las tiendas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { circleIcon, hexOf, rgbOf } from '../src/lib/png.js';
import { scaffoldApp } from '../src/scaffold/index.js';
import { appleLocale, storeFacts } from '../src/scaffold/store.js';
import { placeholderAppId } from '../src/lib/stack.js';

const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const files = await scaffoldApp(model, { stack: { appId: 'com.example.store' } });
const byPath = new Map(files.map((f) => [f.path, f]));
const content = (p) => {
  assert.ok(byPath.has(p), `falta ${p}`);
  return byPath.get(p).content;
};

/** Ancho, alto, tipo de color y píxeles RGB(A) de un PNG de los nuestros (un solo IDAT, sin filtro). */
function decode(png) {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const colorType = png[25];
  const idat = png.indexOf('IDAT');
  const raw = zlib.inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
  const channels = colorType === 6 ? 4 : 3;
  const pixel = (x, y) => [...raw.subarray(y * (width * channels + 1) + 1 + x * channels, y * (width * channels + 1) + 1 + (x + 1) * channels)];
  return { width, height, colorType, pixel };
}

test('PNG: icono opaco sin canal alfa (iOS) y capa transparente (Android), con los colores pedidos', () => {
  const icon = decode(circleIcon({ size: 64, background: '45 105 222', mark: '#ffffff', diameter: 0.5 }));
  assert.equal(icon.width, 64);
  assert.equal(icon.colorType, 2, 'RGB: App Store rechaza un icono con canal alfa');
  assert.deepEqual(icon.pixel(0, 0), [45, 105, 222]);
  assert.deepEqual(icon.pixel(32, 32), [255, 255, 255]);
  const layer = decode(circleIcon({ size: 64, mark: '1 2 3', diameter: 0.5 }));
  assert.equal(layer.colorType, 6);
  assert.deepEqual(layer.pixel(0, 0), [1, 2, 3, 0]);
  assert.deepEqual(layer.pixel(32, 32), [1, 2, 3, 255]);
  assert.equal(hexOf('45 105 222'), '#2d69de');
  assert.deepEqual(rgbOf('#2d69de'), [45, 105, 222]);
});

test('iconos y splash: semillas del usuario, un icono por variante con los tamaños de las tiendas', () => {
  for (const name of ['icon', 'icon-preview', 'icon-development', 'adaptive-icon', 'adaptive-icon-preview', 'adaptive-icon-development', 'monochrome-icon']) {
    const file = byPath.get(`assets/images/${name}.png`);
    assert.equal(file?.owner, 'agent', name);
    assert.ok(Buffer.isBuffer(file.content));
    assert.equal(decode(file.content).width, 1024, name);
  }
  assert.equal(decode(content('assets/images/icon.png')).colorType, 2);
  assert.equal(decode(content('assets/images/adaptive-icon.png')).colorType, 6);
  assert.equal(decode(content('assets/images/splash-icon.png')).width, 512);
  assert.ok(byPath.has('assets/images/splash-icon-dark.png'));
  assert.equal(decode(content('assets/images/favicon.png')).width, 48);
  assert.notDeepEqual(content('assets/images/icon.png'), content('assets/images/icon-preview.png'), 'cada variante con su color');
});

test('app.config.ts: iconos por variante, splash claro/oscuro, privacy manifest, permisos y guarda de producción', () => {
  const config = content('app.config.ts');
  assert.match(config, /production: \{ icon: '\.\/assets\/images\/icon\.png', adaptiveIcon: '\.\/assets\/images\/adaptive-icon\.png', background: '#[0-9a-f]{6}' \}/);
  assert.match(config, /  icon: ICON\[VARIANT\]\.icon,/);
  assert.match(config, /monochromeImage: '\.\/assets\/images\/monochrome-icon\.png'/);
  assert.match(config, /'expo-splash-screen',\n      \{\n        image: '\.\/assets\/images\/splash-icon\.png',[\s\S]*dark: \{ image: '\.\/assets\/images\/splash-icon-dark\.png', backgroundColor: '#[0-9a-f]{6}' \}/);
  assert.match(config, /usesNonExemptEncryption: false/);
  assert.match(config, /supportsTablet: false/);
  for (const [type, reason] of [['UserDefaults', 'CA92.1'], ['FileTimestamp', 'C617.1'], ['SystemBootTime', '35F9.1']]) {
    assert.match(config, new RegExp(`NSPrivacyAccessedAPICategory${type}', NSPrivacyAccessedAPITypeReasons: \\['${reason}'\\]`));
  }
  // La fixture tiene un campo file: galería con su texto, sin cámara ni micrófono (tampoco en Android).
  assert.match(config, /'expo-image-picker',\n      \{\n[^}]*photosPermission: '[^']+',\n        cameraPermission: false,\n        microphonePermission: false,/);
  assert.match(config, /blockedPermissions: \['android\.permission\.CAMERA', 'android\.permission\.RECORD_AUDIO'\],/);
  assert.match(config, /web: \{ output: 'single', favicon: '\.\/assets\/images\/favicon\.png' \}/);
  assert.match(config, /if \(VARIANT === 'production' && process\.env\.EAS_BUILD && !API_URL\?\.startsWith\('https:\/\/'\)\) \{\n  throw new Error/);
});

test('eas.json y scripts: submit a la pista interna de Play en borrador; subir, ficha y su lint', () => {
  const eas = JSON.parse(content('eas.json'));
  assert.equal(byPath.get('eas.json').owner, 'agent');
  assert.deepEqual(eas.submit.production, { android: { track: 'internal', releaseStatus: 'draft' }, ios: {} });
  assert.equal(eas.cli.appVersionSource, 'remote');
  assert.equal(eas.build.production.autoIncrement, true);
  const { scripts } = JSON.parse(content('package.json'));
  assert.equal(scripts['submit:ios'], 'eas submit --platform ios --profile production --latest');
  assert.equal(scripts['submit:android'], 'eas submit --platform android --profile production --latest');
  for (const name of ['metadata:push', 'metadata:pull', 'metadata:lint']) assert.ok(scripts[name], name);
});

test('store.config.json: la ficha de App Store del idioma por defecto, sin campos vacíos (metadata:lint)', () => {
  assert.equal(appleLocale('es'), 'es-ES');
  assert.equal(appleLocale('en'), 'en-US');
  assert.equal(appleLocale('pt-BR'), 'pt-BR');
  const store = JSON.parse(content('store.config.json'));
  assert.equal(byPath.get('store.config.json').owner, 'agent');
  assert.equal(store.configVersion, 0);
  assert.deepEqual(Object.keys(store.apple.info), ['es-ES']);
  const info = store.apple.info['es-ES'];
  assert.equal(info.title, 'Store');
  assert.ok(info.description.length >= 10);
  assert.equal(store.apple.review, undefined, 'review exige un contacto que el diseño no tiene');
  const empty = JSON.stringify(store).match(/"[^"]+": ""/g);
  assert.equal(empty, null, 'un campo vacío no pasa metadata:lint');
});

test('store-compliance.md: lo que el diseño pide; borrado de cuenta bloquea con login y sin operación de borrado', async () => {
  const doc = content('docs/expo/store-compliance.md');
  assert.equal(byPath.get('docs/expo/store-compliance.md').owner, 'generator');
  assert.match(doc, /\| ✅ done \| App id \| `com\.example\.store`/);
  assert.match(doc, /\| ⛔ blocking \| Account deletion \|/);
  assert.match(doc, /\| ⬜ to do \| Demo account for review \|/);
  assert.match(doc, /an account \(user id, name, email: linked to the user\); files the user picks/);
  assert.match(doc, /usage events/);
  assert.match(doc, /targets Android API 36/);
  // Sin --app-id el id es provisional: bloquea.
  const placeholder = await scaffoldApp(model, { stack: { appId: placeholderAppId('store') } });
  const doc2 = placeholder.find((f) => f.path === 'docs/expo/store-compliance.md').content;
  assert.match(doc2, /\| ⛔ blocking \| App id \| `dev\.feel\.store` is a placeholder/);
});

test('docs/expo: la ruta llega a las tiendas (niveles 3 a 7) con los datos de la app', () => {
  for (const name of ['03-environments', '04-internal-distribution', '05-store-accounts', '06-submit', '07-store-listing']) {
    const doc = content(`docs/expo/${name}.md`);
    assert.doesNotMatch(doc, /\{\{\w+\}\}/, `${name}: sin sustituir`);
    assert.match(content('docs/expo/README.md'), new RegExp(`\\(${name}\\.md\\)`), `${name} en el índice`);
  }
  assert.match(content('docs/expo/03-environments.md'), /`com\.example\.store\.preview` \| Store \(Preview\)/);
  assert.match(content('docs/expo/05-store-accounts.md'), /\*\*`com\.example\.store`\*\*/);
});

test('storeFacts: un DELETE sobre la cuenta cuenta como borrado (los métodos del modelo van en mayúsculas)', () => {
  assert.equal(storeFacts(model, { appId: 'com.example.store' }).deletesAccount, false);
  const withDelete = { ...model, operations: new Map([...model.operations, ['identity.deleteMe', { method: 'DELETE', path: '/me' }]]) };
  assert.equal(storeFacts(withDelete, { appId: 'com.example.store' }).deletesAccount, true);
});

test('sin theme.dark (el diseño no tiene modo oscuro) la app tiene un solo modo, también con el teléfono en oscuro', async () => {
  const single = await scaffoldApp({ ...model, theme: { ...model.theme, dark: null } }, { stack: { appId: 'com.example.store' } });
  const out = new Map(single.map((f) => [f.path, f.content]));
  assert.doesNotMatch(out.get('src/theme/tokens.ts'), /^\s+dark: \{/m);
  assert.match(out.get('src/theme/tokens.ts'), /The design has no dark mode/);
  const provider = out.get('src/theme/theme-provider.tsx');
  assert.doesNotMatch(provider, /useColorScheme|tokens\.dark/);
  const config = out.get('app.config.ts');
  assert.match(config, /userInterfaceStyle: 'light'/);
  assert.doesNotMatch(config, /splash-icon-dark|dark: \{/);
  assert.ok(![...out.keys()].some((p) => p.includes('splash-icon-dark')));
  // Con theme.dark (la fixture), los dos modos.
  assert.match(content('src/theme/tokens.ts'), /^\s+dark: \{/m);
  assert.match(content('app.config.ts'), /userInterfaceStyle: 'automatic'/);
  assert.match(content('app.config.ts'), /dark: \{ image: '.*splash-icon-dark\.png'/);
});
