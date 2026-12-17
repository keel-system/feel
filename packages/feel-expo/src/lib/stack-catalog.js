// Lo que instala el proyecto generado, con su licencia (SPDX). Expo no tiene LTS: se fija el último SDK
// estable (58) y se sube una vez por SDK, medido con `npm run expo-check`.
//
// Dos clases de versión:
//   - Módulos del SDK de Expo (`sdk: true`): el rango que escribe `npx expo install` (`~58.0.x`, o exacta si
//     Expo la fija). Es el contrato de compatibilidad de Expo: `expo install --fix` y `expo-doctor` lo
//     vigilan, y el package-lock fija la exacta. No se suben a mano: se suben con el SDK.
//   - El resto: versión exacta, como en feel-react.
//
// Restricciones medidas (E0, spike sobre SDK 58.1.1; versiones subidas a 58.1.4 con expo-check):
//   - SDK 58 = React Native 0.88.2 (desde 58.1.4) + React 19.3.0 + RN Web 0.21; Node >= 22.13.
//   - Android: targetSdk 36 y compileSdk 37 (medido con `expo prebuild` en E7): lo que exige Google Play.
//   - NativeWind 4.2.7 (estable) va con Tailwind CSS 3.4: la v5 (Tailwind 4) sigue en RC.
//   - react-native-mmkv 4 necesita react-native-nitro-modules como dependencia directa (autolinking).
//   - TypeScript 6.0: la plantilla del SDK 58 ya lo trae (igual que feel-react).
//   - eas-cli NO va en el proyecto (expo-doctor lo marca): es requisito, instalado global (`npm install -g eas-cli`);
//     `npm run doctor` lo comprueba y eas.json fija la versión mínima (cli.version).
//   - Jest 30 + jest-expo y Testing Library 14 (`render` es asíncrono). Vitest no es el estándar en RN.
//
// `use`: el paquete solo se instala si el diseño lo pide (un módulo nativo de más pesa en la app y puede pedir
// permisos en las tiendas): files (campos file), download (acciones download), offline (errors.offline), push
// (mobile.push).

export const SDK = { expo: 58, reactNative: '0.88.2', react: '19.3.0', node: '22.13', androidTargetSdk: 36 };

