import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import YAML from 'yaml';
import { FRAGMENT_SUFFIX, LAYOUT_SUFFIX, MODULE_FILE, PAGE_SUFFIX, requireWorkspace } from '../lib/assets.js';
import { resolveAppDir } from '../lib/app.js';
import { COPY_LINK_HINT, isDesignUrl, parseFigmaUrl } from '../lib/figma.js';
import { assertName, renderTemplate, titleOf, writeNew } from '../lib/scaffold.js';

// Las plantillas traen la referencia comentada en su sitio; add la sustituye por la real.
const REFERENCE_HINT = /^# reference:\n(?:#   .*\n)+/m;

function report(root, file, what) {
  console.log(`  ${pc.green('+')} ${path.relative(root, file).split(path.sep).join('/')}`);
  console.log(pc.green(`✔ ${what}`));
}

/**
 * Pone reference.figma / reference.image en un YAML renderizado. La imagen se copia junto
 * al archivo (con el nombre de la pieza) para que el diseño viaje entero en git.
 */
function withReference(content, file, { figma, image }) {
  if (!figma && !image) return content;
  const reference = {};
  if (figma) {
    const parsed = parseFigmaUrl(figma);
    if (!isDesignUrl(parsed)) {
      throw new Error(`--figma debe ser una URL de diseño (figma.com/design/…), no de prototipo ni de FigJam: ${figma}`);
    }
    if (!parsed.nodeId) {
      console.log(pc.yellow(`  ! --figma es la URL del archivo, no la de un frame (${COPY_LINK_HINT}). Corrígela en reference.figma.`));
    }
    reference.figma = figma;
  }
  if (image) {
    const source = path.resolve(image);
    if (!fs.existsSync(source)) throw new Error(`No existe la imagen ${image}.`);
    const base = path.basename(file).replace(/\.(page|layout)\.feel\.yaml$/, '');
    const target = path.join(path.dirname(file), `${base}${path.extname(source).toLowerCase()}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (path.resolve(target) !== source) fs.copyFileSync(source, target);
    reference.image = `./${path.basename(target)}`;
  }
  const block = YAML.stringify({ reference }, { lineWidth: 0 });
  return REFERENCE_HINT.test(content) ? content.replace(REFERENCE_HINT, block) : `${content}${block}`;
}

export function addModule(name, { app, basePath, title } = {}) {
  const root = requireWorkspace();
  assertName(name, 'El nombre del módulo');
  const appDir = resolveAppDir(root, app);
  const file = path.join(appDir, 'modules', name, MODULE_FILE);
  const route = basePath ?? `/${name}`;
  if (!route.startsWith('/')) throw new Error('--base-path debe empezar por /.');

  writeNew(file, renderTemplate('module/module.feel.yaml', { MODULE: name, TITLE: title ?? titleOf(name), BASE_PATH: route }));
  fs.mkdirSync(path.join(appDir, 'modules', name, 'pages'), { recursive: true });
  report(root, file, `Módulo ${name} creado en ${route}.`);
}

export function addPage(target, { app, route, title, figma, image } = {}) {
  const root = requireWorkspace();
  const [moduleName, pageName, extra] = (target ?? '').split('/');
  if (!pageName || extra !== undefined) throw new Error('Indica la página como <módulo>/<página> (catalog/product-list).');
  assertName(moduleName, 'El nombre del módulo');
  assertName(pageName, 'El nombre de la página');

  const appDir = resolveAppDir(root, app);
  const moduleDir = path.join(appDir, 'modules', moduleName);
  if (!fs.existsSync(path.join(moduleDir, MODULE_FILE))) {
    throw new Error(`El módulo «${moduleName}» no existe. Créalo con \`feel add module ${moduleName}\`.`);
  }
  const pageRoute = route ?? `/${pageName}`;
  if (!pageRoute.startsWith('/')) throw new Error('--route debe empezar por /.');

  const file = path.join(moduleDir, 'pages', `${pageName}${PAGE_SUFFIX}`);
  const content = renderTemplate('page/page.feel.yaml', { PAGE: pageName, TITLE: title ?? titleOf(pageName), ROUTE: pageRoute });
  writeNew(file, withReference(content, file, { figma, image }));
  report(root, file, `Página ${moduleName}/${pageName} creada.`);
}

export function addLayout(name, { app, module, title, figma, image } = {}) {
  const root = requireWorkspace();
  assertName(name, 'El nombre del layout');
  const appDir = resolveAppDir(root, app);
  let dir = path.join(appDir, 'layouts');
  if (module) {
    assertName(module, 'El nombre del módulo');
    const moduleDir = path.join(appDir, 'modules', module);
    if (!fs.existsSync(path.join(moduleDir, MODULE_FILE))) throw new Error(`El módulo «${module}» no existe.`);
    dir = path.join(moduleDir, 'layouts');
  }
  const file = path.join(dir, `${name}${LAYOUT_SUFFIX}`);
  const content = renderTemplate('layout/layout.feel.yaml', { LAYOUT: name, TITLE: title ?? titleOf(name) });
  writeNew(file, withReference(content, file, { figma, image }));
  report(root, file, `Layout ${name} creado${module ? ` en el módulo ${module}` : ''}.`);
}

export function addFragment(name, { app, sections = false } = {}) {
  const root = requireWorkspace();
  assertName(name, 'El nombre del fragmento');
  const appDir = resolveAppDir(root, app);
  const file = path.join(appDir, 'fragments', `${name}${FRAGMENT_SUFFIX}`);
  const kind = sections ? 'sections' : 'fields';
  writeNew(file, renderTemplate(`fragment/${kind}.fragment.feel.yaml`, { FRAGMENT: name }));
  report(root, file, `Fragmento ${name} creado: úsalo con «- use: ${name}» en ${sections ? 'las secciones de una página' : 'los campos de una sección'}.`);
}
