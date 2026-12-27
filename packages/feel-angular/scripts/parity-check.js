#!/usr/bin/env node
// La equivalencia con React, medida (PLAN-FEEL-ANGULAR.md, A8). Qué compara y con qué opciones: feel-react/scripts/lib/parity.js.
//
//   npm run parity-check -w @feel-system/feel-angular [-- --app store,forms-edge] [-- --angular-modules <proyecto>/node_modules]

import { parityCheck } from '../../feel-react/scripts/lib/parity.js';
import { appDir, feelAngular } from '../test/helpers.js';

await parityCheck({
  id: 'angular',
  label: 'Angular',
  generate: (ws, app) => feelAngular(ws, 'build', app, '--defaults', '--ui', 'vendor'),
  project: appDir,
  build: (dir, run) => run('npx', ['ng', 'build', '--configuration', 'accept', '--output-path', 'dist-accept'], dir),
  dist: 'dist-accept/browser'
});