export const DEPENDENCIES = {
  expo: { version: '~58.1.4', license: 'MIT', sdk: true },
  // Solo es un config plugin (sin código nativo propio): http sin cifrar para los builds que hablan con los mocks (e2e).
  'expo-build-properties': { version: '~58.0.12', license: 'MIT', sdk: true },
  'expo-constants': { version: '~58.0.16', license: 'MIT', sdk: true },
  'expo-dev-client': { version: '~58.0.23', license: 'MIT', sdk: true },
  'expo-device': { version: '~58.0.5', license: 'MIT', sdk: true, use: 'push' },
  'expo-document-picker': { version: '~58.0.5', license: 'MIT', sdk: true, use: 'files' },
  'expo-file-system': { version: '~58.0.18', license: 'MIT', sdk: true, use: 'download' },
  'expo-font': { version: '~58.0.12', license: 'MIT', sdk: true },
  'expo-image': { version: '~58.0.19', license: 'MIT', sdk: true },
  // EAS Insights: arranques, versiones y adopción de las actualizaciones en expo.dev, sin código.
  'expo-insights': { version: '~58.0.11', license: 'MIT', sdk: true },
  'expo-image-picker': { version: '~58.0.10', license: 'MIT', sdk: true, use: 'files' },
  'expo-linking': { version: '~58.0.17', license: 'MIT', sdk: true },
  'expo-localization': { version: '~58.0.5', license: 'MIT', sdk: true },
  'expo-notifications': { version: '~58.1.12', license: 'MIT', sdk: true, use: 'push' },
  'expo-router': { version: '~58.1.1', license: 'MIT', sdk: true },
  'expo-secure-store': { version: '~58.0.4', license: 'MIT', sdk: true },
  'expo-sharing': { version: '~58.0.24', license: 'MIT', sdk: true, use: 'download' },
  'expo-splash-screen': { version: '~58.0.15', license: 'MIT', sdk: true },
  'expo-status-bar': { version: '~58.0.6', license: 'MIT', sdk: true },
  'expo-symbols': { version: '~58.0.5', license: 'MIT', sdk: true },
  'expo-system-ui': { version: '~58.0.7', license: 'MIT', sdk: true },
  'expo-updates': { version: '~58.0.24', license: 'MIT', sdk: true },
  react: { version: '19.3.0', license: 'MIT', sdk: true },
  'react-dom': { version: '19.3.0', license: 'MIT', sdk: true },
  'react-native': { version: '0.88.2', license: 'MIT', sdk: true },
  'react-native-gesture-handler': { version: '~3.3.0', license: 'MIT', sdk: true },
  'react-native-reanimated': { version: '4.7.1', license: 'MIT', sdk: true },
  'react-native-safe-area-context': { version: '~5.11.1', license: 'MIT', sdk: true },
  'react-native-screens': { version: '~4.31.0', license: 'MIT', sdk: true },
  'react-native-svg': { version: '15.16.0', license: 'MIT', sdk: true },
  'react-native-web': { version: '~0.21.4', license: 'MIT', sdk: true },
  'react-native-worklets': { version: '0.13.3', license: 'MIT', sdk: true },
  // Errores y caídas (JS y nativas) con sus source maps; desactivado sin EXPO_PUBLIC_SENTRY_DSN.
  '@sentry/react-native': { version: '~8.28.1', license: 'MIT', sdk: true },
  '@shopify/flash-list': { version: '~2.3.2', license: 'MIT', sdk: true },
  '@react-native-community/netinfo': { version: '12.0.1', license: 'MIT', sdk: true, use: 'offline' },
  nativewind: { version: '4.2.7', license: 'MIT' },
  // Variantes de los componentes de common (las mismas versiones que feel-react).
  'class-variance-authority': { version: '0.7.1', license: 'Apache-2.0' },
  clsx: { version: '2.1.1', license: 'MIT' },
  tailwindcss: { version: '3.4.19', license: 'MIT' },
  '@tanstack/react-query': { version: '5.108.4', license: 'MIT' },
  zustand: { version: '5.1.0', license: 'MIT' },
  'react-native-mmkv': { version: '4.3.2', license: 'MIT' },
  'react-native-nitro-modules': { version: '0.37.2', license: 'MIT' },
  zod: { version: '4.6.7', license: 'MIT' },
  'react-hook-form': { version: '7.92.0', license: 'MIT' },
  '@hookform/resolvers': { version: '7.0.10', license: 'MIT' },
  'openapi-fetch': { version: '0.17.0', license: 'MIT' }
};

export const DEV_DEPENDENCIES = {
  typescript: { version: '~6.0.3', license: 'Apache-2.0', sdk: true },
  '@types/react': { version: '~19.3.0', license: 'MIT', sdk: true },
  'jest-expo': { version: '~58.0.17', license: 'MIT', sdk: true },
  jest: { version: '~30.5.2', license: 'MIT', sdk: true },
  'eslint-config-expo': { version: '~58.0.4', license: 'MIT', sdk: true },
  eslint: { version: '9.39.5', license: 'MIT' },
  '@types/jest': { version: '30.0.0', license: 'MIT' },
  '@testing-library/react-native': { version: '14.1.1', license: 'MIT' },
  // Los mocks de la API (src/api/<servicio>/mocks.gen.ts, compartidos con feel-react) para los tests con Jest.
  msw: { version: '3.0.7', license: 'MIT' },
  // Aceptación web (npm run accept): la misma versión que feel-react; sus pruebas corren en Node.
  '@types/node': { version: '26.6.6', license: 'MIT' },
  '@playwright/test': { version: '1.64.1', license: 'Apache-2.0' }
};

/** Las versiones de un catálogo; `uses`: los usos opcionales que pide el diseño (los demás se quedan fuera). */
export const versionsOf = (catalog, uses = null) =>
  Object.fromEntries(Object.entries(catalog).filter(([, entry]) => !entry.use || !uses || uses.has(entry.use)).sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]));
