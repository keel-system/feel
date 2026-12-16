// Versiones EXACTAS de lo que instala el proyecto generado, con su licencia (SPDX). React no
// tiene LTS: se fija la última estable y se sube a mano, medida con `npm run react-check`.
//
// Restricciones medidas:
//   - TypeScript 6.0: typescript-eslint 8.73 exige <6.1 (TypeScript 7 aún no se puede lintar).
//   - ESLint 9: eslint-plugin-jsx-a11y 6.10 no admite ESLint 10.
//   - React Compiler en Vite 8: @vitejs/plugin-react 6 + @rolldown/plugin-babel + reactCompilerPreset.
//   - Vitest, siempre la última publicada: sus peers opcionales (@vitest/browser-playwright…) exigen la
//     misma versión exacta y npm 10 resuelve la última; con una anterior, `npm install` rompe (`edgesOut`).

export const DEPENDENCIES = {
  react: { version: '19.3.1', license: 'MIT' },
  'react-dom': { version: '19.3.1', license: 'MIT' },
  '@tanstack/react-router': { version: '1.170.46', license: 'MIT' },
  '@tanstack/react-query': { version: '5.108.0', license: 'MIT' },
  zustand: { version: '5.1.0', license: 'MIT' },
  zod: { version: '4.6.7', license: 'MIT' },
  'react-hook-form': { version: '7.92.0', license: 'MIT' },
  '@hookform/resolvers': { version: '7.0.4', license: 'MIT' },
  'openapi-fetch': { version: '0.17.0', license: 'MIT' },
  // Also a runtime dependency: a build with VITE_API_MOCKS=true serves the mocks.
  msw: { version: '3.0.7', license: 'MIT' },
  'class-variance-authority': { version: '0.7.1', license: 'Apache-2.0' },
  clsx: { version: '2.1.1', license: 'MIT' },
  '@feel-system/ui': { version: '^0.1.0', license: 'MIT' }
};

export const DEV_DEPENDENCIES = {
  vite: { version: '8.3.8', license: 'MIT' },
  '@vitejs/plugin-react': { version: '6.3.0', license: 'MIT' },
  '@rolldown/plugin-babel': { version: '0.3.1', license: 'MIT' },
  '@babel/core': { version: '8.1.2', license: 'MIT' },
  'babel-plugin-react-compiler': { version: '1.0.0', license: 'MIT' },
  tailwindcss: { version: '4.3.5', license: 'MIT' },
  '@tailwindcss/vite': { version: '4.3.5', license: 'MIT' },
  typescript: { version: '6.0.3', license: 'Apache-2.0' },
  '@types/react': { version: '19.3.0', license: 'MIT' },
  '@types/react-dom': { version: '19.3.0', license: 'MIT' },
  '@types/node': { version: '26.6.6', license: 'MIT' },
  eslint: { version: '9.39.5', license: 'MIT' },
  '@eslint/js': { version: '9.39.5', license: 'MIT' },
  'typescript-eslint': { version: '8.73.0', license: 'MIT' },
  'eslint-plugin-react-hooks': { version: '7.1.1', license: 'MIT' },
  'eslint-plugin-jsx-a11y': { version: '6.10.2', license: 'MIT' },
  'eslint-plugin-boundaries': { version: '7.4.4', license: 'MIT' },
  globals: { version: '17.14.0', license: 'MIT' },
  vitest: { version: '5.1.2', license: 'MIT' },
  jsdom: { version: '31.0.1', license: 'MIT' },
  '@testing-library/react': { version: '16.3.3', license: 'MIT' },
  '@testing-library/jest-dom': { version: '7.0.1', license: 'MIT' },
  '@testing-library/user-event': { version: '14.6.12', license: 'MIT' },
  // Acceptance tests (npm run accept); the browser is downloaded by the `preaccept` and `predesign:screens` scripts.
  '@playwright/test': { version: '1.64.1', license: 'Apache-2.0' },
  // Design fidelity gate (npm run design:fidelity): decodes the frame and the screenshot to compare them.
  pngjs: { version: '7.0.0', license: 'MIT' },
  '@types/pngjs': { version: '6.0.5', license: 'MIT' }
};

export const versionsOf = (catalog) =>
  Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b)).map(([name, { version }]) => [name, version]));
