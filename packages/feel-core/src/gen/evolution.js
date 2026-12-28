// Evolución de un diseño entre dos generaciones. El generador estampa en su manifiesto una foto
// compacta del modelo (`designSnapshot`) y, en el siguiente `--refresh`, la compara con la nueva
// (`diffDesign`): qué módulos, layouts, páginas y secciones aparecieron, desaparecieron o cambiaron.
// Cada generador traduce ese diff a los archivos de su proyecto que el agente debe revisar.

import { sha256 } from './materialize.js';

/** JSON con las claves ordenadas: el mismo dato da siempre el mismo hash. */
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

const hashOf = (value) => sha256(stable(value)).slice(0, 16);

/** Sin `motion` (D19): lo dibuja el generador, así que cambiarlo no deja nada que revisar en las vistas. */
const withoutMotion = ({ motion, ...node }) => {
  const list = (sections) => sections?.map((s) => (s && typeof s === 'object' ? withoutMotion(s) : s));
  for (const key of ['tabs', 'modals']) if (Array.isArray(node[key])) node[key] = list(node[key]);
  return Array.isArray(node.sections) ? { ...node, sections: list(node.sections) } : node;
};

/** Una sección sin las secciones de sus pestañas: cambiar una pestaña no cambia a su contenedor. */
const ownSection = (section) =>
  section.tabs ? { ...section, tabs: section.tabs.map(({ sections, ...tab }) => tab) } : section;

/** Las secciones de una página por su posición (`sections.x`, `sections.x.tabs.t.sections.y`, `modals.m.sections.z`). */
function sectionsOf(spec) {
  const out = {};
  const walk = (sections, where) => {
    for (const section of sections ?? []) {
      if (!section || typeof section !== 'object') continue;
      const here = `${where}sections.${section.id}`;
      out[here] = { id: section.id, type: section.type ?? null, hash: hashOf(ownSection(withoutMotion(section))), ...(section.texts ? { texts: Object.keys(section.texts) } : {}) };
      for (const tab of section.tabs ?? []) walk(tab.sections, `${here}.tabs.${tab.id}.`);
    }
  };
  walk(spec?.sections, '');
  for (const modal of spec?.modals ?? []) walk(modal.sections, `modals.${modal.id}.`);
  return out;
}

/** Las piezas de una página que no son sus secciones, cada una con su huella: para decir cuál cambió. */
const facetsOf = ({ page, status, route, access, roles, permissions, layout, sections, title, reference, params, modals, motion, ...rest }) => ({
  title: hashOf(title),
  frame: hashOf(reference),
  params: hashOf(params),
  rest: hashOf(rest),
  modals: Object.fromEntries((modals ?? []).map(({ sections: own, ...modal }) => [modal.id, hashOf(withoutMotion(modal))]))
});

/** Lo que D1, D5 y D11 añadieron, solo si se usa: una foto de antes no ve un cambio donde no lo hay. */
const unlessEmpty = (value) => (value == null || (Array.isArray(value) && value.length === 0) ? undefined : value);

/** Los idiomas de la app (D7) sin sus traducciones: traducir un texto no cambia nada que el agente escriba. */
const i18nOf = (model) => (model.i18n ? { default: model.i18n.default, locales: model.i18n.locales, currency: model.i18n.currency, timeZone: model.i18n.timeZone } : undefined);

const shapeOf = (nodes) => nodes.map((n) => `${n.id}:${n.type}`).join(' ');

