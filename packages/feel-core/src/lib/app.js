// Modelo de una aplicación feel en disco:
//
//   specs/<app>/
//     app.feel.yaml
//     layouts/<layout>.layout.feel.yaml            (layouts de la app)
//     modules/<módulo>/module.feel.yaml
//     modules/<módulo>/layouts/<layout>.layout.feel.yaml
//     modules/<módulo>/pages/<página>.page.feel.yaml
//     fragments/<fragmento>.fragment.feel.yaml       (campos o secciones reutilizables, DSL 0.2)
//     i18n/<locale>.yaml                             (traducciones de los textos, DSL 0.2)
//
// loadApp() no valida nada: lee lo que hay y anota los errores de lectura. Validar es
// asunto de validate-app.js, que trabaja sobre este modelo.
//
// Los fragmentos se expanden aquí: el `data` de cada página ya trae sus campos y secciones en lugar de
// cada `- use: <fragmento>`, así el resto del sistema no los ve. Lo escrito queda en `raw` (es lo que se
// valida contra el schema) y lo que no se pudo expandir, en `fragmentErrors` (REF-FRAGMENT).

import fs from 'node:fs';
import path from 'node:path';
import { APP_FILE, FRAGMENT_SUFFIX, LAYOUT_SUFFIX, MODULE_FILE, PAGE_SUFFIX } from './assets.js';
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

// ── Fragmentos ───────────────────────────────────────────────────────────────

const ORIGINS = new WeakMap();

/**
 * Dónde está escrita una sección del `data` expandido: `{ file, path }` en la página, o en el fragmento
 * del que sale. Lo necesita quien reescribe el YAML (feel contract fake) para tocar el archivo correcto.
 */
export function sourceOf(section) {
  return ORIGINS.get(section) ?? null;
}

const isUse = (item) => Boolean(item) && typeof item === 'object' && !Array.isArray(item) && typeof item.use === 'string';

/** Campos de un fragmento con `with.prefix`: street → shipping.street, y lo que los cita (match, form.*). */
function prefixFields(fields, prefix) {
  if (!prefix) return fields;
  const own = new Set(fields.map((f) => String(f?.name ?? '').split('.')[0]));
  const rename = (name) => (own.has(String(name).split('.')[0]) ? `${prefix}.${name}` : name);
  return fields.map((field) => {
    if (!field || typeof field !== 'object') return field;
    const out = { ...field, name: `${prefix}.${field.name}` };
    if (field.validation?.match) out.validation = { ...field.validation, match: rename(field.validation.match) };
    if (field.options?.params) {
      const params = Object.entries(field.options.params).map(([key, value]) => {
        const form = typeof value === 'string' ? /^form\.(.+)$/.exec(value) : null;
        return [key, form ? `form.${rename(form[1])}` : value];
      });
      out.options = { ...field.options, params: Object.fromEntries(params) };
    }
    return out;
  });
}

/** Secciones de un fragmento con `with.prefix`: summary → shipping-summary (también las de sus pestañas). */
function prefixSection(section, prefix) {
  if (!section || typeof section !== 'object') return;
  if (typeof section.id === 'string') section.id = `${prefix}-${section.id}`;
  for (const tab of section.tabs ?? []) for (const inner of tab?.sections ?? []) prefixSection(inner, prefix);
}

