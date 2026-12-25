// A qué pieza de una página se refiere cada hallazgo de `feel validate` (y de `feel preview --figma`): el visor lo
// pone junto a ella, no solo en la lista de la página. La pieza sale de la ruta con la que empieza el mensaje
// («sections.products.fields.price: …», «modals.quick: …»), que es como los escriben las comprobaciones.
//
// Puro: `data` es el spec de la página.

/** La ruta con la que empieza un mensaje, o null si empieza por otra cosa (una operación, una frase). */
const leadOf = (message) => /^\/?((?:[\w-]+|\[\d+\])(?:[./](?:[\w-]+)|\[\d+\])*)\s*:/.exec(String(message ?? ''))?.[1] ?? null;

/** Todas las secciones de la página por su id, estén donde estén (pestañas, modales). */
function sectionsById(data) {
  const found = new Map();
  const walk = (sections) => {
    for (const section of sections ?? []) {
      if (section?.id && !found.has(section.id)) found.set(section.id, section);
      for (const tab of section?.tabs ?? []) walk(tab.sections);
    }
  };
  walk(data?.sections);
  for (const modal of data?.modals ?? []) walk(modal.sections);
  return found;
}

/**
 * El nodo del visor (`S:<sección>`, `M:<modal>`) al que se refiere un mensaje, o null si es de la página entera.
 * La ruta se recorre sobre el spec, por id o por posición (como la dice el esquema: «modals.0.sections.1»), y gana
 * la sección más interior: «sections.more.tabs.two.sections.form.fields.name» es de `form`.
 */
export function issueNode(message, data) {
  const lead = leadOf(message);
  if (!lead) return null;
  const parts = lead.split(/[./]|(?=\[)/).filter(Boolean);
  const known = sectionsById(data);
  let cursor = data;
  let section = null;
  let modal = null;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!['sections', 'tabs', 'modals'].includes(key)) continue;
    const next = parts[i + 1];
    const list = Array.isArray(cursor?.[key]) ? cursor[key] : [];
    const item = list.find((entry) => entry?.id === next) ?? (/^\[?\d+\]?$/.test(next) ? list[Number(next.replace(/\D/g, ''))] : null) ?? (key === 'sections' ? known.get(next) : null) ?? null;
    if (!item) break;
    if (key === 'sections' && item.id) section = item.id;
    if (key === 'modals' && item.id) modal = item.id;
    cursor = item;
    i++;
  }
  return section ? `S:${section}` : modal ? `M:${modal}` : null;
}

/** Los hallazgos de una página con su pieza (`node`, o null) y agrupados por ella. */
export function placeIssues(issues, data) {
  const placed = (issues ?? []).map((issue) => ({ ...issue, node: issueNode(issue.message, data) }));
  const byNode = new Map();
  for (const issue of placed) if (issue.node) byNode.set(issue.node, [...(byNode.get(issue.node) ?? []), issue]);
  return { issues: placed, byNode };
}