/** Foto compacta y serializable del modelo de `buildAppModel`, para guardarla en el manifiesto. */
export function designSnapshot(model) {
  const routing = {
    ...model.routing,
    forbidden: unlessEmpty(model.routing.forbidden),
    error: unlessEmpty(model.routing.error),
    redirects: unlessEmpty(model.routing.redirects)
  };
  return {
    app: hashOf({ app: model.app, theme: model.theme, routing, services: model.services, auth: unlessEmpty(model.auth), document: unlessEmpty(model.document), errors: unlessEmpty(model.errors), features: unlessEmpty(model.features), i18n: i18nOf(model), state: unlessEmpty(model.state), mobile: unlessEmpty(model.mobile?.navigation) }),
    navigation: hashOf(model.navigation.map((n) => ({ ...n, permissions: unlessEmpty(n.permissions) }))),
    modules: Object.fromEntries(
      model.modules.map((m) => [m.name, hashOf({ basePath: m.basePath, access: m.access, roles: m.roles, permissions: unlessEmpty(m.permissions), title: m.title })])
    ),
    layouts: Object.fromEntries(model.layouts.map((l) => [`${l.scope}/${l.name}`, hashOf({ title: l.title, regions: l.regions, mobile: unlessEmpty(l.spec?.mobile?.navigation) })])),
    // Las regiones de cada layout, sin lo que declaran: reconocen a uno que solo cambió de nombre.
    layoutShapes: Object.fromEntries(model.layouts.map((l) => [`${l.scope}/${l.name}`, shapeOf(l.regions)])),
    // Por servicio: si es provisional y la huella de cada operación que el diseño usa (método, ruta, cuerpo,
    // respuesta de ejemplo), con las páginas que la usan. Cambiar el contrato sin tocar el spec también cuenta.
    contracts: Object.fromEntries(
      model.services.map((service) => [
        service,
        {
          provisional: (model.provisionalServices ?? []).includes(service),
          operations: Object.fromEntries(
            [...model.operations.values()]
              .filter((op) => op.service === service)
              .map((op) => [op.operationId, { hash: hashOf({ method: op.method, path: op.path, body: op.body, kinds: op.kinds, success: op.success }), usedBy: [...op.usedBy].sort() }])
          )
        }
      ])
    ),
    pages: Object.fromEntries(
      model.pages.map((p) => [
        p.id,
        {
          path: p.path,
          access: p.access,
          roles: p.roles,
          permissions: unlessEmpty(p.permissions),
          layout: p.layout ? `${p.layout.scope}/${p.layout.name}` : null,
          // Cambiar un estado de cliente que usa (D8) cambia la página aunque su spec no cambie.
          hash: hashOf(p.states?.length ? { spec: withoutMotion(p.spec), state: model.state.filter((s) => p.states.includes(s.id) && (s.scope === 'app' || s.module === p.module)) } : withoutMotion(p.spec)),
          facets: facetsOf(p.spec),
          sections: sectionsOf(p.spec)
        }
      ])
    )
  };
}

function diffKeys(before = {}, after = {}, same = (a, b) => a === b) {
  const added = Object.keys(after).filter((k) => !(k in before)).sort();
  const removed = Object.keys(before).filter((k) => !(k in after)).sort();
  const changed = Object.keys(after).filter((k) => k in before && !same(before[k], after[k])).sort();
  return { added, removed, changed };
}

const containerOf = (where) => where.replace(/[^.]+$/, '');

/**
 * Lo que pudo cambiar de nombre: cada quitado con el único añadido que casa con él, si tampoco casa con otro quitado. Es una sospecha
 * (`{ from, to }`), y así se escribe: el agente ve si es lo mismo antes de mover su trabajo.
 */
function renamesOf(removed, added, alike) {
  return removed.flatMap((from) => {
    const candidates = added.filter((to) => alike(from, to));
    return candidates.length === 1 && removed.filter((other) => alike(other, candidates[0])).length === 1 ? [{ from, to: candidates[0] }] : [];
  });
}

/** Qué piezas de la página cambiaron, además de sus secciones. Una foto de antes de `facets` no lo sabe. */
function diffFacets(before, after) {
  if (!before || !after) return null;
  const modals = diffKeys(before.modals, after.modals);
  const changed = { title: before.title !== after.title, frame: before.frame !== after.frame, params: before.params !== after.params, rest: before.rest !== after.rest, modals };
  return changed.title || changed.frame || changed.params || changed.rest || modals.added.length + modals.removed.length + modals.changed.length ? changed : null;
}

