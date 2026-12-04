import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEPENDENCIES, DEV_DEPENDENCIES, SDK } from '../src/lib/stack-catalog.js';

const all = { ...DEPENDENCIES, ...DEV_DEPENDENCIES };

test('cada paquete lleva versión y licencia SPDX', () => {
  for (const [name, entry] of Object.entries(all)) {
    assert.ok(entry.version, `${name}: versión`);
    assert.match(entry.license, /^[A-Za-z0-9.-]+$/, `${name}: licencia`);
  }
});

test('fuera del SDK de Expo las versiones son exactas; dentro, las de `expo install`', () => {
  for (const [name, { version, sdk }] of Object.entries(all)) {
    const pattern = sdk ? /^~?\d+\.\d+\.\d+$/ : /^\d+\.\d+\.\d+$/;
    assert.match(version, pattern, `${name}: ${version}`);
  }
});

test('los módulos del SDK siguen la versión del SDK', () => {
  assert.equal(DEPENDENCIES.expo.version.replace('~', '').split('.')[0], String(SDK.expo));
  assert.equal(DEPENDENCIES['react-native'].version, SDK.reactNative);
  assert.equal(DEPENDENCIES.react.version, SDK.react);
  assert.equal(DEPENDENCIES['react-dom'].version, SDK.react);
  for (const [name, { version }] of Object.entries(DEPENDENCIES)) {
    if (name.startsWith('expo-')) assert.match(version, new RegExp(`^~${SDK.expo}\\.`), name);
  }
});

test('NativeWind estable va con Tailwind 3 y MMKV con nitro-modules', () => {
  assert.match(DEPENDENCIES.nativewind.version, /^4\./);
  assert.match(DEPENDENCIES.tailwindcss.version, /^3\./);
  assert.ok(DEPENDENCIES['react-native-nitro-modules'], 'MMKV 4 la necesita como dependencia directa');
});
