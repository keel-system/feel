// Estado de cliente declarado (D8): lo que la interfaz recuerda y no es del servidor (un carrito, unas
// preferencias). Se declara en app.feel.yaml (vale en toda la app) o en module.feel.yaml (solo en las páginas y
// layouts del módulo) con su forma, y se lee y cambia con expresiones `state.<estado>.<campo>`:
//
//   state: [{ id: cart, persist: local, shape: { items: [{ productId: string, quantity: number }] } }]
//   - { label: Añadir, kind: add, to: state.cart.items, key: productId, value: { productId: item.id, quantity: 1 } }
//   - { label: Carrito, kind: navigate, to: storefront/cart, badge: state.cart.items.length }
//   - { id: lines, type: table, source: state.cart.items, … }
//
// Aquí solo hay datos: qué estados hay, de qué tipo es cada campo y a qué apunta una expresión. Cómo se guarda
// y se suscribe la interfaz es de cada generador.

import { parseExpression } from './model.js';

const SCALARS = new Set(['string', 'number', 'boolean']);

/**
 * El tipo de un campo de `shape`, normalizado: `{ type: 'string' | 'number' | 'boolean' }`,
 * `{ type: 'object', fields: { <campo>: tipo } }` o `{ type: 'list', of: tipo }`. Lo que no se entiende, string.
 */
export function stateType(raw) {
  if (Array.isArray(raw)) return { type: 'list', of: stateType(raw[0]) };
  if (raw && typeof raw === 'object') return { type: 'object', fields: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, stateType(v)])) };
  return { type: SCALARS.has(raw) ? raw : 'string' };
}

/** El valor con el que empieza un tipo: "", 0, false, [] o el objeto con los suyos. */
export function emptyValue(type) {
  switch (type.type) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'list':
      return [];
    case 'object':
      return Object.fromEntries(Object.entries(type.fields).map(([k, t]) => [k, emptyValue(t)]));
    default:
      return '';
  }
}

/**
 * Los estados declarados: los de la app (`scope: 'app'`) y los de cada módulo (`scope: 'module'`), cada uno con su
 * forma normalizada (`shape`, un tipo objeto) y dónde se guarda (`persist`: none, session o local).
 * `modules`: `[{ name, data }]` (data, el module.feel.yaml).
 */
export function declaredStates(manifest, modules = []) {
  const one = (decl, module) => ({
    id: decl.id,
    module,
    scope: module ? 'module' : 'app',
    persist: decl.persist ?? 'none',
    description: decl.description ?? null,
    shape: stateType(decl.shape ?? {})
  });
  return [
    ...(manifest?.state ?? []).filter((d) => d?.id).map((d) => one(d, null)),
    ...modules.flatMap((m) => (m.data?.state ?? []).filter((d) => d?.id).map((d) => one(d, m.name)))
  ];
}

/** Los estados que ve una página o un layout de un módulo (null: un layout de la app): los de la app y los suyos. */
export const statesIn = (states, module) => states.filter((s) => s.scope === 'app' || s.module === module);

/**
 * A qué apunta una lectura `state.<estado>.<campo>…` vista desde un módulo: `{ state, path, type, length }` (`path`,
 * los campos tras el estado; `length`, si termina en `.length` de una lista, y entonces `type` es number), o
 * `{ error }` con lo que falla. `text` puede ser la expresión ya analizada.
 */
export function readState(states, module, text) {
  const expr = typeof text === 'string' ? parseExpression(text) : text;
  if (expr?.source !== 'state') return { error: 'no es una lectura del estado (state.<estado>.<campo>)' };
  const [id, ...path] = expr.path;
  const state = statesIn(states, module).find((s) => s.id === id);
  if (!state) {
    const elsewhere = states.find((s) => s.id === id);
    return { error: elsewhere ? `state.${id} es del módulo «${elsewhere.module}» y solo valen en él` : `state.${id} no está declarado (state en app.feel.yaml o en el módulo)` };
  }
  let type = state.shape;
  for (const [i, segment] of path.entries()) {
    if (segment === 'length' && type.type === 'list' && i === path.length - 1) return { state, path: path.slice(0, -1), type: { type: 'number' }, length: true };
    if (type.type !== 'object' || !type.fields[segment]) return { error: `«${segment}» no es un campo de state.${[id, ...path.slice(0, i)].join('.')}` };
    type = type.fields[segment];
  }
  return { state, path, type, length: false };
}

