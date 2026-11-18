// Modelo de una aplicación feel en disco:
//
//   specs/<app>/
//     app.feel.yaml
//     layouts/<layout>.layout.feel.yaml            (layouts de la app)
//     modules/<módulo>/module.feel.yaml
//     modules/<módulo>/layouts/<layout>.layout.feel.yaml
//     modules/<módulo>/pages/<página>.page.feel.yaml
//
// loadApp() no valida nada: lee lo que hay y anota los errores de lectura. Validar es
// asunto de validate-app.js, que trabaja sobre este modelo.

import fs from 'node:fs';
import path from 'node:path';
import { APP_FILE, LAYOUT_SUFFIX, MODULE_FILE, PAGE_SUFFIX } from './assets.js';
import { readYaml } from './yaml.js';

const listFiles = (dir, suffix) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith(suffix))
        .map((e) => e.name)
        .sort()
    : [];

const listDirs = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
    : [];

function loadDoc(file, kind, name) {
  return { file, kind, name, ...readYaml(file) };
}

function loadLayouts(dir, scope) {
  return listFiles(dir, LAYOUT_SUFFIX).map((f) => ({
    ...loadDoc(path.join(dir, f), 'layout', f.slice(0, -LAYOUT_SUFFIX.length)),
    scope
  }));
}

export function loadApp(appDir) {
  const name = path.basename(appDir);
  const manifest = loadDoc(path.join(appDir, APP_FILE), 'app', name);
  const layouts = loadLayouts(path.join(appDir, 'layouts'), 'app');

  const modules = listDirs(path.join(appDir, 'modules')).map((moduleName) => {
    const moduleDir = path.join(appDir, 'modules', moduleName);
    const moduleFile = path.join(moduleDir, MODULE_FILE);
    const doc = fs.existsSync(moduleFile)
      ? loadDoc(moduleFile, 'module', moduleName)
      : { file: moduleFile, kind: 'module', name: moduleName, data: null, error: `falta ${MODULE_FILE}` };
    const pagesDir = path.join(moduleDir, 'pages');
    return {
      ...doc,
      dir: moduleDir,
      layouts: loadLayouts(path.join(moduleDir, 'layouts'), moduleName),
      pages: listFiles(pagesDir, PAGE_SUFFIX).map((f) => ({
        ...loadDoc(path.join(pagesDir, f), 'page', f.slice(0, -PAGE_SUFFIX.length)),
        module: moduleName
      }))
    };
  });

  const docs = [manifest, ...layouts, ...modules.flatMap((m) => [m, ...m.layouts, ...m.pages])];
  return { dir: appDir, name, manifest, layouts, modules, docs };
}

/** Las apps del workspace: carpetas de specs/ con manifiesto, en orden alfabético. */
export function listApps(root) {
  return listDirs(path.join(root, 'specs')).filter((d) => fs.existsSync(path.join(root, 'specs', d, APP_FILE)));
}

/**
 * Resuelve el argumento de un comando a la carpeta de una app: una ruta (specs/shop),
 * su manifiesto (specs/shop/app.feel.yaml) o un nombre (shop → specs/shop). Sin argumento,
 * la única app del workspace. `how` dice en el error cómo se elige una app en ese comando.
 */
export function resolveAppDir(root, arg, { how = '--app <app>' } = {}) {
  if (arg) {
    const candidates = [path.resolve(root, arg), path.join(root, 'specs', arg)];
    for (const candidate of candidates) {
      if (candidate.endsWith(APP_FILE) && fs.existsSync(candidate)) return path.dirname(candidate);
      if (fs.existsSync(path.join(candidate, APP_FILE))) return candidate;
    }
    throw new Error(`No encuentro la app «${arg}»: ni ${arg}/${APP_FILE} ni specs/${arg}/${APP_FILE}.`);
  }
  const apps = listApps(root);
  if (apps.length === 1) return path.join(root, 'specs', apps[0]);
  if (apps.length === 0) throw new Error('No hay ninguna app en specs/. Crea una con `feel new <app>`.');
  const named = apps.map((name) => {
    const title = readYaml(path.join(root, 'specs', name, APP_FILE)).data?.app?.title;
    return title && title !== name ? `${name} (${title})` : name;
  });
  throw new Error(`Hay varias apps: ${named.join(', ')}. Indica cuál: ${how}.`);
}

/** Ruta completa de una página: basePath del módulo + route de la página. */
export function fullRoute(basePath = '/', route = '/') {
  const joined = `${basePath.replace(/\/+$/, '')}/${route.replace(/^\/+/, '')}`;
  return joined.replace(/\/+$/, '') || '/';
}

/**
 * Layout con el que se pinta una página y de dónde sale: el suyo, el de su módulo o el de la app
 * (routing.layout). `name` es 'none' si la página se pinta sin layout, o null si nadie declara uno.
 */
export function effectiveLayout(page = {}, module = {}, app = {}) {
  if (page.layout) return { name: page.layout, source: 'page' };
  if (module.layout) return { name: module.layout, source: 'module' };
  if (app.routing?.layout) return { name: app.routing.layout, source: 'app' };
  return { name: null, source: null };
}

/**
 * Recorre todas las secciones de una página, incluidas las de pestañas y modales.
 * `visit(section, where)` recibe además una descripción legible de dónde está.
 */
export function walkSections(page, visit) {
  const walk = (sections, where) => {
    for (const section of sections ?? []) {
      if (!section || typeof section !== 'object') continue;
      const here = `${where}sections.${section.id}`;
      visit(section, here);
      for (const tab of section.tabs ?? []) walk(tab.sections, `${here}.tabs.${tab.id}.`);
    }
  };
  walk(page.sections, '');
  for (const modal of page.modals ?? []) walk(modal.sections, `modals.${modal.id}.`);
}

/** Todas las acciones de una sección, con su lista de origen. */
export function sectionActions(section) {
  return [
    ...(section.actions ?? []).map((a) => ({ action: a, list: 'actions' })),
    ...(section.rowActions ?? []).map((a) => ({ action: a, list: 'rowActions' }))
  ];
}

/**
 * Qué páginas usa cada operación (`<servicio>.<operationId>` → ['<módulo>/<página>', …]): secciones,
 * acciones y opciones de campos y filtros. Sirve para decir a quién afecta un cambio de contrato.
 */
export function operationUsage(model) {
  const usage = new Map();
  const use = (ref, page) => {
    if (!ref) return;
    if (!usage.has(ref)) usage.set(ref, new Set());
    usage.get(ref).add(page);
  };
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      const id = `${module.name}/${page.name}`;
      walkSections(page.data, (section) => {
        use(section.operation, id);
        for (const field of [...(section.fields ?? []), ...(section.filters ?? [])]) use(field.options?.operation, id);
        for (const { action } of sectionActions(section)) use(action.operation, id);
      });
    }
  }
  return new Map([...usage].map(([ref, pages]) => [ref, [...pages].sort()]));
}
