// CHK-FIGMA-DATA (`feel preview --figma`): los datos de ejemplo de una sección frente a lo que dibuja su nodo de
// Figma. La app generada enseña los ejemplos del contrato y la puerta de fidelidad la compara con el frame: si el
// frame dibuja siete grupos y el ejemplo trae tres, o los ejemplos son de otra cosa, la diferencia aparece después,
// con el agente ya trabajando. Aquí se ve antes.
//
// Puro: recibe el modelo de los generadores (gen/model.js: las operaciones con su ejemplo) y `textsOf(fileKey,
// nodeId)`, los textos de un nodo o null si no se leyeron.

import { parseFigmaUrl } from './figma.js';

const normalize = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const digits = (text) => String(text).replace(/\D/g, '');
const READS = /\p{L}|\d{2}/u;

function leaves(value, out = { strings: new Set(), numbers: new Set() }, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return out;
  if (typeof value === 'string') {
    const text = normalize(value);
    if (text.length >= 2 && !/^(https?:|\/)/.test(text)) out.strings.add(text);
    if (/^\d[\d.,]*$/.test(text) && digits(text).length >= 3) out.numbers.add(digits(text));
  } else if (typeof value === 'number') {
    if (digits(Math.round(Math.abs(value))).length >= 3) out.numbers.add(digits(Math.round(Math.abs(value))));
    out.strings.add(String(value));
  } else if (Array.isArray(value)) value.forEach((item) => leaves(item, out, depth + 1));
  else if (typeof value === 'object') Object.values(value).forEach((item) => leaves(item, out, depth + 1));
  return out;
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
export function figmaDataIssues(model, textsOf) {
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
    const fromData = (text) => data.strings.has(text) || [...data.strings].some((s) => s.length >= 4 && text.includes(s)) || (digits(text).length >= 3 && data.numbers.has(digits(text)));
    const fromSpec = (text) => spec.has(text) || [...spec].some((s) => s.length >= 4 && (text.includes(s) || s.includes(text)));
    const shown = frame.filter(fromData);
    const loose = frame.filter((text) => !fromData(text) && !fromSpec(text));
    const ops = reads.map((r) => r.opRef).join(', ');
    if (shown.length === 0) {
      issues.push({ id: 'CHK-FIGMA-DATA', file, message: `${where}: ningún dato del ejemplo de ${ops} está en su nodo de Figma (${sample(frame)}). La app enseñará los del ejemplo y la puerta de fidelidad los comparará con el frame: pon en el ejemplo del contrato los datos que el diseño dibuja (feel contract examples)` });
    } else if (loose.length >= 3 && loose.length >= frame.length * 0.25) {
      issues.push({ id: 'CHK-FIGMA-DATA', file, message: `${where}: su nodo de Figma dibuja ${loose.length} textos que no vienen ni del spec ni del ejemplo de ${ops} (${sample(loose)}). Si son datos (más filas o grupos de los que trae el ejemplo), complétalo; si son textos fijos, decláralos en texts` });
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
