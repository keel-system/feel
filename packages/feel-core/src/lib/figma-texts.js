// Los textos de un nodo de Figma, como se ven: lo comparten `feel preview --figma` (CHK-FIGMA-TEXT: el texto del
// spec que no está en su nodo) y la puerta de fidelidad (lib/design-frames.js: tipografía de cada texto).

import { walkSections } from './app.js';
import { parseFigmaUrl } from './figma.js';

/** Textos por nodo que se guardan: los primeros en orden del árbol. */
const MAX_TEXTS = 40;

const visible = (node) => node && node.visible !== false;
const hex = (n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0');

/** El texto con la caja que le da Figma (`style.textCase`): lo que se lee en el frame. */
function displayed(characters, textCase) {
  const text = characters.trim().replace(/\s+/g, ' ');
  if (textCase === 'UPPER') return text.toUpperCase();
  if (textCase === 'LOWER') return text.toLowerCase();
  if (textCase === 'TITLE') return text.replace(/\p{L}+/gu, (w) => w.charAt(0).toUpperCase() + w.slice(1));
  return text;
}

/**
 * Los textos visibles de un nodo: { text, size, weight, lineHeight, color, box }. `text`, como se ve (con su
 * caja de letra); el color, en #rrggbb, mezclado sobre blanco con su opacidad (la del relleno y la de las capas
 * que lo contienen): la puerta mezcla igual el color calculado del navegador. `box`, la absoluta del texto.
 */
export function visibleTexts(node, out = [], opacity = 1) {
  if (!visible(node) || out.length >= MAX_TEXTS) return out;
  const alpha = opacity * (node.opacity ?? 1);
  if (node.type === 'TEXT' && node.characters?.trim()) {
    const style = node.style ?? {};
    const fill = (node.fills ?? []).find((f) => f?.type === 'SOLID' && f.visible !== false && f.color);
    const a = fill ? alpha * (fill.opacity ?? 1) * (fill.color.a ?? 1) : 0;
    const over = (c) => c * a + (1 - a);
    const b = node.absoluteBoundingBox;
    out.push({
      text: displayed(node.characters, style.textCase),
      size: style.fontSize ?? null,
      weight: style.fontWeight ?? null,
      lineHeight: style.lineHeightPx ? Math.round(style.lineHeightPx * 10) / 10 : null,
      color: fill ? `#${hex(over(fill.color.r))}${hex(over(fill.color.g))}${hex(over(fill.color.b))}` : null,
      box: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null
    });
  }
  for (const child of node.children ?? []) visibleTexts(child, out, alpha);
  return out;
}

const normalize = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Una nota que dice que el texto se corrigió o se tradujo a propósito. */
const DELIBERATE = /corregid|correcci|traduc|translat|correct|renam|renombr/i;

/** Un texto con letras: lo que se lee. Un glifo de una fuente de iconos no lo es. */
const READS = /\p{L}/u;

/**
 * CHK-FIGMA-TEXT: los textos del spec que no están entre los textos de su nodo de Figma, sin distinguir mayúsculas
 * ni espacios: el `title` y el `content` de cada sección (no `custom`) con su nodo, y la `label` de cada acción (de
 * una sección o de una región) que cita su propio nodo y no es solo un icono (su `label` es entonces un nombre
 * accesible, no un texto visible). Suele ser una nota de autoría puesta como contenido (también en un nodo sin texto,
 * como una tira de logos) o una errata corregida sin decirlo. Una `notes` que dice que se corrigió o tradujo lo
 * silencia. `textsOf(fileKey, nodeId)` da los textos del nodo, o null si no se leyeron (entonces no se avisa).
 */
export function figmaTextIssues(model, textsOf) {
  const issues = [];
  const check = (file, where, owner, entries, { iconless = false } = {}) => {
    const ref = parseFigmaUrl(owner.reference?.figma);
    if (!ref.fileKey || !ref.nodeId) return;
    const all = textsOf(ref.fileKey, ref.nodeId);
    if (!all || DELIBERATE.test(owner.notes ?? '')) return;
    const texts = all.filter((t) => READS.test(t));
    // Una acción cuyo nodo no tiene texto que se lea es un botón de icono: su label no está en el frame.
    if (iconless && texts.length === 0) return;
    const joined = texts.map(normalize).join(' ');
    for (const [key, value] of entries) {
      if (typeof value !== 'string' || !value.trim()) continue;
      if (texts.length && joined.includes(normalize(value))) continue;
      const found = texts.length
        ? `(${texts.slice(0, 4).map((t) => `«${t.slice(0, 40)}»`).join(', ')}${texts.length > 4 ? ', …' : ''})`
        : '(el nodo no tiene ningún texto: ¿es un bloque visual? entonces es custom)';
      issues.push({
        id: 'CHK-FIGMA-TEXT',
        file,
        message: `${where}${key} «${value.slice(0, 60)}» no es un texto de su nodo de Figma ${found}. Es lo que se lee en pantalla: cópialo del frame, pasa la nota a description o notes, o anota en notes que es una corrección deliberada.`
      });
    }
  };
  const actions = (file, where, owner) =>
    (owner.actions ?? []).forEach((a, i) => check(file, `${where}actions.${a.id ?? i}.`, a, [['label', a.label]], { iconless: true }));
  for (const layout of [...(model.layouts ?? []), ...model.modules.flatMap((m) => m.layouts ?? [])]) {
    for (const region of layout.data?.regions ?? []) actions(layout.file, `regions.${region.id}.`, region);
  }
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      walkSections(page.data, (section, where) => {
        if (section.type === 'custom') return;
        check(page.file, `${where}.`, section, [['title', section.title], ['content', section.content]]);
        actions(page.file, `${where}.`, section);
      });
    }
  }
  return issues;
}
