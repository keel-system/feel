// CHK-FIGMA-DATA (`feel preview --figma`): los datos de ejemplo de una sección frente a lo que dibuja su nodo de
// Figma. La app generada enseña los ejemplos del contrato y la puerta de fidelidad la compara con el frame: si el
// frame dibuja siete grupos y el ejemplo trae tres, o los ejemplos son de otra cosa, la diferencia aparece después,
// con el agente ya trabajando. Aquí se ve antes.
//
// Puro: recibe el modelo de los generadores (gen/model.js: las operaciones con su ejemplo) y `textsOf(fileKey,
// nodeId)`, los textos de un nodo o null si no se leyeron. Con `pathsOf` (dónde está cada texto en el árbol del nodo,
// en el mismo orden) compara además los importes registro a registro: el frame dibuja «$0» en la fila de un
// registro cuyo ejemplo trae 30500.

import { parseFigmaUrl } from './figma.js';

const normalize = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const digits = (text) => String(text).replace(/\D/g, '');
const READS = /\p{L}|\d{2}/u;

/** Un importe como se dibuja: cifras con su moneda o su porcentaje, sin más letras («$30.500», «USD 10.000», «15 %»). */
const AMOUNT = /^\s*(?:[A-Z]{3}\s*)?[^\p{L}\d]*\d[\d.,\s]*[^\p{L}\d]*(?:\s*[A-Z]{3})?\s*$/u;
/** Un campo que identifica, no que se enseña como importe. */
const IDENTIFIER = /^(id|key|code|sku|index|order|position)$|(Id|_id|Key|Code)$/;

/** Cómo puede verse escrito un número del ejemplo: tal cual, redondeado, con dos decimales o como porcentaje. */
const written = (value) => {
  const v = Math.abs(value);
  return new Set([digits(String(v)), digits(Math.round(v)), digits(v.toFixed(2)), ...(v <= 1 ? [digits(Math.round(v * 100))] : [])].map((d) => d.replace(/^0+(?=\d)/, '')));
};

/**
 * El valor de un importe dibujado. El último separador decide: seguido de tres cifras separa miles («30.500»,
 * «1,234,567»); de otra cantidad, decimales («30,50», «1.234,5»).
 */
function amountOf(text) {
  const raw = (/\d[\d.,\s]*/.exec(text)?.[0] ?? '').replace(/\s/g, '').replace(/[.,]+$/, '');
  if (!raw) return null;
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
  if (last === -1 || raw.length - last - 1 === 3) return Number(digits(raw));
  return Number(`${digits(raw.slice(0, last)) || '0'}.${raw.slice(last + 1)}`);
}

/** ¿Es `text` el número `value` del ejemplo? Un importe sin decimales puede ser su redondeo; con «%», su fracción. */
function draws(text, value) {
  const amount = amountOf(text);
  if (amount === null) return false;
  const near = (target) => Math.abs(amount - target) <= (Number.isInteger(amount) ? 0.5 : 0.005);
  return near(Math.abs(value)) || (text.includes('%') && near(Math.abs(value) * 100));
}

function leaves(value, out = { strings: new Set(), numbers: new Set() }, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return out;
  if (typeof value === 'string') {
    const text = normalize(value);
    if (text.length >= 2 && !/^(https?:|\/)/.test(text)) out.strings.add(text);
    if (/^\d[\d.,]*$/.test(text) && digits(text).length >= 3) out.numbers.add(digits(text));
  } else if (typeof value === 'number') {
    if (Number.isFinite(value)) for (const form of written(value)) out.numbers.add(form);
    out.strings.add(String(value));
  } else if (Array.isArray(value)) value.forEach((item) => leaves(item, out, depth + 1));
  else if (typeof value === 'object') Object.values(value).forEach((item) => leaves(item, out, depth + 1));
  return out;
}

/** Los registros de un ejemplo: cada objeto con textos y números propios. */
function recordsOf(value, out = [], depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    for (const item of value) recordsOf(item, out, depth + 1);
    return out;
  }
  const labels = Object.values(value).filter((v) => typeof v === 'string' && v.trim().length >= 2).map(normalize);
  const numbers = Object.entries(value).filter(([key, v]) => typeof v === 'number' && Number.isFinite(v) && !IDENTIFIER.test(key)).map(([, v]) => v);
  if (labels.length && numbers.length) out.push({ labels, numbers });
  for (const item of Object.values(value)) recordsOf(item, out, depth + 1);
  return out;
}

/**
 * Los registros cuyo importe dibujado no es el del ejemplo. Cada registro se sitúa en el frame por su texto (su
 * nombre) y sus importes son los que comparten con él contenedor: el mayor que no contiene el nombre de otro
 * registro. Solo cuenta un desacuerdo por los dos lados: un importe dibujado que el ejemplo no trae Y un número
 * del ejemplo que no está dibujado (un campo que no se enseña, o un total calculado, no bastan).
 *
 * `fields`: los campos que leen sus opciones con parámetros fijos (`{ label, body }`, el ejemplo que responde a
 * ellos). Se sitúan por su etiqueta y se comparan con la opción que el frame dibuja elegida (su texto está a su
 * lado); si son varias, basta con que case una. Sin opción dibujada (un select vacío, con su «$0») no se compara.
 */
