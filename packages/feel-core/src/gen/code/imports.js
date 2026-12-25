// Importaciones y literales de un archivo generado.

import { literal, relativeImport, str } from './render.js';

/** `.name` o `['category.name']`: acceso a una clave de un objeto literal generado. */
export const prop = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? `.${key}` : `[${str(key)}]`);

/** Clave de un objeto literal: `name` o `'category.name'`. */
export const objKey = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : str(key));

// ---------------------------------------------------------------------------------------------
// Importaciones de un archivo generado.
// ---------------------------------------------------------------------------------------------

export class Imports {
  constructor(file) {
    this.file = file;
    this.map = new Map();
  }

  add(from, name, { type = false } = {}) {
    const specifier = from.startsWith('src/') ? relativeImport(this.file, from) : from;
    if (!this.map.has(specifier)) this.map.set(specifier, new Map());
    const names = this.map.get(specifier);
    if (!names.has(name) || !type) names.set(name, type && names.get(name) !== false);
    return name;
  }

  render() {
    const external = [...this.map.keys()].filter((s) => !s.startsWith('.')).sort();
    const local = [...this.map.keys()].filter((s) => s.startsWith('.')).sort();
    return [...external, ...local]
      .map((specifier) => {
        const entries = [...this.map.get(specifier).entries()].sort(([a], [b]) => a.localeCompare(b));
        const allTypes = entries.every(([, type]) => type);
        const names = entries.map(([name, type]) => (type && !allTypes ? `type ${name}` : name)).join(', ');
        return `import ${allTypes ? 'type ' : ''}{ ${names} } from ${str(specifier)};`;
      })
      .join('\n');
  }
}

/** Un valor JSON como literal de TS en una línea. */
export function inlineLiteral(value) {
  if (value === null || typeof value !== 'object') return literal(value);
  if (Array.isArray(value)) return `[${value.map(inlineLiteral).join(', ')}]`;
  const entries = Object.entries(value).map(([k, v]) => `${objKey(k)}: ${inlineLiteral(v)}`);
  return entries.length ? `{ ${entries.join(', ')} }` : '{}';
}

/** Árbol de nombres con punto (address.street) → { address: { street } }: el valor anidado que se envía. */
export function nest(entries) {
  const tree = new Map();
  for (const [name, value] of entries) {
    const keys = String(name).split('.');
    let node = tree;
    for (const key of keys.slice(0, -1)) {
      if (!(node.get(key) instanceof Map)) node.set(key, new Map());
      node = node.get(key);
    }
    node.set(keys.at(-1), value);
  }
  return tree;
}

/** Objeto literal en una línea de [nombre, expresión], con los nombres con punto anidados. */
export function nestedLiteral(entries) {
  const render = (tree) => `{ ${[...tree].map(([key, value]) => `${objKey(key)}: ${value instanceof Map ? render(value) : value}`).join(', ')} }`;
  return render(nest(entries));
}
