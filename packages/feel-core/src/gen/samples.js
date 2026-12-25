// Datos de ejemplo de un contrato, para los mocks de los generadores: lo que el contrato declara
// (`example`, `examples`, `default`, `enum`) y, si no declara nada, un valor determinista derivado
// del schema. Dos ejecuciones dan siempre lo mismo: los mocks generados no cambian sin motivo.

import { deref } from '../lib/contracts.js';

const MAX_DEPTH = 6;
const ARRAY_ITEMS = 3;

const FORMATS = {
  'date-time': (n) => `2026-01-${String(10 + n).padStart(2, '0')}T10:00:00Z`,
  date: (n) => `2026-01-${String(10 + n).padStart(2, '0')}`,
  time: () => '10:00:00',
  email: (n) => `user${n}@example.com`,
  uri: (n) => `https://example.com/${n}`,
  url: (n) => `https://example.com/${n}`,
  uuid: (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
};

/** Nombre de una propiedad que guarda una imagen (imageUrl, photo, avatar, coverSrc…); un id de imagen no lo es. */
const IMAGE_NAME = /(image|img|photo|picture|thumbnail|thumb|avatar|cover|logo|banner)(url|uri|src|href)?$/i;

/**
 * Imagen de relleno: un SVG en data URI, determinista y sin red, que el navegador pinta como una imagen
 * cualquiera (una URL inventada se vería rota). Tono gris distinto por índice para distinguir los elementos.
 */
export function placeholderImage(n = 1) {
  const tone = ['#e5e7eb', '#d1d5db', '#e2e8f0', '#d6d3d1'][(n - 1) % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="${tone}"/><path d="M220 470l70-90 60 70 40-45 90 110H140z" fill="#9ca3af"/><circle cx="380" cy="320" r="34" fill="#9ca3af"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function humanize(name) {
  const text = String(name ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Text';
}

/**
 * Valor de ejemplo para `schema`. `name` es el nombre de la propiedad (da textos legibles) y `n`
 * el índice dentro de un array (da elementos distintos: id 1, 2, 3).
 */
export function sampleFromSchema(doc, schema, { name = '', n = 1, depth = 0 } = {}) {
  const s = deref(doc, schema);
  if (!s || typeof s !== 'object' || depth > MAX_DEPTH) return null;
  if (s.example !== undefined) return s.example;
  if (Array.isArray(s.examples) && s.examples.length > 0) return s.examples[0];
  if (s.const !== undefined) return s.const;
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum) && s.enum.length > 0) return s.enum[(n - 1) % s.enum.length];

  const next = { name, n, depth: depth + 1 };
  if (Array.isArray(s.allOf)) {
    const parts = s.allOf.map((part) => sampleFromSchema(doc, part, next));
    return parts.every((p) => p && typeof p === 'object' && !Array.isArray(p)) ? Object.assign({}, ...parts) : (parts[0] ?? null);
  }
  const alternatives = s.oneOf ?? s.anyOf;
  if (Array.isArray(alternatives)) {
    const first = alternatives.map((a) => deref(doc, a)).find((a) => a && a.type !== 'null');
    return first ? sampleFromSchema(doc, first, next) : null;
  }

  const type = Array.isArray(s.type) ? (s.type.find((t) => t !== 'null') ?? 'null') : (s.type ?? (s.properties ? 'object' : s.items ? 'array' : null));
  switch (type) {
    case 'object': {
      const out = {};
      for (const [key, value] of Object.entries(s.properties ?? {})) out[key] = sampleFromSchema(doc, value, { name: key, n, depth: depth + 1 });
      return out;
    }
    case 'array': {
      const count = Math.max(1, Math.min(ARRAY_ITEMS, s.minItems ?? ARRAY_ITEMS, s.maxItems ?? ARRAY_ITEMS));
      return Array.from({ length: count }, (_, i) => sampleFromSchema(doc, s.items, { name, n: i + 1, depth: depth + 1 }));
    }
    case 'integer':
      return /id$/i.test(name) ? n : Math.max(s.minimum ?? 0, n * 10);
    case 'number':
      return Math.max(s.minimum ?? 0, n * 10 + 0.5);
    case 'boolean':
      return n % 2 === 1;
    case 'string': {
      if (FORMATS[s.format]) return FORMATS[s.format](n);
      if (/^id$|Id$|_id$/.test(name)) return String(n);
      if (IMAGE_NAME.test(name)) return placeholderImage(n);
      const text = `${humanize(name)} ${n}`;
      return s.maxLength ? text.slice(0, s.maxLength) : text;
    }
    default:
      return null;
  }
}

/** Respuesta de éxito de una operación (el primer 2xx) con su cuerpo de ejemplo, o null sin cuerpo. */
export function successResponse(doc, operation) {
  const statuses = Object.keys(operation?.responses ?? {})
    .filter((code) => /^2\d\d$/.test(code))
    .sort();
  const status = statuses[0] ? Number(statuses[0]) : 200;
  const response = deref(doc, operation?.responses?.[statuses[0]]);
  const content = response?.content ?? {};
  const media = content['application/json'] ?? Object.entries(content).find(([type]) => type.endsWith('+json'))?.[1];
  if (status === 204 || !media) return { status, body: null };
  // Las propiedades de primer nivel que el contrato garantiza (un sobre con `items` opcional no siempre lo trae);
  // null si el esquema no es un objeto con propiedades declaradas.
  const schema = deref(doc, media.schema);
  const required = schema?.type === 'object' && schema.properties ? [...(schema.required ?? [])] : null;
  // Ejemplos con nombre. Uno con `x-feel-params` es la respuesta a esos valores de los parámetros (de ruta o de
  // query): los mocks lo eligen cuando la petición los trae. Los demás son la respuesta general.
  const named = Object.values(media.examples ?? {}).map((e) => deref(doc, e)).filter((e) => e && e.value !== undefined);
  const variants = exampleVariants(named);
  const more = variants.length ? { variants } : {};
  if (media.example !== undefined) return { status, body: media.example, required, ...more };
  const general = named.find((e) => !paramsOfExample(e)) ?? named[0];
  if (general) return { status, body: general.value, required, ...more };
  return { status, body: media.schema ? sampleFromSchema(doc, media.schema) : null, required, ...more };
}

/** Los valores de parámetros a los que responde un ejemplo con nombre (`x-feel-params`), como texto, o null. */
function paramsOfExample(example) {
  const declared = example?.['x-feel-params'];
  if (!declared || typeof declared !== 'object' || Array.isArray(declared)) return null;
  const entries = Object.entries(declared).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value));
  return entries.length ? Object.fromEntries(entries.map(([name, value]) => [name, String(value)])) : null;
}

/** Los ejemplos por parámetros de una respuesta, el más concreto primero: [{ params, body }]. */
export function exampleVariants(named) {
  return named
    .map((example) => ({ params: paramsOfExample(example), body: example.value }))
    .filter((variant) => variant.params)
    .sort((a, b) => Object.keys(b.params).length - Object.keys(a.params).length);
}
