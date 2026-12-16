// Ejemplos del diseño para un contrato provisional: el contenido que Figma enseña en cada colección
// (tarjetas, filas de una lista o de una tabla) pasa a ser el `example` de la respuesta de su operación.
// Así los mocks, la aceptación y las capturas muestran lo mismo que el frame: los mismos textos, precios
// e imágenes, y la fidelidad visual se puede medir.
//
// Es genérico: no sabe de productos ni de categorías. Parte de lo que la sección del DSL muestra de cada
// registro (`item` de cards/list, `columns` de table) y del tipo de cada campo en el contrato, y reparte
// los textos de cada registro del frame entre esos campos:
//
//   - un campo con `enum` toma el texto visible que casa con uno de sus valores (SALE ↔ «sale»);
//   - un campo numérico, un texto numérico o de moneda («$63.85»); el tachado va al campo del precio
//     anterior (original, old, previous, compare, was…), si lo hay;
//   - los campos de texto, los textos que sobran en orden de lectura; si faltan textos visibles, los ocultos
//     (un pie de tarjeta escondido en el frame sigue siendo el nombre del registro);
//   - el campo de imagen, el primer relleno de imagen visible del registro, que se renderiza a archivo.

import { collectionOf } from '../gen/model.js';
import { sampleFromSchema } from '../gen/samples.js';
import { walkSections } from './app.js';
import { deref } from './contracts.js';
import { parseFigmaUrl } from './figma.js';

/** Campo que guarda el valor anterior de un precio o cantidad: recibe el texto tachado. */
const PREVIOUS = /original|old|previous|compare|was|before|list|regular/i;
/** Texto numérico o de moneda: dígitos y separadores con, como mucho, símbolos (no letras: «200 product» no lo es). */
const NUMERIC = /^[^\p{L}\d]*-?\d[\d.,\s]*[^\p{L}\d]*$/u;

const visible = (node) => node && node.visible !== false;
const boxOf = (node) => node?.absoluteBoundingBox ?? null;
const hasImageFill = (node) => (node.fills ?? []).some((f) => f?.type === 'IMAGE' && f.visible !== false);

/** «$1,234.50», «1.234,50 €», «63.85» → número; null si no es un número. */
export function parseNumber(text) {
  const raw = String(text ?? '').trim();
  if (!NUMERIC.test(raw)) return null;
  let digits = raw.replace(/[^\d.,-]/g, '');
  const lastDot = digits.lastIndexOf('.');
  const lastComma = digits.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // El último separador es el decimal; el otro, de miles.
    digits = lastDot > lastComma ? digits.replace(/,/g, '') : digits.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    // Una coma con dos decimales es decimal (12,50); con tres, de miles (1,250).
    digits = /,\d{1,2}$/.test(digits) ? digits.replace(',', '.') : digits.replace(/,/g, '');
  }
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

/**
 * Textos de un nodo con su posición, si se ve, si está tachado y su ruta de capas (la misma en cada tarjeta de
 * un componente: así se comparan entre registros). `hidden` hereda: un padre oculto oculta.
 */
function textsOf(node, hidden = false, out = [], trail = '.') {
  const isHidden = hidden || !visible(node);
  if (node.type === 'TEXT' && node.characters?.trim()) {
    const box = boxOf(node) ?? { x: 0, y: 0 };
    const struck = node.style?.textDecoration === 'STRIKETHROUGH';
    out.push({ text: node.characters.trim().replace(/\s+/g, ' '), struck, hidden: isHidden, x: box.x, y: box.y, path: trail });
  }
  // La ruta es la de los contenedores y la posición entre hermanos: el nombre de la capa de texto suele ser su contenido.
  (node.children ?? []).forEach((child, i) => textsOf(child, isHidden, out, `${trail}/${node.type === 'TEXT' ? '' : node.name}#${i}`));
  return out;
}

/**
 * Marca `distinct` los textos de una ruta (la misma capa en cada registro) cuyo valor cambia casi siempre de un
 * registro a otro: así es un nombre. Una cinta «hot», un «Añadir» fijo o una categoría repetida no lo son.
 */
function markDistinct(records) {
  const byPath = new Map();
  for (const record of records) for (const t of record.texts) byPath.set(t.path, [...(byPath.get(t.path) ?? []), t.text.toLowerCase()]);
  for (const record of records) {
    for (const t of record.texts) {
      const all = byPath.get(t.path);
      t.distinct = all.length >= 2 && new Set(all).size / all.length >= 0.75;
    }
  }
  return records;
}