/** El valor de una lectura en unos valores del estado (`{ <estado>: valor }`), o undefined. */
export function stateValue(values, read) {
  let value = values?.[read.state.id];
  for (const segment of read.path) value = value == null ? undefined : value[segment];
  return read.length ? (Array.isArray(value) ? value.length : undefined) : value;
}

/** Las acciones que cambian el estado. */
export const STATE_ACTIONS = Object.freeze(['set', 'add', 'remove']);

/** ¿Lee el valor de la acción los campos de un formulario (`form.*`)? Sin rellenarlo, no hay qué añadir. */
export const readsFormValue = (action) => /"form\./.test(JSON.stringify(action?.value ?? null));

/**
 * Lo que una acción set, add o remove cambia, visto desde un módulo: `{ kind, target, value, key, increment, element }`
 * (`target` la lectura de `to`; `element` el tipo de los elementos si es una lista; `increment` el campo que se suma al
 * que ya está) o `{ error }`. null si no es una de ellas.
 */
export function stateChange(states, module, action) {
  if (!STATE_ACTIONS.includes(action?.kind)) return null;
  const target = readState(states, module, action.to);
  if (target.error) return { error: `to: ${target.error}` };
  if (target.length) return { error: 'to: .length no se cambia: es cuántos elementos tiene la lista' };
  const list = target.type.type === 'list';
  if (action.kind !== 'set' && !list) return { error: `to: state.${[target.state.id, ...target.path].join('.')} no es una lista (${action.kind} añade y quita elementos)` };
  const element = list ? target.type.of : null;
  if (action.key !== undefined) {
    if (action.kind === 'set') return { error: 'key: solo vale en add y remove' };
    if (element.type !== 'object' || !element.fields[action.key]) return { error: `key: «${action.key}» no es un campo de los elementos de la lista` };
  }
  if (action.increment !== undefined) {
    if (action.kind !== 'add' || action.key === undefined) return { error: 'increment: solo vale en un add con key (suma al elemento que ya está)' };
    if (element.fields[action.increment]?.type !== 'number' || action.increment === action.key) return { error: `increment: «${action.increment}» no es un campo number de los elementos de la lista` };
    if (action.value?.[action.increment] === undefined) return { error: `increment: value no dice cuánto suma «${action.increment}»` };
  }
  if (action.kind === 'remove' && element.type === 'object' && action.key === undefined) {
    return { error: 'remove en una lista de objetos necesita key: el campo que dice qué elemento quitar' };
  }
  return { kind: action.kind, target, value: action.value, key: action.key ?? null, increment: action.increment ?? null, element };
}

/**
 * Los campos que recibe un valor de una acción (`{ campo: tipo }` si es un objeto), o el tipo del valor entero: el
 * del destino en set y el de un elemento en add (en remove, el de su key o el elemento).
 */
export function valueType(change) {
  if (change.kind === 'set') return change.target.type;
  if (change.kind === 'add') return change.element;
  return change.key ? change.element.fields[change.key] : change.element;
}

/**
 * Las lecturas del estado de una pieza del spec (una sección, una acción, un layout…): cada cadena `state.*` en
 * cualquier sitio, con dónde está. Sirve para saber qué estados usa una página.
 */
export function stateReferences(node, where = '') {
  const out = [];
  const walk = (value, at) => {
    if (typeof value === 'string') {
      if (/^state\./.test(value)) out.push({ text: value, where: at });
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${at}[${i}]`));
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, at ? `${at}.${k}` : k);
  };
  walk(node, where);
  return out;
}
