// Versiones EXACTAS de lo que instala el proyecto generado, con su licencia (SPDX). Se suben a mano, medidas con
// `npm run angular-check`.
//
// Restricciones medidas (A0 de PLAN-FEEL-ANGULAR.md):
//   - TypeScript 6.0: @angular/build 22 exige >=6.0 <6.1.
//   - @ngrx/signals sigue los mayores de Angular.
//   - Los paquetes @angular/* de framework, todos en la misma versión exacta; cli y build llevan la suya.

const mit = (version) => ({ version, license: 'MIT' });

export const DEPENDENCIES = {
  '@angular/aria': mit('22.3.5'),
  '@angular/cdk': mit('22.3.5'),
  '@angular/common': mit('22.3.4'),
  '@angular/compiler': mit('22.3.4'),
  '@angular/core': mit('22.3.4'),
  '@angular/forms': mit('22.3.4'),
  '@angular/platform-browser': mit('22.3.4'),
  '@angular/router': mit('22.3.4'),
  '@ngrx/signals': mit('22.0.1'),
  '@tanstack/angular-query': mit('5.108.9'),
  rxjs: { version: '7.8.2', license: 'Apache-2.0' },
  tslib: { version: '2.8.1', license: '0BSD' },
  zod: mit('4.6.7'),
  'class-variance-authority': { version: '0.7.1', license: 'Apache-2.0' },
  clsx: mit('2.1.1'),
  '@feel-system/ui': mit('^0.1.0')
};

export const DEV_DEPENDENCIES = {
  '@angular/build': mit('22.3.2'),
  '@angular/cli': mit('22.3.2'),
  '@angular/compiler-cli': mit('22.3.4'),
  tailwindcss: mit('4.3.5'),
  '@tailwindcss/postcss': mit('4.3.5'),
  postcss: mit('^8.5.0'),
  typescript: { version: '6.0.3', license: 'Apache-2.0' },
  '@types/node': mit('26.6.6'),
  eslint: mit('10.17.0'),
  '@eslint/js': mit('10.0.1'),
  'typescript-eslint': mit('8.73.0'),
  'angular-eslint': mit('22.9.0'),
  'eslint-plugin-boundaries': mit('7.4.4'),
  globals: mit('17.14.0'),
  // Only the development configuration imports it: a production build never contains the mocks.
  msw: mit('3.0.13'),
  vitest: mit('5.1.2'),
  jsdom: mit('31.0.1'),
  '@testing-library/dom': mit('10.4.2'),
  '@testing-library/jest-dom': mit('7.0.1'),
  '@testing-library/user-event': mit('14.6.12'),
  // Acceptance tests (npm run accept); the browser is downloaded by the `preaccept` and `predesign:screens` scripts.
  '@playwright/test': { version: '1.64.1', license: 'Apache-2.0' },
  // Design fidelity gate (npm run design:fidelity): decodes the frame and the screenshot to compare them.
  pngjs: mit('7.0.0'),
  '@types/pngjs': mit('6.0.5')
};

export const versionsOf = (catalog) =>
  Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]));