/** El nodo visible con relleno de imagen más grande dentro de `node` (la foto del registro), o null. */
function imageNodeOf(node) {
  let best = null;
  const walk = (n) => {
    if (!visible(n)) return;
    if (hasImageFill(n)) {
      const b = boxOf(n);
      const area = b ? b.width * b.height : 0;
      if (!best || area > best.area) best = { id: n.id, area };
    }
    for (const child of n.children ?? []) walk(child);
  };
  walk(node);
  return best?.id ?? null;
}

/** Orden de lectura: de arriba abajo y, en la misma línea (±4 px), de izquierda a derecha. */
const readingOrder = (a, b) => (Math.abs(a.y - b.y) > 4 ? a.y - b.y : a.x - b.x);

/** ¿Parece un registro? Algo que no es un texto suelto y lleva una imagen o al menos dos textos. */
function recordLike(node) {
  if (!visible(node) || node.type === 'TEXT') return false;
  return imageNodeOf(node) !== null || textsOf(node).filter((t) => !t.hidden).length >= 2;
}

/**
 * Los registros que enseña el frame de una sección: los hijos del contenedor con más hijos con pinta de registro
 * (con empate, el más profundo). Cada uno: { image: nodeId|null, texts: [...] }, en orden de lectura.
 */
export function extractRecords(section) {
  let best = { node: null, count: 1 };
  const walk = (node) => {
    if (!visible(node)) return;
    const count = (node.children ?? []).filter(recordLike).length;
    if (count >= 2 && count >= best.count) best = { node, count };
    for (const child of node.children ?? []) walk(child);
  };
  walk(section);
  if (!best.node) return [];
  const records = best.node.children
    .filter(recordLike)
    .map((child) => ({ child, box: boxOf(child) ?? { x: 0, y: 0 } }))
    .sort((a, b) => readingOrder(a.box, b.box))
    .map(({ child }) => ({ image: imageNodeOf(child), texts: textsOf(child).sort(readingOrder) }));
  return markDistinct(records);
}

/** Propiedades del registro en el contrato (allOf aplanado), con su schema resuelto. */
export function rowProperties(doc, rowSchema) {
  const s = deref(doc, rowSchema);
  if (!s || typeof s !== 'object') return { properties: {}, required: [] };
  if (Array.isArray(s.allOf)) {
    const parts = s.allOf.map((p) => rowProperties(doc, p));
    return { properties: Object.assign({}, ...parts.map((p) => p.properties)), required: parts.flatMap((p) => p.required) };
  }
  const properties = Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, deref(doc, v) ?? {}]));
  return { properties, required: s.required ?? [] };
}

const typeOf = (schema) => (Array.isArray(schema?.type) ? schema.type.find((t) => t !== 'null') : schema?.type);

/**
 * Lo que una sección muestra de cada registro, en el orden en que lo declara: { image, fields: [nombres] }.
 * Solo campos de primer nivel (category.name no se puede rellenar desde un texto suelto).
 */
export function shownSlots(section) {
  const fields = [];
  const add = (name) => {
    if (typeof name === 'string' && !name.includes('.') && !fields.includes(name)) fields.push(name);
  };
  if (section.type === 'table') for (const column of section.columns ?? []) add(column.field);
  else {
    add(section.item?.title);
    add(section.item?.subtitle);
    add(section.item?.badge);
    for (const meta of section.item?.meta ?? []) add(meta);
  }
  const image = typeof section.item?.image === 'string' && !section.item.image.includes('.') ? section.item.image : null;
  return { image, fields: fields.filter((f) => f !== image) };
}

/**
 * Reparte los textos de un registro entre los campos que la sección muestra. Devuelve { values, unmatched }:
 * `values` por campo (sin la imagen) y `unmatched` los campos que se quedaron sin texto del diseño.
 */
