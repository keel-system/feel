#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import { packageVersion } from './lib/assets.js';
import { exportFigma } from '@feel-system/feel-core';
import { buildProject, planProject } from '@feel-system/feel-core/gen/code';
import { generator } from './lib/generator.js';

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
  .name('feel-astro')
  .description('Genera apps/<app>-astro/ desde un diseño feel: una app Astro servida página a página, con islas de React.')
  .version(packageVersion());

program
  .command('build')
  .description('Genera (o con --refresh, actualiza) apps/<app>-astro/ desde specs/<app>')
  .argument('[app]', 'specs/<app>, su manifiesto o el nombre de la app (por defecto, la única)')
  .option('--refresh', 'actualiza un proyecto ya generado: reescribe lo del generador que nadie tocó', false)
  .option('--prune', 'con --refresh: borra también las semillas del agente sin tocar que el diseño ya no produce', false)
  .option('-f, --force', 'reescribe también los archivos del generador tocados a mano', false)
  .option('--defaults', 'no pregunta el stack: toma las opciones por defecto', false)
  .option('--accept-unready', 'genera aunque `feel validate --ready` falle (queda estampado)', false)
  .option('--accept-unapproved', 'genera aunque el diseño haya cambiado después de `feel approve` (queda estampado)', false)
  .option('--ui <modo>', 'de dónde sale @feel-system/ui: registry (npm), vendor (empaquetado en vendor/) o link (carpeta local); se guarda en feel-stack.json')
  .action(run((app, options) => buildProject(generator, app, options)));

program
  .command('check')
  .description('No escribe nada: dice si el diseño es generable y qué cambiaría en el proyecto')
  .argument('[app]', 'specs/<app> o el nombre de la app')
  .option('--accept-unready', 'evalúa como lo haría build --accept-unready', false)
  .option('--accept-unapproved', 'evalúa como lo haría build --accept-unapproved', false)
  .option('--ui <modo>', 'evalúa con ese origen de @feel-system/ui (registry, vendor o link)')
  .action(run((app, options) => buildProject(generator, app, { ...options, check: true })));

program
  .command('plan')
  .description('Sin generar nada: enseña en el visor cómo quedará el proyecto (archivos, dueños, rutas, accesos, datos y lo que queda por resolver)')
  .argument('[app]', 'specs/<app> o el nombre de la app')
  .option('--figma', 'pinta también cada página sobre su frame de Figma (FIGMA_TOKEN)', false)
  .option('--open', 'abre el visor en el navegador', false)
  .action(run((app, options) => planProject(generator, app, options)));

program
  .command('figma')
  .description('Recursos del diseño en Figma (con FIGMA_TOKEN del entorno o del .env del workspace)')
  .command('export')
  .description('Exporta nodos de Figma (logos, fotos, iconos, decoración) a archivos: lo estático del frame que la vista dibuja tal cual')
  .argument('<urls...>', 'URLs de Figma con node-id (clic derecho → Copy link to selection)')
  .option('--out <carpeta>', 'carpeta de salida', '.')
  .option('--format <formato>', 'png, jpg o svg (sin él, según el nodo: svg si es vectorial, jpg si es una foto opaca, png si necesita transparencia)')
  .option('--scale <n>', 'escala del render de png y jpg (sin ella, 2; 1 si el nodo pasa de 1200 px)')
  .option('--name <nombre>', 'nombre del archivo (sin extensión), con una sola URL')
  .action(run((urls, options) => exportFigma(urls, options)));

await program.parseAsync();
