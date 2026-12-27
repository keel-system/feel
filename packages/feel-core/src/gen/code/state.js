// Estado de cliente declarado (D8): dónde vive el store de cada estado, cómo se lee y sus tipos. El store en sí lo
// escribe cada generador con su librería.

import { camelCase, pascalCase, readState, statesIn } from '../index.js';
import { HEADER, generated } from './render.js';

export const CLIENT_STATE_FILE = 'src/common/lib/client-state.ts';

// Los stores que ya trae el proyecto: un estado con ese nombre no los pisa.
export const TAKEN = new Set(['confirm', 'head', 'session', 'toast', 'ui']);

/** Archivo del store de un estado. */
export const stateStoreFile = (decl) => {
  const name = TAKEN.has(decl.id) ? `${decl.id}-state` : decl.id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return decl.module ? `src/modules/${decl.module}/stores/${name}.store.ts` : `src/common/stores/${name}.store.ts`;
};

/** Variable con que un hook de sección lee un estado (todo él, suscrito): cartState. */
export const stateVar = (id) => `${camelCase(id)}State`;

/** El estado `id` tal como lo ve una página. */
export const stateIn = (model, page, id) => statesIn(model.state ?? [], page.module).find((s) => s.id === id) ?? null;

/**
 * Una lectura `state.*` como expresión de un hook de sección (`cartState.items.length`), o null si no existe. Anota
 * en `used` el estado que lee.
 */
export function stateRead(model, page, raw, used) {
  const read = readState(model.state ?? [], page.module, raw);
  if (read.error) return null;
  used.add(read.state.id);
  return `${stateVar(read.state.id)}${read.path.map((s) => `.${s}`).join('')}${read.length ? '.length' : ''}`;
}

/** ¿Usa la app estado con listas que cambian add o remove? Entonces se emite client-state.ts. */
export const usesListChanges = (model) =>
  [...model.pages.map((page) => page.spec), ...model.layouts.map((layout) => layout.regions)].some((part) => /"kind":"(add|remove)"/.test(JSON.stringify(part)));

export const singular = (word) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');

/** Las interfaces de un estado: la de sus valores (Cart) y las de sus objetos anidados (CartItem…). */
export function interfaces(decl) {
  const out = [];
  const names = new Set();
  const unique = (name) => {
    let candidate = name;
    for (let i = 2; names.has(candidate); i++) candidate = `${name}${i}`;
    names.add(candidate);
    return candidate;
  };
  const typeOf = (type, name, what) => {
    if (type.type === 'list') return `${typeOf(type.of, singular(name), `an element of ${what}`)}[]`;
    if (type.type !== 'object') return type.type;
    const own = unique(name);
    const lines = Object.entries(type.fields).map(([field, t]) => `  ${field}: ${typeOf(t, `${name}${pascalCase(field)}`, `${what}.${field}`)};`);
    out.push({ name: own, doc: what, lines });
    return own;
  };
  const root = typeOf(decl.shape, pascalCase(decl.id), `state.${decl.id}`);
  return { root, list: out.reverse() };
}

export function clientStateLib(model) {
  return generated(
    CLIENT_STATE_FILE,
    `${HEADER(model.name)}// Changes to the lists of the client state (the add and remove actions of the design), without mutating them.

/**
 * Adds an element at the end; with a key, it replaces in place the element that has the same one. With increment, that
 * number of the new element is added to the one already there (the quantity of a cart line).
 */
export function addTo<T>(list: readonly T[], element: T, key?: keyof T, increment?: keyof T): T[] {
  const same = (item: T) => key !== undefined && item[key] === element[key];
  const merged = (item: T) => (increment === undefined ? element : { ...element, [increment]: Number(item[increment]) + Number(element[increment]) });
  return list.some(same) ? list.map((item) => (same(item) ? merged(item) : item)) : [...list, element];
}

/** Removes the elements equal to this value. */
export function removeFrom<T>(list: readonly T[], value: T): T[] {
  return list.filter((item) => item !== value);
}

/** Removes the elements whose key has this value. */
export function removeBy<T, K extends keyof T>(list: readonly T[], key: K, value: T[K]): T[] {
  return list.filter((item) => item[key] !== value);
}
`
  );
}
