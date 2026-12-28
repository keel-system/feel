#!/usr/bin/env node
// La equivalencia con React, medida (PLAN-FEEL-ASTRO.md, S4). Qué compara y con qué opciones: feel-react/scripts/lib/parity.js.
//
//   npm run parity-check -w @feel-system/feel-astro [-- --app store,forms-edge] [-- --astro-modules <proyecto>/node_modules]

import { parityCheck } from '../../feel-react/scripts/lib/parity.js';
import { appDir, feelAstro } from '../test/helpers.js';
import { serve } from './lib/serve.js';

await parityCheck({
  id: 'astro',
  label: 'Astro',
  served: true,
  generate: (ws, app) => feelAstro(ws, 'build', app, '--defaults', '--ui', 'vendor'),
  project: appDir,
  build: (dir, run) => run('npx', ['astro', 'build', '--outDir', 'dist-accept'], dir, { FEEL_MEDIA: 'true' }),
  dist: 'dist-accept',
  serve
});
