// Versiones EXACTAS de lo que instala el proyecto generado, con su licencia (SPDX), medidas juntas en S0 y S2 de
// PLAN-FEEL-ASTRO.md. Lo que comparte con feel-react (React, Query, Zustand, formularios) lleva la versión de su catálogo: son
// los mismos componentes.
//
// Restricciones medidas:
//   - TypeScript 6.0: @astrojs/check y typescript-eslint aún no admiten la 7.
//   - ESLint 10 con eslint-plugin-jsx-a11y-x: eslint-plugin-jsx-a11y se queda en la 9.
//   - Vite no se declara: es la que trae Astro. Otra versión en el proyecto duplica sus tipos y rompe `astro check`.

import { REACT_DEPENDENCIES } from '@feel-system/feel-react/shared';

const mit = (version) => ({ version, license: 'MIT' });
const { '@tanstack/react-router': _router, msw: _msw, ...SHARED } = REACT_DEPENDENCIES;

export const DEPENDENCIES = {
  astro: mit('7.5.3'),
  '@astrojs/node': mit('11.2.2'),
  '@astrojs/react': mit('7.1.11'),
  ...SHARED
};

export const DEV_DEPENDENCIES = {
  '@astrojs/check': mit('0.9.12'),
  tailwindcss: mit('4.3.5'),
  '@tailwindcss/vite': mit('4.3.5'),
  typescript: { version: '6.0.3', license: 'Apache-2.0' },
  '@types/node': mit('26.6.6'),
  '@types/react': mit('19.3.0'),
  '@types/react-dom': mit('19.3.0'),
  eslint: mit('10.17.0'),
  '@eslint/js': mit('10.0.1'),
  'typescript-eslint': mit('8.77.0'),
  'eslint-plugin-astro': mit('3.2.3'),
  'eslint-plugin-boundaries': mit('7.4.5'),
  'eslint-plugin-jsx-a11y-x': mit('0.2.1'),
  'eslint-plugin-react-hooks': mit('7.1.1'),
  globals: mit('17.14.0'),
  vitest: mit('5.1.2'),
  jsdom: mit('31.0.1'),
  '@playwright/test': { version: '1.64.1', license: 'Apache-2.0' },
  // Puerta de fidelidad: descodifica el frame y la captura para compararlos.
  pngjs: mit('7.0.0'),
  '@types/pngjs': mit('6.0.5'),
  '@testing-library/react': mit('16.3.3'),
  '@testing-library/jest-dom': mit('7.0.1'),
  '@testing-library/user-event': mit('14.6.12')
};

export const versionsOf = (catalog) =>
  Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]));