function amountMismatches(bodies, fields, texts, paths) {
  if (!paths || paths.length !== texts.length) return [];
  const where = new Map();
  texts.forEach((text, i) => {
    const key = normalize(text);
    where.set(key, where.has(key) ? -1 : i); // repetido en el frame: no se sabe de quién es
  });
  const placed = [];
  const seen = new Set();
  for (const record of bodies.flatMap((body) => recordsOf(body))) {
    const label = record.labels.find((l) => (where.get(l) ?? -1) >= 0);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    placed.push({ label, index: where.get(label), trail: paths[where.get(label)].split('.'), candidates: [record] });
  }
  for (const field of fields) {
    const label = normalize(field.label);
    const candidates = recordsOf(field.body);
    if (!candidates.length || seen.has(label) || (where.get(label) ?? -1) < 0) continue;
    seen.add(label);
    placed.push({ label, index: where.get(label), trail: paths[where.get(label)].split('.'), candidates, choice: true });
  }
  if (placed.length < 2) return [];
  const common = (a, b) => {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  };
  const found = [];
  for (const record of placed) {
    const depth = 1 + Math.max(...placed.filter((other) => other !== record).map((other) => common(record.trail, other.trail)));
    if (depth >= record.trail.length) continue; // el nombre va solo en su contenedor: los importes están en otra rama
    const prefix = record.trail.slice(0, depth).join('.');
    const inside = texts.filter((text, i) => i !== record.index && (paths[i] === prefix || paths[i].startsWith(`${prefix}.`)));
    const drawn = inside.filter((text) => AMOUNT.test(text));
    if (!drawn.length) continue;
    const beside = new Set(inside.map(normalize));
    const candidates = record.choice ? record.candidates.filter((c) => c.labels.some((l) => beside.has(l))) : record.candidates;
    if (!candidates.length) continue;
    const against = candidates.map(({ numbers }) => ({
      extra: drawn.filter((text) => !numbers.some((n) => draws(text, n))),
      absent: numbers.filter((n) => !drawn.some((text) => draws(text, n)))
    }));
    if (!against.every((c) => c.extra.length && c.absent.length)) continue;
    const closest = against.reduce((best, c) => (c.extra.length < best.extra.length ? c : best));
    found.push({ label: texts[record.index].trim(), drawn: closest.extra.map((t) => t.trim()), example: closest.absent, options: against.length });
  }
  return found;
}

/** Un parámetro que no es un literal: sale de la ruta, del formulario, de la fila… y solo se sabe al usar la app. */
const REFERENCE = /^(route|form|item|row|session|state|query|params)\./;

/** Los campos de unas secciones que leen sus opciones con parámetros fijos, con el ejemplo que les responde. */
function fixedReads(model, sections) {
  const found = [];
  const fields = (list) => {
    for (const field of list ?? []) {
      fields(field?.fields);
      const source = field?.options;
      const op = source?.operation ? model.operations.get(source.operation) : null;
      const params = Object.entries(source?.params ?? {});
      if (!field?.label || op?.kind !== 'query' || !params.length) continue;
      if (params.some(([, value]) => !['string', 'number', 'boolean'].includes(typeof value) || REFERENCE.test(String(value)))) continue;
      const at = Object.fromEntries(params.map(([name, value]) => [name, String(value)]));
      // Como los mocks: el ejemplo cuyo x-feel-params casa con lo que se pide; si ninguno, el general.
      const variant = (op.success?.variants ?? []).find((v) => Object.entries(v.params).every(([name, value]) => at[name] === String(value)));
      const body = variant ? variant.body : op.success?.body;
      if (body !== undefined && body !== null) found.push({ label: field.label, body, operation: source.operation });
    }
  };
  for (const section of sections) fields(section.fields);
  return found;
}

/** Las lecturas de las que una sección saca lo que enseña: la suya, las de sus opciones y las de sus pestañas. */
function readsOf(section) {
  const refs = new Set();
  const fields = (list) => {
    for (const field of list ?? []) {
      if (field?.options?.operation) refs.add(field.options.operation);
      fields(field?.fields);
    }
  };
  if (section.operation) refs.add(section.operation);
  if (section.defaults?.operation) refs.add(section.defaults.operation);
  fields(section.fields);
  for (const tab of section.tabs ?? []) if (tab.detail?.operation) refs.add(tab.detail.operation);
  return [...refs];
}

