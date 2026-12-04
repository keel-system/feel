// Estado de cliente declarado (D8) en React: un store Zustand por estado, con sus tipos, su valor vacío, `update` y
// `reset`, y guardado según `persist` en el almacenamiento de la plataforma (en la web, sessionStorage o localStorage). El de la app vive en src/common/stores; el de
// un módulo, en src/modules/<módulo>/stores (va en el chunk del módulo). Las acciones set, add y remove de las
// secciones lo cambian con `update` y los helpers de client-state.ts; los hooks lo leen suscritos al store.

import { camelCase, emptyValue, pascalCase, readState, statesIn } from '@feel-system/feel-core/gen';
import { WEB, storageImport } from './platform.js';
import { HEADER, generated, literal, relativeImport, str } from './render.js';

export const CLIENT_STATE_FILE = 'src/common/lib/client-state.ts';

// Los stores que ya trae el proyecto: un estado con ese nombre no los pisa.
const TAKEN = new Set(['confirm', 'head', 'session', 'toast', 'ui']);

/** Archivo del store de un estado. */
export const stateStoreFile = (decl) => {
  const name = TAKEN.has(decl.id) ? `${decl.id}-state` : decl.id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return decl.module ? `src/modules/${decl.module}/stores/${name}.store.ts` : `src/common/stores/${name}.store.ts`;
};

/** Hook del store de un estado: useCartStore. */
export const stateHookName = (decl) => `use${pascalCase(decl.id)}Store`;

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
  model.pages.some((page) => JSON.stringify(page.spec).match(/"kind":"(add|remove)"/));

const singular = (word) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');

/** Las interfaces de un estado: la de sus valores (Cart) y las de sus objetos anidados (CartItem…). */
function interfaces(decl) {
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

function storeFile(model, decl, platform) {
  const { root, list } = interfaces(decl);
  const hook = stateHookName(decl);
  const persisted = decl.persist !== 'none';
  const file = stateStoreFile(decl);
  const storage = persisted ? platform.storage(decl.persist, 'state') : null;
  const kept = storage ? storage.kept : 'lost on reload';
  const declared = decl.module ? `state in specs/${model.name}/modules/${decl.module}/module.feel.yaml` : `state in specs/${model.name}/app.feel.yaml`;
  const types = list
    .map((t) => `/** ${t.name === root ? `The values of client state "${decl.id}".` : t.doc.startsWith('an ') ? `A${t.doc.slice(1)}.` : `Field ${t.doc}.`} */\nexport interface ${t.name} {\n${t.lines.join('\n')}\n}`)
    .join('\n\n');
  const body = (pad) => `(set) => ({
${pad}  ...empty(),
${pad}  update: (change) => set((state) => change(state)),
${pad}  reset: () => set(empty()),
${pad}})`;
  const create = persisted
    ? `create<${root}State>()(
  persist(
    ${body('    ')},
    { name: ${str(`${model.name}.${decl.module ? `${decl.module}.` : ''}${decl.id}`)}, storage: createJSONStorage(() => ${storage.expression}) },
  ),
)`
    : `create<${root}State>()(${body('')})`;
  return generated(
    file,
    `${HEADER(model.name)}import { create } from 'zustand';${persisted ? "\nimport { createJSONStorage, persist } from 'zustand/middleware';" + storageImport(storage, relativeImport, file) : ''}

${types}

export interface ${root}State extends ${root} {
  /** Changes the values: the set, add and remove actions of the design go through here. */
  update: (change: (state: ${root}) => Partial<${root}>) => void;
  /** Back to the empty values. */
  reset: () => void;
}

const empty = (): ${root} => (${literal(emptyValue(decl.shape))});

/**
 * Client state "${decl.id}" of the design (${declared}), ${kept}.${decl.description ? `\n * ${decl.description}` : ''}
 * Server data never lives here: it belongs to TanStack Query. Select single fields: ${hook}((s) => s.${Object.keys(decl.shape.fields)[0]}).
 */
export const ${hook} = ${create};
`
  );
}

function clientStateLib(model) {
  return generated(
    CLIENT_STATE_FILE,
    `${HEADER(model.name)}// Changes to the lists of the client state (the add and remove actions of the design), without mutating them.

/** Adds an element at the end; with a key, it replaces in place the element that has the same one. */
export function addTo<T>(list: readonly T[], element: T, key?: keyof T): T[] {
  const same = (item: T) => key !== undefined && item[key] === element[key];
  return list.some(same) ? list.map((item) => (same(item) ? element : item)) : [...list, element];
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

export function stateFiles(model, { platform = WEB } = {}) {
  if (!model.state?.length) return [];
  return [...model.state.map((decl) => storeFile(model, decl, platform)), ...(usesListChanges(model) ? [clientStateLib(model)] : [])];
}
