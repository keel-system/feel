// Contratos de los servicios de backend que consume una app: contracts/<servicio>/openapi.yaml.
// Si el backend es keel, es el openapi.yaml que /keel-docs deja en docs/<servicio>/.

import fs from 'node:fs';
import path from 'node:path';
import { readYaml } from './yaml.js';

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];
export const CONTRACT_FILES = ['openapi.yaml', 'openapi.yml', 'openapi.json'];

export function contractDir(root, service) {
  return path.join(root, 'contracts', service);
}

export function contractFile(root, service) {
  const dir = contractDir(root, service);
  const found = CONTRACT_FILES.map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  return found ?? path.join(dir, CONTRACT_FILES[0]);
}

/** Carga un contrato y su índice de operaciones por operationId. Nunca lanza. */
export function loadContract(root, service) {
  const file = contractFile(root, service);
  if (!fs.existsSync(file)) return { service, file, error: 'no existe', doc: null, operations: new Map() };
  const { data, error } = readYaml(file);
  if (error) return { service, file, error, doc: null, operations: new Map() };
  if (!data.openapi && !data.swagger) {
    return { service, file, error: 'no es un documento OpenAPI (falta openapi:)', doc: null, operations: new Map() };
  }
  return { service, file, error: null, doc: data, operations: indexOperations(data) };
}

export function indexOperations(doc) {
  const operations = new Map();
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      const operation = item?.[method];
      if (operation?.operationId) {
        operations.set(operation.operationId, { method: method.toUpperCase(), path: route, operation });
      }
    }
  }
  return operations;
}

/** Sigue un $ref local (#/components/…). Las referencias externas no se resuelven. */
export function deref(doc, node, seen = new Set()) {
  if (!node || typeof node !== 'object' || typeof node.$ref !== 'string') return node;
  if (!node.$ref.startsWith('#/') || seen.has(node.$ref)) return null;
  seen.add(node.$ref);
  const target = node.$ref
    .slice(2)
    .split('/')
    .reduce((acc, key) => acc?.[key.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
  return deref(doc, target, seen);
}

/**
 * Propiedades de primer nivel de un schema JSON (con allOf aplanado).
 * Devuelve null si no se puede saber (sin schema, $ref externo, oneOf…).
 */
export function schemaShape(doc, schema) {
  const resolved = deref(doc, schema);
  if (!resolved || typeof resolved !== 'object') return null;
  if (Array.isArray(resolved.allOf)) {
    const parts = resolved.allOf.map((s) => schemaShape(doc, s));
    if (parts.some((p) => p === null)) return null;
    return {
      properties: new Set(parts.flatMap((p) => [...p.properties])),
      required: new Set(parts.flatMap((p) => [...p.required]))
    };
  }
  if (!resolved.properties) return null;
  return { properties: new Set(Object.keys(resolved.properties)), required: new Set(resolved.required ?? []) };
}

/** Tipo de medio del cuerpo de una operación (JSON antes que multipart), o null si no tiene. */
export function requestBodyMedia(doc, operation) {
  const content = deref(doc, operation.requestBody)?.content ?? {};
  return ['application/json', 'multipart/form-data'].find((type) => content[type]) ?? Object.keys(content)[0] ?? null;
}

/** Forma del cuerpo JSON de una operación, o null. */
export function requestBodyShape(doc, operation) {
  const body = deref(doc, operation.requestBody);
  const media = body?.content?.[requestBodyMedia(doc, operation)];
  return media?.schema ? schemaShape(doc, media.schema) : null;
}

/** Una operación sin lo que no cambia su forma (textos y la traza de la demanda), con las claves ordenadas. */
function shapeOf(operation) {
  const strip = (value) => {
    if (Array.isArray(value)) return value.map(strip);
    if (!value || typeof value !== 'object') return value;
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (['summary', 'description', 'x-feel-need', 'example', 'examples'].includes(key)) continue;
      out[key] = strip(value[key]);
    }
    return out;
  };
  return JSON.stringify(strip(operation));
}

/**
 * Qué fue de cada operación de un contrato al sustituirlo por otro (una versión nueva, o el real en lugar de
 * un provisional): `same` (mismo operationId y forma), `changed` (mismo operationId, cambian parámetros,
 * cuerpo o respuesta), `moved` (mismo método y ruta con otro operationId) o `missing` (nada parecido).
 * `added` son las operaciones nuevas. Las páginas que usan una `moved` o `missing` quedan con REF-OPERATION.
 */
export function compareContracts(before, after) {
  const byRoute = new Map([...after].map(([id, op]) => [`${op.method} ${op.path}`, id]));
  const operations = [...before].map(([id, op]) => {
    const route = `${op.method} ${op.path}`;
    const next = after.get(id);
    if (next) return { id, route, status: shapeOf(op.operation) === shapeOf(next.operation) && `${next.method} ${next.path}` === route ? 'same' : 'changed', match: id };
    if (byRoute.has(route)) return { id, route, status: 'moved', match: byRoute.get(route) };
    return { id, route, status: 'missing', match: null };
  });
  const matched = new Set(operations.map((o) => o.match).filter(Boolean));
  const added = [...after].filter(([id]) => !matched.has(id)).map(([id, op]) => ({ id, route: `${op.method} ${op.path}` }));
  return { operations, added };
}
