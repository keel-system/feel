#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import { packageVersion } from './lib/assets.js';
import { build } from './commands/build.js';
import { plan } from './commands/plan.js';

/** Los errores esperados (app inexistente, proyecto ya generado…) se dicen en una línea, sin traza. */
const run = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (error) {
    console.error(pc.red(`✖ ${error.message}`));
    process.exitCode = 1;
  }
};

const program = new Command();

program
  .name('feel-expo')
  .description('Genera apps/<app>-expo/ desde un diseño feel: una app Expo (Android e iOS) que arranca contra mocks.')
  .version(packageVersion());

program
  .command('build')
  .description('Genera (o con --refresh, actualiza) apps/<app>-expo/ desde specs/<app>')
  .argument('[app]', 'specs/<app>, su manifiesto o el nombre de la app (por defecto, la única)')
  .option('--refresh', 'actualiza un proyecto ya generado: reescribe lo del generador que nadie tocó', false)
  .option('--prune', 'con --refresh: borra también las semillas del agente sin tocar que el diseño ya no produce', false)
  .option('-f, --force', 'reescribe también los archivos del generador tocados a mano', false)
  .option('--defaults', 'no pregunta el stack: toma las opciones por defecto', false)
  .option('--accept-unready', 'genera aunque `feel validate --ready` falle (queda estampado)', false)
  .option('--accept-unapproved', 'genera aunque el diseño haya cambiado después de `feel approve` (queda estampado)', false)
  .option('--app-id <id>', 'identificador de la app en las tiendas (com.empresa.app); se guarda en feel-stack.json')
  .action(run((app, options) => build(app, options)));

program
  .command('check')
  .description('No escribe nada: dice si el diseño es generable y qué cambiaría en el proyecto')
  .argument('[app]', 'specs/<app> o el nombre de la app')
  .option('--accept-unready', 'evalúa como lo haría build --accept-unready', false)
  .option('--accept-unapproved', 'evalúa como lo haría build --accept-unapproved', false)
  .option('--app-id <id>', 'evalúa con ese identificador de la app')
  .action(run((app, options) => build(app, { ...options, check: true })));

program
  .command('plan')
  .description('Sin generar nada: enseña en el visor cómo quedará el proyecto (archivos, dueños, lo que queda por resolver y lo que se comprobará)')
  .argument('[app]', 'specs/<app> o el nombre de la app')
  .option('--figma', 'pinta también cada página sobre su frame de Figma (FIGMA_TOKEN)', false)
  .option('--open', 'abre el visor en el navegador', false)
  .action(run((app, options) => plan(app, options)));

await program.parseAsync();