function diffPage(before, after) {
  const kept = (own, other) => Object.keys(own.sections).filter((where) => where in other.sections);
  const sections = diffKeys(before.sections, after.sections, (a, b) => a.hash === b.hash && a.type === b.type);
  const describe = (snapshot) => (where) => ({ where, id: snapshot.sections[where].id, type: snapshot.sections[where].type });
  const change = {
    path: before.path === after.path ? null : { from: before.path, to: after.path },
    access: before.access !== after.access || stable(before.roles) !== stable(after.roles) || stable(before.permissions) !== stable(after.permissions),
    layout: before.layout === after.layout ? null : { from: before.layout, to: after.layout },
    sections: {
      added: sections.added.map(describe(after)),
      removed: sections.removed.map(describe(before)),
      changed: sections.changed.map(describe(after)),
      renamed: renamesOf(sections.removed, sections.added, (a, b) => containerOf(a) === containerOf(b) && before.sections[a].type === after.sections[b].type).map(({ from, to }) => ({ from: describe(before)(from), to: describe(after)(to) }))
    },
    order: stable(kept(before, after)) !== stable(kept(after, before)),
    facets: diffFacets(before.facets, after.facets)
  };
  const structural =
    change.path || change.access || change.layout || sections.added.length || sections.removed.length || sections.changed.length || change.order || change.facets;
  // El resto del spec de la página (título, params, modales…) cambió sin tocar lo anterior.
  change.other = !structural && before.hash !== after.hash;
  return change;
}

/**
 * Cambios de contrato por servicio: si pasó de provisional a real (o al revés) y qué operaciones usadas se
 * añadieron, quitaron o cambiaron, con las páginas afectadas. Una foto sin `contracts` (anterior) no compara.
 */
function diffContracts(before, after) {
  if (!before || !after) return [];
  const out = [];
  for (const service of Object.keys(after).sort()) {
    const b = before[service] ?? { provisional: false, operations: {} };
    const a = after[service];
    const ops = diffKeys(b.operations, a.operations, (x, y) => x.hash === y.hash);
    const pagesOf = (ids, side) => [...new Set(ids.flatMap((id) => side.operations[id].usedBy))].sort();
    const operations = {
      added: ops.added.map((id) => ({ id, pages: pagesOf([id], a) })),
      removed: ops.removed.map((id) => ({ id, pages: pagesOf([id], b) })),
      changed: ops.changed.map((id) => ({ id, pages: pagesOf([id], a) }))
    };
    const status = b.provisional === a.provisional ? null : { from: b.provisional ? 'provisional' : 'real', to: a.provisional ? 'provisional' : 'real' };
    if (status || operations.added.length + operations.removed.length + operations.changed.length) out.push({ service, status, operations });
  }
  return out;
}

/**
 * Qué cambió entre dos fotos de `designSnapshot`. Sin foto anterior (un manifiesto de antes de
 * que existiera) devuelve `{ known: false }`: no se puede decir qué cambió.
 */
export function diffDesign(previous, next) {
  if (!previous) return { known: false, empty: true };
  const modules = diffKeys(previous.modules, next.modules);
  const layouts = diffKeys(previous.layouts, next.layouts);
  // `facets` ya cuenta en `hash`: una foto de antes, sin ellas, no ve cambiadas todas sus páginas.
  const pageKeys = diffKeys(previous.pages, next.pages, (a, b) => stable({ ...a, facets: undefined }) === stable({ ...b, facets: undefined }) && stable(Object.keys(a.sections)) === stable(Object.keys(b.sections)));
  const pageShape = (page) => Object.entries(page.sections).map(([where, s]) => `${where}:${s.type}`).sort().join(' ');
  const alike = (from, to) => {
    const [a, b] = [previous.pages[from], next.pages[to]];
    return a.path === b.path || (pageShape(a) !== '' && pageShape(a) === pageShape(b));
  };
  const pages = {
    added: pageKeys.added,
    removed: pageKeys.removed,
    renamed: renamesOf(pageKeys.removed, pageKeys.added, alike).map(({ from, to }) => ({ from, to, change: diffPage(previous.pages[from], next.pages[to]) })),
    changed: pageKeys.changed.map((id) => ({ id, ...diffPage(previous.pages[id], next.pages[id]) }))
  };
  const shapes = [previous.layoutShapes ?? {}, next.layoutShapes ?? {}];
  layouts.renamed = renamesOf(layouts.removed, layouts.added, (from, to) => Boolean(shapes[0][from]) && shapes[0][from] === shapes[1][to]);
  const app = previous.app !== next.app;
  const navigation = previous.navigation !== next.navigation;
  const count = (d) => d.added.length + d.removed.length + d.changed.length;
  const contracts = diffContracts(previous.contracts, next.contracts);
  return {
    known: true,
    empty: !app && !navigation && count(modules) + count(layouts) + count(pages) + contracts.length === 0,
    contracts,
    app,
    navigation,
    modules,
    layouts,
    pages
  };
}
