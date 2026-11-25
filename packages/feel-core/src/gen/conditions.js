// Condiciones del DSL 0.2 (D2): `visible`, `disabled`, `readonly` y `required` aceptan un booleano o una
// condición sobre una expresión (`when` + un operador), combinable con `all`, `any` y `not`:
//
//   visible: { when: form.type, eq: business }
//   visible: { all: [{ when: session.permissions, has: "orders:approve" }, { when: item.status, eq: pending }] }
//
// Aquí son DATOS: un árbol normalizado, las expresiones que lee y un evaluador de tres valores (true, false o
// null si falta un dato) para quien necesita saber qué se ve sin ejecutar la app (la aceptación). Cada
// generador traduce el árbol a su lenguaje. Nada de este archivo nombra un framework.

import { parseExpression } from './model.js';

export const CONDITION_OPERATORS = Object.freeze(['eq', 'ne', 'in', 'has', 'empty']);

/**
 * Condición normalizada: `{ op: 'const', value }`, `{ op: 'eq'|'ne'|'in'|'has'|'empty', expr, value }`
 * (`expr` de parseExpression), `{ op: 'all'|'any', items }` o `{ op: 'not', item }`. `undefined` → null.
 */
export function parseCondition(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'boolean') return { op: 'const', value: raw };
  if (Array.isArray(raw.all)) return { op: 'all', items: raw.all.map(parseCondition) };
  if (Array.isArray(raw.any)) return { op: 'any', items: raw.any.map(parseCondition) };
  if (raw.not !== undefined) return { op: 'not', item: parseCondition(raw.not) };
  const op = CONDITION_OPERATORS.find((name) => name in raw);
  return { op: op ?? 'empty', expr: parseExpression(raw.when), value: op ? raw[op] : true };
}

/** Las expresiones que lee una condición, en orden. */
export function conditionExpressions(condition) {
  if (!condition) return [];
  if (condition.op === 'all' || condition.op === 'any') return condition.items.flatMap(conditionExpressions);
  if (condition.op === 'not') return conditionExpressions(condition.item);
  return condition.expr ? [condition.expr] : [];
}

/** Las comparaciones (`when` + operador) de una condición: lo que CHK-CONDITION contrasta con el contrato. */
export function conditionComparisons(condition) {
  if (!condition) return [];
  if (condition.op === 'all' || condition.op === 'any') return condition.items.flatMap(conditionComparisons);
  if (condition.op === 'not') return conditionComparisons(condition.item);
  return condition.expr ? [condition] : [];
}

/** ¿Es la condición un `true` fijo (o no hay)? */
export const alwaysTrue = (condition) => !condition || (condition.op === 'const' && condition.value === true);

const isEmpty = (value) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
/** Los valores de un formulario llegan como texto: se comparan por su forma de texto. */
const same = (a, b) => String(a) === String(b);

/**
 * Evalúa una condición. `read(expr)` devuelve `{ known: true, value }` o `{ known: false }`. Resultado: true,
 * false o null (no se puede saber). `all`/`any` deciden en cuanto pueden, aunque falte algún dato.
 */
export function evaluateCondition(condition, read) {
  if (!condition) return true;
  switch (condition.op) {
    case 'const':
      return condition.value;
    case 'not': {
      const inner = evaluateCondition(condition.item, read);
      return inner === null ? null : !inner;
    }
    case 'all': {
      const results = condition.items.map((item) => evaluateCondition(item, read));
      if (results.includes(false)) return false;
      return results.includes(null) ? null : true;
    }
    case 'any': {
      const results = condition.items.map((item) => evaluateCondition(item, read));
      if (results.includes(true)) return true;
      return results.includes(null) ? null : false;
    }
    default: {
      const got = read(condition.expr);
      if (!got?.known) return null;
      const value = got.value;
      switch (condition.op) {
        case 'eq':
          return !isEmpty(value) && same(value, condition.value);
        case 'ne':
          return isEmpty(value) || !same(value, condition.value);
        case 'in':
          return [condition.value].flat().some((v) => same(value, v));
        case 'has':
          return Array.isArray(value) && value.some((v) => same(v, condition.value));
        case 'empty':
          return isEmpty(value) === Boolean(condition.value);
        default:
          return null;
      }
    }
  }
}
