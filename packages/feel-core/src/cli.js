#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import { packageVersion } from './lib/assets.js';
import { approve } from './commands/approve.js';
import { init } from './commands/init.js';
import { createApp } from './commands/new.js';
import { addFragment, addLayout, addModule, addPage } from './commands/add.js';
import { addContract, examplesContract, fakeContract, listContracts } from './commands/contract.js';
import { addDesignFile } from './commands/design.js';
import { migrate } from './commands/migrate.js';
import { extractTranslations } from './commands/i18n.js';
import { validate } from './commands/validate.js';
import { describe } from './commands/describe.js';
import { list } from './commands/list.js';
import { needs } from './commands/needs.js';
import { preview } from './commands/preview.js';
import { exportFigma } from './commands/figma.js';

/** Los errores esperados (nombre inválido, app inexistente…) se dicen en una línea, sin traza. */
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
  .name('feel')
  .description('Diseña aplicaciones web como artefactos agnósticos de framework y genera implementaciones con agentes.')
  .version(packageVersion());

program
  .command('init')
  .description('Siembra un workspace feel en el directorio actual (skills, schema, plantillas, docs)')
  .option('-f, --force', 'sobrescribe archivos existentes', false)
  .option('--check', 'no escribe: falla si el payload del workspace quedó atrás respecto a esta CLI', false)
  .action(run((options) => init(options)));

program
  .command('new')
  .description('Crea specs/<app>/ desde plantillas: manifiesto y layout principal')
  .argument('<app>', 'nombre de la app en inglés y kebab-case (ej. backoffice)')
  .option('--title <título>', 'nombre visible')
  .option('--figma <url>', 'URL del ARCHIVO de Figma de la app (design.figma)')
  .action(run((app, options) => createApp(app, options)));

program
  .command('approve')
  .description('Da por bueno el plano que enseña el visor (specs/<app>/approval.json): si el diseño cambia después, build se detiene y dice qué cambió')
  .argument('[app]', 'specs/<app> o el nombre de la app (por defecto, la única)')
  .option('--check', 'no escribe: exit code 1 si lo aprobado no es lo que hay', false)
  .action(run((app, options) => approve(app, options)));

const add = program.command('add').description('Añade un módulo, una página, un layout o un fragmento a una app');

add
  .command('module')
  .description('Crea modules/<módulo>/module.feel.yaml')
  .argument('<módulo>', 'nombre del módulo (ej. catalog)')
  .option('--app <app>', 'app destino (por defecto, la única de specs/)')
  .option('--base-path <ruta>', 'prefijo de las rutas del módulo (por defecto /<módulo>)')
  .option('--title <título>', 'nombre visible')
  .action(run((name, options) => addModule(name, options)));

add
  .command('page')
  .description('Crea modules/<módulo>/pages/<página>.page.feel.yaml')
  .argument('<módulo/página>', 'p. ej. catalog/product-list')
  .option('--app <app>', 'app destino (por defecto, la única de specs/)')
  .option('--route <ruta>', 'ruta relativa al módulo (por defecto /<página>)')
  .option('--title <título>', 'título visible')
  .option('--figma <url>', 'URL del frame de Figma de la página')
  .option('--image <archivo>', 'captura de referencia: se copia junto a la página')
  .action(run((ref, options) => addPage(ref, options)));

add
  .command('layout')
  .description('Crea un layout de la app (layouts/) o de un módulo (--module)')
  .argument('<layout>', 'nombre del layout (ej. auth)')
  .option('--app <app>', 'app destino (por defecto, la única de specs/)')
  .option('--module <módulo>', 'crea el layout dentro de un módulo')
  .option('--title <título>', 'nombre visible')
  .option('--figma <url>', 'URL del frame de Figma del layout')
  .option('--image <archivo>', 'captura de referencia: se copia junto al layout')
  .action(run((name, options) => addLayout(name, options)));

add
  .command('fragment')
  .description('Crea fragments/<fragmento>.fragment.feel.yaml: campos (o secciones) que varias páginas usan con `use:`')
  .argument('<fragmento>', 'nombre del fragmento (ej. address)')
  .option('--app <app>', 'app destino (por defecto, la única de specs/)')
  .option('--sections', 'un fragmento de secciones (por defecto, de campos)', false)
  .action(run((name, options) => addFragment(name, options)));

const contract = program.command('contract').description('Contratos de los servicios de backend que consumen las apps (contracts/)');

contract
  .command('add')
  .description('Copia el openapi.yaml (y su INTEGRATION.md) de un servicio a contracts/<servicio>/')
  .argument('<servicio>', 'nombre del servicio (ej. catalog)')
  .option('--from <origen>', 'archivo openapi, carpeta que lo contiene o workspace keel (docs/<servicio>/openapi.yaml)')
  .option('--app <app>', 'app en cuyo manifiesto se registra (por defecto, la única de specs/)')
  .action(run((service, options) => addContract(service, options)));

