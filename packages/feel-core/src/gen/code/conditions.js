// Condiciones del DSL 0.2 (D2): `src/common/lib/conditions.ts` con los operadores y el único traductor condición →
// expresión booleana, que usa la lógica de las páginas para campos, acciones, columnas, pestañas y secciones.

import { allFields, parseCondition, parseExpression } from '../index.js';
import { HEADER, generated, str } from './render.js';

export const CONDITIONS_FILE = 'src/common/lib/conditions.ts';

/** Las condiciones de una sección: las suyas, las de sus campos (también en grupos), columnas, pestañas y acciones. */
export function sectionConditions(section) {
  const out = [section.visible];
  for (const field of allFields([...(section.fields ?? []), ...(section.filters ?? [])])) out.push(field.visible, field.disabled, field.readonly, field.required);
  for (const column of section.columns ?? []) out.push(column.visible);
  for (const tab of section.tabs ?? []) out.push(tab.visible);
  for (const action of [...(section.actions ?? []), ...(section.rowActions ?? [])]) out.push(action.visible, action.disabled);
  return out.filter((c) => c !== undefined && typeof c !== 'boolean');
}

/** Campos del formulario de los que dependen las opciones de un campo (`options.params` con form.*). */
export const dependsOn = (field) =>
  Object.values(field.options?.params ?? {})
    .map((value) => parseExpression(value))
    .filter((expr) => expr.source === 'form')
    .map((expr) => expr.name);

/** ¿Usa la app condiciones, `reset` u opciones que dependen del formulario? Entonces se emite conditions.ts. */
export function usesConditions(model) {
  const walk = (sections) =>
    (sections ?? []).some(
      (section) =>
        sectionConditions(section).length > 0 ||
        allFields(section.fields).some((f) => f.reset?.length || dependsOn(f).length) ||
        (section.tabs ?? []).some((tab) => walk(tab.sections))
    );
  if (model.layouts.some((layout) => walk(layout.regions))) return true;
  return model.pages.some((page) => walk(page.spec.sections) || (page.spec.modals ?? []).some((m) => walk(m.sections)));
}

/** Uso de un traductor: raíces leídas y helpers de conditions.ts / record.ts que hay que importar. */
export const conditionUses = () => ({ roots: new Set(), helpers: new Set(), record: false, states: new Set() });

/**
 * Una condición del DSL como expresión booleana de TypeScript, o null si lee una raíz que `roots` no ofrece.
 * `roots`: raíz → cómo se lee aquí (form → 'values', item → 'row', session → 'user', route → 'params',
 * query → 'search'; state, una función id → cómo se lee ese estado, D8). Los campos del formulario y de la fila se leen con fieldValue (rutas con punto, tipos
 * abiertos); la sesión, la ruta y la query, por propiedad.
 */
export function conditionCode(raw, roots, uses) {
  const condition = parseCondition(raw);
  if (!condition) return 'true';
  let supported = true;
  const literal = (value) => (typeof value === 'string' ? str(value) : JSON.stringify(value));
  const helper = (name) => {
    uses.helpers.add(name);
    return name;
  };
  const read = (expr) => {
    const root = roots[expr.source];
    if (!root) {
      supported = false;
      return 'undefined';
    }
    uses.roots.add(expr.source);
    if (expr.source === 'state') {
      // El estado de cliente (D8): state.<estado>.<campo>…, con .length de una lista tal cual.
      uses.states.add(expr.path[0]);
      return `${root(expr.path[0])}${expr.path.slice(1).map((segment) => `.${segment}`).join('')}`;
    }
    if (expr.source === 'form' || expr.source === 'item') {
      uses.record = true;
      return `fieldValue(${root}, ${str(expr.name)})`;
    }
    return `${root}${expr.path.map((segment) => `?.${segment}`).join('')}`;
  };
  const walk = (c) => {
    switch (c.op) {
      case 'const':
        return String(c.value);
      case 'all':
        return `(${c.items.map(walk).join(' && ')})`;
      case 'any':
        return `(${c.items.map(walk).join(' || ')})`;
      case 'not':
        return `!${walk(c.item)}`;
      case 'eq':
        return `${helper('same')}(${read(c.expr)}, ${literal(c.value)})`;
      case 'ne':
        return `!${helper('same')}(${read(c.expr)}, ${literal(c.value)})`;
      case 'in':
        return `${helper('oneOf')}(${read(c.expr)}, [${[c.value].flat().map(literal).join(', ')}])`;
      case 'has':
        return `${helper('has')}(${read(c.expr)}, ${literal(c.value)})`;
      default:
        return `${c.value ? '' : '!'}${helper('isEmpty')}(${read(c.expr)})`;
    }
  };
  const code = walk(condition);
  return supported ? code : null;
}

/** Añade a `imports` (Imports de pages.js) lo que pide un uso del traductor. */
export function importConditionHelpers(imports, uses) {
  for (const name of [...uses.helpers].sort()) imports.add(CONDITIONS_FILE, name);
  if (uses.record) imports.add('src/common/lib/record.ts', 'fieldValue');
}

export function conditionsFile(model) {
  return generated(
    CONDITIONS_FILE,
    `${HEADER(model.name)}// Operators of the conditions of the design (visible, disabled, readonly, required): the section hooks
// translate each condition into a call to these, so a view never reimplements one.

type Scalar = string | number | boolean;

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';

/** No value: undefined, null, '' or an empty list. */
export const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

/** \`eq\`: form values arrive as text, so values compare by their text. */
export const same = (value: unknown, expected: Scalar): boolean => !isEmpty(value) && text(value) === String(expected);

/** \`in\`: the value is one of these. */
export const oneOf = (value: unknown, expected: readonly Scalar[]): boolean => expected.some((item) => same(value, item));

/** \`has\`: the value is a list that contains this one (roles, permissions, tags). */
export const has = (list: unknown, expected: Scalar): boolean => Array.isArray(list) && list.some((item) => same(item, expected));
`
  );
}
