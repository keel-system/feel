// El plano de una app: las decisiones que toman los generadores, como DATOS y con su motivo (de dónde sale el
// layout, quién exige un campo, qué pasa sin sesión), para enseñarlas antes de construir. Sale de
// `buildAppModel`, el mismo modelo con el que se genera: el visor (`feel preview`) no vuelve a interpretar el spec.
//
// Cada pieza lleva además su `spec` tal cual (sin las secciones anidadas, que van aparte): quien lo pinte enseña
// también lo que aquí no se interpreta. Lo propio de cada proyecto (archivos, dueños, lo que queda por resolver) lo
// añade cada generador en su plan (lib/plans.js).

import { walkSections } from '../lib/app.js';
import { collectionKeys, collectionQuery, pageRecord, paginationOf } from './model.js';
import { stateReferences, readState } from './state.js';

export const BLUEPRINT_VERSION = 1;

const layoutId = (layout) => (layout ? `${layout.scope}/${layout.name}` : null);
const without = (node, ...keys) => Object.fromEntries(Object.entries(node ?? {}).filter(([k]) => !keys.includes(k)));

/** Una página citada por la app (`<módulo>/<página>`), con su ruta; null si no se cita. */
const pageRef = (model, id) => (id ? { page: id, path: model.page(id)?.path ?? null } : null);

/** El valor de una clave que una página hereda de su módulo, y quién la declara: page, module o default. */
function inherited(page, module, key, fallback) {
  if (page.spec[key] !== undefined) return { value: page.spec[key], source: 'page' };
  if (module.spec[key] !== undefined) return { value: module.spec[key], source: 'module' };
  return { value: fallback, source: 'default' };
}

/** Quién entra en una página y qué le pasa a quien no puede. */
function accessOf(model, page, module) {
  const access = inherited(page, module, 'access', 'public');
  const roles = inherited(page, module, 'roles', []);
  const permissions = inherited(page, module, 'permissions', []);
  const guarded = access.value === 'authenticated';
  return {
    level: access.value,
    source: access.source,
    roles: roles.value,
    rolesSource: roles.source,
    permissions: permissions.value,
    permissionsSource: permissions.source,
    // Sin la página a la que ir, la guarda responde como si la dirección no existiera.
    anonymous: guarded ? { to: pageRef(model, model.routing.login) } : null,
    denied: guarded && (roles.value.length || permissions.value.length) ? { to: pageRef(model, model.routing.forbidden) } : null
  };
}

/** Con qué parámetros del contrato y de la URL trabaja una colección; null en cada uno que el contrato no tenga. */
function collectionOf(section, op) {
  const { sort, search } = collectionQuery(section, op);
  const paging = paginationOf(section, op);
  if (!sort && !search && !paging) return null;
  const url = collectionKeys(section);
  return {
    sort: sort ? { param: sort.param, url: url.sort, fields: sort.fields } : null,
    search: search ? { param: search.found ? search.param : null, url: search.param } : null,
    paging: paging ? { mode: paging.mode, param: paging.param, url: paging.mode === 'pages' ? url.page : null } : null
  };
}

function pageBlueprint(model, page) {
  const module = model.modules.find((m) => m.name === page.module);
  const sections = [];
  // page.sections sale del mismo recorrido (buildAppModel): cada una, con sus reglas ya unidas a las del contrato.
  walkSections(page.spec, (section, where) => {
    const resolved = page.sections[sections.length];
    const op = section.operation ? (model.operations.get(section.operation) ?? null) : null;
    sections.push({
      id: section.id,
      type: section.type,
      where,
      operation: section.operation ?? null,
      rules: resolved?.rules ?? [],
      collection: collectionOf(section, op),
      spec: { ...section, ...(section.tabs ? { tabs: section.tabs.map((tab) => without(tab, 'sections')) } : {}) }
    });
  });
  return {
    id: page.id,
    module: page.module,
    name: page.name,
    title: page.title,
    path: page.path,
    access: accessOf(model, page, module),
    layout: { id: layoutId(page.layout), source: page.layoutSource },
    states: page.states,
    record: pageRecord(page.spec)?.read.operation ?? null,
    sections,
    modals: (page.spec.modals ?? []).map((modal) => ({ id: modal.id, spec: without(modal, 'sections') })),
    spec: without(page.spec, 'sections', 'modals')
  };
}

/** El plano de la app de un modelo de `buildAppModel`: JSON puro, sin rutas de disco. */
export function appBlueprint(model) {
  const pages = model.pages.map((page) => pageBlueprint(model, page));
  const usersOf = (state) => {
    const ids = model.pages
      .filter((page) => page.states.includes(state.id) && (state.scope === 'app' || state.module === page.module))
      .map((page) => page.id);
    const inLayout = model.layouts.filter((l) =>
      stateReferences(l.spec).some((r) => readState(model.state, l.scope === 'app' ? null : l.scope, r.text).state?.id === state.id)
    );
    return [...ids, ...inLayout.map((l) => `layout ${layoutId(l)}`)];
  };
  return {
    version: BLUEPRINT_VERSION,
    app: { name: model.name, title: model.app.title },
    routing: {
      home: pageRef(model, model.routing.home),
      login: pageRef(model, model.routing.login),
      forbidden: pageRef(model, model.routing.forbidden),
      error: pageRef(model, model.routing.error),
      notFound: pageRef(model, model.routing.notFound),
      redirects: model.routing.redirects.map((r) => ({ from: r.from, ...pageRef(model, r.to) }))
    },
    navigation: model.navigation.map(({ module, label, page, path }) => ({ module, label, page, path })),
    modules: model.modules.map((m) => ({ name: m.name, title: m.title, spec: m.spec })),
    layouts: model.layouts.map((l) => ({
      id: layoutId(l),
      name: l.name,
      regions: l.regions,
      usedBy: pages.filter((p) => p.layout.id === layoutId(l)).map((p) => p.id),
      spec: without(l.spec, 'regions')
    })),
    services: model.services.map((service) => ({
      service,
      provisional: model.provisionalServices.includes(service),
      operations: [...model.operations.values()]
        .filter((op) => op.service === service)
        .map((op) => ({ ref: op.ref, method: op.method, path: op.path, kind: op.kind, usedBy: [...op.usedBy].sort() }))
        .sort((a, b) => a.ref.localeCompare(b.ref))
    })),
    state: model.state.map((s) => ({ id: s.id, scope: s.scope, module: s.module, persist: s.persist, usedBy: usersOf(s) })),
    // Las piezas de interfaz que usan varios módulos (`section:table`, `widget:select`…), con cuáles.
    shared: model.shared.map((key) => ({ piece: key, modules: model.usage[key] })),
    pages,
    spec: model.spec
  };
}