contract
  .command('fake')
  .description('Deriva un contrato PROVISIONAL de las demandas (needs) de un servicio para generar el front sin esperar al backend')
  .argument('<servicio>', 'servicio de las demandas (needs.service)')
  .option('--app <app>', 'app cuyas demandas se derivan (por defecto, la única de specs/)')
  .option('--unassigned', 'incluye también las demandas sin servicio', false)
  .action(run((service, options) => fakeContract(service, options)));

contract
  .command('examples')
  .description('Lleva a un contrato PROVISIONAL el contenido de ejemplo del diseño: textos e imágenes de cada colección, leídos de Figma (FIGMA_TOKEN)')
  .argument('<servicio>', 'servicio cuyo contrato provisional se completa')
  .option('--app <app>', 'app cuyas colecciones se leen (por defecto, la única de specs/)')
  .action(run((service, options) => examplesContract(service, options)));

contract
  .command('list', { isDefault: true })
  .description('Lista los contratos y sus operaciones referenciables')
  .action(run(() => listContracts()));

const figma = program.command('figma').description('Recursos del diseño en Figma (con FIGMA_TOKEN)');

figma
  .command('export')
  .description('Exporta nodos de Figma (logos, fotos, iconos, decoración) a archivos: lo estático del frame que la vista dibuja tal cual')
  .argument('<urls...>', 'URLs de Figma con node-id (clic derecho → Copy link to selection)')
  .option('--out <carpeta>', 'carpeta de salida', '.')
  .option('--format <formato>', 'png, jpg o svg (sin él, según el nodo: svg si es vectorial, jpg si es una foto opaca, png si necesita transparencia)')
  .option('--scale <n>', 'escala del render de png y jpg (sin ella, 2; 1 si el nodo pasa de 1200 px)')
  .option('--name <nombre>', 'nombre del archivo (sin extensión), con una sola URL')
  .action(run((urls, options) => exportFigma(urls, options)));

program
  .command('validate')
  .description('Valida una app: schema por archivo + referencias cruzadas + obligaciones de cierre')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .option('--wip', 'diseño en progreso: las referencias rotas son avisos, no errores', false)
  .option('--ready', 'diseño listo para generar: lo pendiente pasa a ser error', false)
  .action(run((app, options) => validate(app, options)));

program
  .command('migrate')
  .description('Sube app.feel.yaml a la última versión del DSL y reescribe lo que cambie de forma')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .action(run((app) => migrate(app)));

const i18n = program.command('i18n').description('Traducciones de los textos de una app (i18n del app.feel.yaml)');

i18n
  .command('extract')
  .description('Deja specs/<app>/i18n/<locale>.yaml de cada idioma con las claves de los textos del diseño: conserva lo traducido, deja vacío lo nuevo y quita lo que sobra')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .option('--locale <idioma>', 'solo ese idioma')
  .action(run((app, options) => extractTranslations(app, options)));

program
  .command('needs')
  .description('Lista las demandas de datos (needs) sin contrato y las escribe en specs/<app>/API-NEEDS.md para el backend')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .action(run((app) => needs(app)));

program
  .command('describe')
  .description('Resume una app: módulos, páginas, rutas, estado y referencias de diseño')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .option('--frames', 'en su lugar, los frames de Figma que ya cita el spec, por archivo: lo que una entrega nueva no repite', false)
  .action(run((app, options) => describe(app, options)));

const design = program.command('design').description('Archivos de Figma de una app, cuando el diseño llega por entregas');

design
  .command('add')
  .description('Registra un archivo de Figma en la app (design.figma si no hay ninguno, si no design.files)')
  .argument('<url>', 'URL del ARCHIVO de Figma (sin node-id)')
  .option('--app <app>', 'app destino (por defecto, la única de specs/)')
  .option('--scope <qué cubre>', 'qué trae esta entrega: un módulo, un flujo, un sprint')
  .option('--notes <texto>', 'notas para la siguiente sesión')
  .action(run((url, options) => addDesignFile(url, options)));

program
  .command('preview')
  .description('Pinta la app como HTML estático: mapa y, por página, su jerarquía (módulo, página, layout, secciones, CTA) sobre Figma o una maqueta')
  .argument('[app]', 'nombre de la app o ruta (por defecto, la única de specs/)')
  .option('--out <dir>', 'carpeta de salida (por defecto, specs/<app>/.preview)')
  .option('--open', 'abre el preview en el navegador', false)
  .option('--figma', 'dibuja la jerarquía sobre el frame de Figma de cada página (FIGMA_TOKEN en el entorno o en .env)', false)
  .option('--all', 'todas las apps de specs/, con un índice del proyecto en specs/.preview/index.html', false)
  .action(run((app, options) => preview(app, options)));

program
  .command('list')
  .description('Lista los generadores conocidos y su paquete npm')
  .action(run(() => list()));

await program.parseAsync();