/** Expande los `use:` de una página. Devuelve el `data` expandido, los fallos y los fragmentos usados. */
function expandPage(data, file, fragments) {
  const errors = [];
  const used = new Set();

  const resolve = (item, kind, stack, where) => {
    const name = item.use;
    const label = `${where}use: ${name}`;
    if (stack.includes(name)) {
      errors.push(`${label}: el fragmento se usa a sí mismo (${[...stack, name].join(' → ')})`);
      return null;
    }
    const fragment = fragments.get(name);
    if (!fragment) {
      errors.push(`${label}: el fragmento «${name}» no existe en fragments/`);
      return null;
    }
    used.add(name);
    if (!fragment.data) return null; // su error de lectura ya sale en su archivo
    if (!Array.isArray(fragment.data[kind])) {
      errors.push(`${label}: «${name}» no es un fragmento de ${kind === 'fields' ? 'campos' : 'secciones'}`);
      return null;
    }
    return fragment;
  };

  const expandFields = (list, stack, where) => {
    const out = [];
    for (const item of list) {
      if (!isUse(item)) {
        // Un group o un repeater lleva sus propios campos, que también pueden usar fragmentos.
        out.push(item && Array.isArray(item.fields) ? { ...item, fields: expandFields(item.fields, stack, `${where}${item.name}.`) } : item);
        continue;
      }
      const fragment = resolve(item, 'fields', stack, where);
      if (fragment) out.push(...prefixFields(expandFields(fragment.data.fields, [...stack, item.use], where), item.with?.prefix));
    }
    return out;
  };

  const expandSections = (list, origin, stack, where) => {
    const out = [];
    list.forEach((item, index) => {
      if (isUse(item)) {
        const fragment = resolve(item, 'sections', stack, where);
        if (!fragment) return;
        const inner = expandSections(fragment.data.sections, { file: fragment.file, path: ['sections'] }, [...stack, item.use], where);
        if (item.with?.prefix) for (const section of inner) prefixSection(section, item.with.prefix);
        out.push(...inner);
        return;
      }
      if (!item || typeof item !== 'object') {
        out.push(item);
        return;
      }
      const at = [...origin.path, index];
      const here = `${where}sections.${item.id}`;
      const section = { ...item };
      for (const key of ['fields', 'filters']) {
        if (Array.isArray(item[key])) section[key] = expandFields(item[key], stack, `${here}.${key}.`);
      }
      if (Array.isArray(item.tabs)) {
        section.tabs = item.tabs.map((tab, t) =>
          tab && Array.isArray(tab.sections)
            ? { ...tab, sections: expandSections(tab.sections, { file: origin.file, path: [...at, 'tabs', t, 'sections'] }, stack, `${here}.tabs.${tab.id}.`) }
            : tab
        );
      }
      ORIGINS.set(section, { file: origin.file, path: at });
      out.push(section);
    });
    return out;
  };

  const expanded = { ...data };
  if (Array.isArray(data.sections)) expanded.sections = expandSections(data.sections, { file, path: ['sections'] }, [], '');
  if (Array.isArray(data.modals)) {
    expanded.modals = data.modals.map((modal, i) =>
      modal && Array.isArray(modal.sections)
        ? { ...modal, sections: expandSections(modal.sections, { file, path: ['modals', i, 'sections'] }, [], `modals.${modal.id}.`) }
        : modal
    );
  }
  return { data: expanded, errors, used: [...used].sort() };
}

export function loadApp(appDir) {
  const name = path.basename(appDir);
  const manifest = loadDoc(path.join(appDir, APP_FILE), 'app', name);
  const layouts = loadLayouts(path.join(appDir, 'layouts'), 'app');
  const fragmentsDir = path.join(appDir, 'fragments');
  const fragments = listFiles(fragmentsDir, FRAGMENT_SUFFIX).map((f) =>
    loadDoc(path.join(fragmentsDir, f), 'fragment', f.slice(0, -FRAGMENT_SUFFIX.length))
  );
  const fragmentsByName = new Map(fragments.map((f) => [f.name, f]));
  const loadPage = (file, pageName, moduleName) => {
    const doc = { ...loadDoc(file, 'page', pageName), module: moduleName };
    if (!doc.data) return doc;
    const { data, errors, used } = expandPage(doc.data, file, fragmentsByName);
    return { ...doc, raw: doc.data, data, fragmentErrors: errors, fragmentsUsed: used };
  };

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
      pages: listFiles(pagesDir, PAGE_SUFFIX).map((f) => loadPage(path.join(pagesDir, f), f.slice(0, -PAGE_SUFFIX.length), moduleName))
    };
  });

  // Las traducciones (D7) no son documentos del DSL: su forma es la del árbol de textos (gen/texts.js).
  const i18nDir = path.join(appDir, 'i18n');
  const translations = listFiles(i18nDir, '.yaml').map((f) => ({ locale: f.slice(0, -'.yaml'.length), ...loadDoc(path.join(i18nDir, f), 'translation', f.slice(0, -'.yaml'.length)) }));

  const docs = [manifest, ...layouts, ...fragments, ...modules.flatMap((m) => [m, ...m.layouts, ...m.pages])];
  return { dir: appDir, name, manifest, layouts, fragments, modules, translations, docs };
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
    ...(section.rowActions ?? []).map((a) => ({ action: a, list: 'rowActions' })),
    ...(section.bulkActions ?? []).map((a) => ({ action: a, list: 'bulkActions' }))
  ];
}

/** Los campos de una lista y los de sus grupos y filas (DSL 0.2), en orden. */
export function nestedFields(fields) {
  return (fields ?? []).flatMap((field) => (field && typeof field === 'object' ? [field, ...nestedFields(field.fields)] : []));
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
        use(section.defaults?.operation, id);
        for (const tab of section.tabs ?? []) use(tab.detail?.operation, id);
        for (const field of nestedFields([...(section.fields ?? []), ...(section.filters ?? [])])) {
          use(field.options?.operation, id);
          use(field.options?.search, id);
          use(field.upload?.operation, id);
          use(field.validation?.remote?.operation, id);
        }
        for (const { action } of sectionActions(section)) use(action.operation, id);
      });
    }
  }
  return new Map([...usage].map(([ref, pages]) => [ref, [...pages].sort()]));
}

/** El campo de un dato suelto de un elemento (item.meta): solo su nombre o, con formato, `{ field, format }` (DSL 0.3). */
export const metaField = (meta) => (typeof meta === 'string' ? meta : meta.field);