/** Los avisos de una app: por cada sección con lectura y nodo propio, y por cada modal cuyas secciones no lo tienen. */
export function figmaDataIssues(model, textsOf, pathsOf = () => null) {
  const issues = [];
  const sample = (list) => list.slice(0, 5).map((t) => `«${t.slice(0, 40)}»`).join(', ') + (list.length > 5 ? ', …' : '');
  // `owner`: quien cita el nodo y cuyo spec da los textos fijos; `sections`: las que pintan datos dentro de él.
  const check = (file, where, owner, sections) => {
    const ref = parseFigmaUrl(owner.reference?.figma);
    const texts = ref.fileKey && ref.nodeId ? textsOf(ref.fileKey, ref.nodeId) : null;
    if (!texts) return;
    const reads = [...new Set(sections.flatMap(readsOf))]
      .map((opRef) => ({ opRef, op: model.operations.get(opRef) }))
      .filter(({ op }) => op?.kind === 'query' && op.success?.body !== undefined && op.success.body !== null);
    if (!reads.length) return;
    const data = { strings: new Set(), numbers: new Set() };
    for (const { op } of reads) {
      leaves(op.success.body, data);
      for (const variant of op.success.variants ?? []) leaves(variant.body, data);
    }
    if (data.strings.size + data.numbers.size === 0) return;
    const spec = leaves(owner).strings;
    const frame = [...new Set(texts.filter((t) => READS.test(t)).map(normalize))];
    if (frame.length < 3) return;
    // Un número del ejemplo, como se escribe: con tres cifras o más en cualquier texto; con menos, solo si el texto es
    // un importe y nada más («15 %»).
    const fromData = (text) =>
      data.strings.has(text) ||
      [...data.strings].some((s) => s.length >= 4 && text.includes(s)) ||
      ((digits(text).length >= 3 || AMOUNT.test(text.toUpperCase())) && data.numbers.has(digits(text).replace(/^0+(?=\d)/, '')));
    const fromSpec = (text) => spec.has(text) || [...spec].some((s) => s.length >= 4 && (text.includes(s) || s.includes(text)));
    const shown = frame.filter(fromData);
    const loose = frame.filter((text) => !fromData(text) && !fromSpec(text));
    const ops = reads.map((r) => r.opRef).join(', ');
    if (shown.length === 0) {
      issues.push({ id: 'CHK-FIGMA-DATA', file, message: `${where}: ningún dato del ejemplo de ${ops} está en su nodo de Figma (${sample(frame)}). La app enseñará los del ejemplo y la puerta de fidelidad los comparará con el frame: pon en el ejemplo del contrato los datos que el diseño dibuja (feel contract examples)` });
    } else if (loose.length >= 3 && loose.length >= frame.length * 0.25) {
      issues.push({ id: 'CHK-FIGMA-DATA', file, message: `${where}: su nodo de Figma dibuja ${loose.length} textos que no vienen ni del spec ni del ejemplo de ${ops} (${sample(loose)}). Si son datos (más filas o grupos de los que trae el ejemplo), complétalo; si son textos fijos, decláralos en texts` });
    }
    // Registro a registro: el nombre está en el frame y su importe no es el del ejemplo.
    // Las opciones de un campo con parámetros fijos no son filas del frame: son lo que ese campo puede tener elegido.
    const choices = fixedReads(model, sections);
    const chosen = new Set(choices.map((choice) => choice.operation));
    const bodies = reads.filter(({ opRef }) => !chosen.has(opRef)).flatMap(({ op }) => [op.success.body, ...(op.success.variants ?? []).map((variant) => variant.body)]);
    const wrong = amountMismatches(bodies, choices, texts, pathsOf(ref.fileKey, ref.nodeId));
    if (wrong.length) {
      const list = wrong.slice(0, 4).map((w) => `«${w.label.slice(0, 40)}»: el frame dibuja ${w.drawn.slice(0, 3).join(' y ')} y ${w.options > 1 ? `ninguna de sus ${w.options} opciones lo trae (la más parecida, ${w.example.slice(0, 3).join(' y ')})` : `el ejemplo trae ${w.example.slice(0, 3).join(' y ')}`}`).join('; ');
      issues.push({ id: 'CHK-FIGMA-DATA', file, message: `${where}: ${wrong.length} registro(s) con un importe distinto en su nodo de Figma y en el ejemplo de ${ops} (${list}${wrong.length > 4 ? '; …' : ''}). La app enseñará el del ejemplo y la puerta de fidelidad lo comparará con el frame: corrige el que esté mal` });
    }
  };
  for (const page of model.pages) {
    const visit = (sections, where) => {
      for (const section of sections ?? []) {
        const here = `${where}sections.${section.id}`;
        for (const tab of section.tabs ?? []) visit(tab.sections, `${here}.tabs.${tab.id}.`);
        if (section.type !== 'tabs') check(page.file, here, section, [section]);
      }
    };
    visit(page.spec.sections, '');
    for (const modal of page.spec.modals ?? []) {
      visit(modal.sections, `modals.${modal.id}.`);
      // Un modal cuyas secciones no citan nodo propio: lo que dibuja su nodo es lo que ellas pintan.
      const bare = (modal.sections ?? []).filter((section) => !parseFigmaUrl(section.reference?.figma).nodeId);
      if (bare.length) check(page.file, `modals.${modal.id}`, modal, bare);
    }
  }
  return issues;
}
