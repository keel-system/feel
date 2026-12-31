// Los textos de un nodo de Figma, como se ven: lo comparten `feel preview --figma` (CHK-FIGMA-TEXT: el texto del
// spec que no está en su nodo) y la puerta de fidelidad (lib/design-frames.js: tipografía de cada texto).

import { walkSections } from './app.js';
import { parseFigmaUrl } from './figma.js';

/** Textos por nodo que se guardan, en orden del árbol: con pocos, la página de detrás se come los del modal que dibuja encima (F124). */
const MAX_TEXTS = 300;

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

/** El color de unos rellenos en #rrggbb, mezclado sobre blanco con su opacidad y la de las capas; null sin sólido. */
export function colorOf(fills, alpha) {
  const fill = (fills ?? []).find((f) => f?.type === 'SOLID' && f.visible !== false && f.color);
  if (!fill) return null;
  const a = alpha * (fill.opacity ?? 1) * (fill.color.a ?? 1);
  const over = (c) => c * a + (1 - a);
  return `#${hex(over(fill.color.r))}${hex(over(fill.color.g))}${hex(over(fill.color.b))}`;
}

/**
 * Los estilos de un texto por tramos ({ size, weight, color, chars }), del que cubre más letras al que menos. El
 * estilo del nodo (`style`) es solo la base: cada letra puede tener el suyo (`characterStyleOverrides` apunta a
 * `styleOverrideTable`), y en una instancia es corriente que ninguna letra se quede con la base.
 */
function runsOf(node, alpha) {
  const base = node.style ?? {};
  const overrides = node.characterStyleOverrides ?? [];
  const table = node.styleOverrideTable ?? {};
  const runs = new Map();
  for (let i = 0; i < node.characters.length; i++) {
    if (!node.characters[i].trim()) continue;
    const over = table[overrides[i]] ?? {};
    const style = {
      size: over.fontSize ?? base.fontSize ?? null,
      weight: over.fontWeight ?? base.fontWeight ?? null,
      color: colorOf(over.fills ?? node.fills, alpha)
    };
    const key = `${style.size}|${style.weight}|${style.color}`;
    const run = runs.get(key) ?? { ...style, chars: 0 };
    run.chars++;
    runs.set(key, run);
  }
  return [...runs.values()].sort((a, b) => b.chars - a.chars);
}

/**
 * De línea a línea, si cada una es un párrafo con espacio entre ellos ({ pitch }): lineHeight no lo cuenta y lo dibujado
 * va más suelto. Con un párrafo que parte en varias líneas no hay un solo paso, y no se dice.
 */
function pitchOf(node, style) {
  const [space, line, height] = [style.paragraphSpacing ?? 0, style.lineHeightPx ?? 0, node.absoluteBoundingBox?.height ?? 0];
  const breaks = node.characters.trim().split('\n').length - 1;
  if (!space || !line || !breaks || Math.abs(height - line * (breaks + 1) - space * breaks) > 2) return {};
  return { pitch: Math.round((line + space) * 10) / 10 };
}

/**
 * Los textos visibles de un nodo: { text, size, weight, family?, lineHeight, pitch?, color, box, runs? }. `text`, como se ve (con su
 * caja de letra); el color, en #rrggbb, mezclado sobre blanco con su opacidad (la del relleno y la de las capas
 * que lo contienen): la puerta mezcla igual el color calculado del navegador. `box`, la absoluta del texto. Con
 * estilos por tramos, size, weight y color son los del tramo más largo y `runs` los da todos ({ size, weight,
 * color, chars }): el navegador da el estilo del elemento que lo contiene, que puede ser el de cualquiera.
 */
export function visibleTexts(node, out = [], opacity = 1, trail = null) {
  if (!visible(node) || out.length >= MAX_TEXTS) return out;
  const alpha = opacity * (node.opacity ?? 1);
  if (node.type === 'TEXT' && node.characters?.trim()) {
    const style = node.style ?? {};
    const runs = runsOf(node, alpha);
    const main = runs[0];
    const b = node.absoluteBoundingBox;
    out.push({
      text: displayed(node.characters, style.textCase),
      size: main.size,
      weight: main.weight,
      ...(style.fontFamily ? { family: style.fontFamily } : {}),
      lineHeight: style.lineHeightPx ? Math.round(style.lineHeightPx * 10) / 10 : null,
      ...pitchOf(node, style),
      color: main.color,
      // A qué lado se pega el texto en su caja, que puede ser más ancha que él: ese borde es el que se compara.
      align: { CENTER: 'center', RIGHT: 'right' }[style.textAlignHorizontal] ?? 'left',
      box: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null,
      ...(runs.length > 1 ? { runs: runs.map(({ size, weight, color, chars }) => ({ size, weight, color, chars })) } : {}),
      // Con `trail` (el camino del nodo raíz: ''), dónde está en el árbol: «0.2.1» es el hijo 1 del hijo 2 del hijo 0.
      ...(trail === null ? {} : { path: trail })
    });
  }
  for (const [i, child] of (node.children ?? []).entries()) visibleTexts(child, out, alpha, trail === null ? null : trail === '' ? String(i) : `${trail}.${i}`);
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