export function assignTexts(record, fields, properties) {
  const values = {};
  const pool = record.texts.map((t) => ({ ...t, used: false }));
  const take = (t, field, value) => {
    t.used = true;
    values[field] = value;
  };

  // 1. Los campos con enum: el texto visible que casa con un valor.
  for (const field of fields) {
    const values_ = properties[field]?.enum;
    if (!Array.isArray(values_)) continue;
    const hit = pool.find((t) => !t.used && !t.hidden && values_.some((v) => String(v).toLowerCase() === t.text.toLowerCase()));
    if (hit) take(hit, field, values_.find((v) => String(v).toLowerCase() === hit.text.toLowerCase()));
  }

  // 2. Los numéricos: el tachado al campo del valor anterior; los demás, en el orden declarado.
  const numeric = fields.filter((f) => ['number', 'integer'].includes(typeOf(properties[f])) && !(f in values));
  const numbers = pool.filter((t) => !t.used && !t.hidden && parseNumber(t.text) !== null);
  const previous = numeric.find((f) => PREVIOUS.test(f));
  for (const t of numbers.filter((n) => n.struck)) {
    if (previous && !(previous in values)) take(t, previous, parseNumber(t.text));
  }
  // Un número tachado nunca es el valor vigente: sin campo para el anterior, se descarta.
  for (const t of numbers.filter((n) => !n.used && !n.struck)) {
    const field = numeric.find((f) => !(f in values) && f !== previous);
    if (field) take(t, field, parseNumber(t.text));
  }

  // 3. Los de texto, en orden de lectura: primero los que cambian de un registro a otro (un nombre), visibles y
  //    después ocultos (un pie escondido sigue siendo el nombre); luego el resto, visibles y después ocultos.
  const textual = fields.filter((f) => !(f in values) && !['number', 'integer', 'boolean'].includes(typeOf(properties[f])) && !Array.isArray(properties[f]?.enum));
  const tiers = [
    [false, true],
    [true, true],
    [false, false],
    [true, false]
  ];
  for (const [hidden, distinct] of tiers) {
    for (const field of textual) {
      if (field in values) continue;
      const t = pool.find((p) => !p.used && p.hidden === hidden && (!distinct || p.distinct) && parseNumber(p.text) === null);
      if (t) take(t, field, t.text);
    }
  }

  const unmatched = fields.filter((f) => !(f in values) && properties[f]);
  return { values, unmatched };
}

/**
 * Un registro del ejemplo, en el orden de propiedades del contrato: lo que salió del diseño y, para lo que
 * no salió, el valor de relleno solo si es obligatorio o identifica el registro (un precio anterior que el
 * diseño no enseña no se inventa).
 */
export function buildRow(doc, rowSchema, values, n) {
  const { properties, required } = rowProperties(doc, rowSchema);
  const row = {};
  for (const [name, schema] of Object.entries(properties)) {
    if (name in values) row[name] = values[name];
    else if (required.includes(name) || /^id$|Id$|_id$|^key$|^uuid$/.test(name)) row[name] = sampleFromSchema(doc, schema, { name, n });
  }
  return row;
}

const COLLECTIONS = new Set(['cards', 'list', 'table']);

/**
 * Las colecciones de una app que leen del servicio y tienen frame en Figma: { where, section, operationId,
 * fileKey, nodeId }. Una operación usada por varias secciones toma el ejemplo de la primera.
 */
export function exampleTargets(model, service) {
  const targets = [];
  const taken = new Set();
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      walkSections(page.data, (section) => {
        if (!COLLECTIONS.has(section.type) || typeof section.operation !== 'string') return;
        const [svc, operationId] = section.operation.split('.');
        if (svc !== service || taken.has(operationId)) return;
        const { fileKey, nodeId } = parseFigmaUrl(section.reference?.figma);
        if (!fileKey || !nodeId) return;
        taken.add(operationId);
        targets.push({ where: `${module.name}/${page.name} · ${section.id}`, section, operationId, fileKey, nodeId });
      });
    }
  }
  return targets;
}

/** Nombre de una propiedad total del sobre de una colección (total, count…), que pasa a valer el número de registros. */
const TOTALS = /^(total|totalCount|totalItems|count|totalElements)$/;

/**
 * Cuerpo de la respuesta con los registros del diseño: el relleno del schema con su colección sustituida.
 */
export function exampleBody(doc, responseSchemaNode, rows) {
  const base = sampleFromSchema(doc, responseSchemaNode);
  const where = collectionOf(base);
  if (!where.found) return null;
  if (where.path === null) return rows;
  const body = { ...base, [where.path]: rows };
  for (const key of Object.keys(body)) {
    if (TOTALS.test(key) && typeof body[key] === 'number') body[key] = rows.length;
    if (['totalPages', 'pageCount', 'pages'].includes(key) && typeof body[key] === 'number') body[key] = 1;
  }
  return body;
}

/** Schema de un registro de la colección del cuerpo (los items del array), o null. */
export function rowSchemaOf(doc, responseSchemaNode, path) {
  const s = deref(doc, responseSchemaNode);
  if (!s) return null;
  if (path === null) return s.type === 'array' ? s.items : null;
  if (Array.isArray(s.allOf)) {
    for (const part of s.allOf) {
      const found = rowSchemaOf(doc, part, path);
      if (found) return found;
    }
    return null;
  }
  const array = deref(doc, s.properties?.[path]);
  return array?.items ?? null;
}
