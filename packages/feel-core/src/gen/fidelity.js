// Puerta de fidelidad visual: lo que hace falta para medir, sección a sección, que la app se ve como su frame.
//
// La revisión de diseño la hace un agente que compara capturas (I9); esta puerta le da números: con los mocks
// llevando el contenido del frame (`feel contract examples`), la captura de la app y el render del frame se
// pueden comparar por geometría, imágenes, similitud y tipografía. Aquí, neutral: el render de cada nodo, el
// plan (`accept/design-fidelity.gen.json`: páginas, modales y pestañas, con sus anclas, cajas, imágenes, textos y
// umbrales) y el runner de Playwright, que busca cada sección o región en el DOM por su ancla
// (`data-feel-section` / `data-feel-region`) y cada modal por su diálogo. El generador añade el proyecto de
// Playwright, su script y el archivo de excepciones del agente.
//
// Los nodos llegan en `model.designFrames` (lib/design-frames.js, con la API de Figma y caché): sin ellos, el
// plan sale con las páginas sin frame y el runner las salta diciendo por qué. Los umbrales son del diseñador
// (`fidelity` de app.feel.yaml: un nivel y, si hace falta, valores sueltos): el agente no los puede relajar.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawnStates } from '../lib/design-states.js';
import { parseFigmaUrl } from '../lib/figma.js';
import { featuresStorageKey } from './features.js';
import { storedLists } from './stored.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const FIDELITY_PLAN = 'accept/design-fidelity.gen.json';
export const FIDELITY_TEST = 'accept/design-fidelity.gen.ts';
export const FIDELITY_EXCEPTIONS = 'accept/design-fidelity.exceptions.json';
export const FRAMES_DIR = 'accept/design-frames';

/** Lo que la puerta mide, y por tanto lo que admite una excepción. Va en el plan: `feel:check` lo lee de ahí (F54). */
export const FIDELITY_METRICS = Object.freeze(['present', 'filled', 'dark', 'order', 'geometry', 'images', 'similarity', 'background', 'typography', 'spacing', 'lines', 'icons', 'height', 'overflow', 'font', 'disabled', 'chosen', 'closing', 'keyboard']);

/**
 * Niveles de exigencia. `default` tolera fuentes, antialiasing y algún píxel, no una sección que falta o se ve
 * distinta (calibrado en ecomerce); `strict`, para un diseño cerrado; `loose`, para uno aún en borrador. `widths`:
 * anchos a los que la página no debe desbordarse (sin compararla con el frame, que suele ser de escritorio).
 * `weight`: por defecto, el peso del diseño (un 500 dibujado en 400 falla); 50 deja pasar los raros de Figma (410).
 */
export const FIDELITY_LEVELS = Object.freeze({
  loose: {
    geometry: { ratio: 0.15, px: 32 },
    similarity: 0.5,
    pageSimilarity: 0.45,
    height: 0.25,
    typography: { size: { ratio: 0.15, px: 2 }, weight: 200, color: 0.2 },
    spacing: { edge: 24, gap: 16 },
    widths: [1280, 1024, 768, 390]
  },
  default: {
    geometry: { ratio: 0.1, px: 24 },
    similarity: 0.6,
    pageSimilarity: 0.55,
    height: 0.15,
    typography: { size: { ratio: 0.1, px: 1 }, weight: 50, color: 0.12 },
    spacing: { edge: 10, gap: 10 },
    widths: [1280, 1024, 768, 390]
  },
  strict: {
    geometry: { ratio: 0.05, px: 12 },
    similarity: 0.75,
    pageSimilarity: 0.7,
    height: 0.08,
    typography: { size: { ratio: 0.05, px: 1 }, weight: 0, color: 0.06 },
    spacing: { edge: 5, gap: 5 },
    widths: [1280, 1024, 768, 390]
  }
});

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (base, over) =>
  Object.fromEntries(Object.entries(base).map(([k, v]) => [k, isObject(v) ? merge(v, isObject(over?.[k]) ? over[k] : {}) : (over?.[k] ?? v)]));

/** Umbrales de una app: los de su nivel (`fidelity.level`, por defecto `default`) con lo que declare encima. */
export function fidelityThresholds(declared = null) {
  const level = FIDELITY_LEVELS[declared?.level] ? declared.level : 'default';
  const { level: _, ...overrides } = declared ?? {};
  return { level, ...merge(FIDELITY_LEVELS[level], overrides) };
}

const sessionOf = (page) => (page.access === 'public' ? null : { roles: page.roles.length ? [page.roles[0]] : [], permissions: page.permissions });
const relative = (box, origin) => ({ x: Math.round(box.x - origin.x), y: Math.round(box.y - origin.y), w: Math.round(box.w), h: Math.round(box.h) });
// Como los lee lib/design-frames.js (la clave de cada nodo): un nodo de instancia (`I12286-177220%3B7701-147080`)
// también, descodificado (`I12286-177220;7701-147080`).
const fileKeyOf = (url) => parseFigmaUrl(url).fileKey;
const nodeIdOf = (url) => parseFigmaUrl(url).nodeId;

/** Lo que la puerta sabe de un nodo citado por `url`, o null. */
export function nodeOf(model, url) {
  const key = fileKeyOf(url) && nodeIdOf(url) ? `${fileKeyOf(url)}/${nodeIdOf(url)}` : null;
  return key ? (model.designFrames?.nodes?.get(key) ?? null) : null;
}

const anchorOf = (kind, id, node, origin) => ({ kind, id, box: relative(node.box, origin), images: node.images ?? null, texts: node.texts ?? [], ...linesIn(node) });

/** Las líneas y los iconos de un nodo, si los tiene. */
const linesIn = (node) => ({ ...(node?.lines?.length ? { lines: node.lines } : {}), ...(node?.icons?.length ? { icons: node.icons } : {}), ...(node?.photos?.length ? { photos: node.photos } : {}) });

const holds = (frame, box) => {
  const [x, y] = [box.x + box.w / 2, box.y + box.h / 2];
  return x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h;
};

/**
 * Las hermanas de una sección cuyo nodo (el suyo o el de uno de sus estados) está dentro del de ella (F121): el
 * recuadro de Figma es un panel que las tiene a las dos, y la puerta lo compara con lo que en la app las contiene.
 */
function heldSections(model, sections, section, url, urlOf, stateUrl = (state) => state.figma) {
  const outer = nodeOf(model, url)?.box;
  if (!outer) return {};
  const inside = (other) => {
    const box = fileKeyOf(other) === fileKeyOf(url) ? nodeOf(model, other)?.box : null;
    return Boolean(box) && box.w * box.h < outer.w * outer.h && box.x >= outer.x - 1 && box.y >= outer.y - 1 && box.x + box.w <= outer.x + outer.w + 1 && box.y + box.h <= outer.y + outer.h + 1;
  };
  const held = (sections ?? [])
    .filter((other) => other !== section && [urlOf(other.reference), ...drawnStates(other).filter((s) => s.part !== 'popup').map(stateUrl)].some((u) => u && inside(u)))
    .map((other) => other.id);
  return held.length ? { holds: held } : {};
}

/**
 * La caja de una región dentro del frame de una página. Un layout cita sus regiones en un solo frame, y las demás
 * páginas dibujan las suyas en el propio: la región se sitúa como está en el frame que la contiene (`owners`), a la
 * misma distancia del borde vertical más cercano (un pie va abajo aunque la página mida otra cosa) o de los dos si
 * ocupa casi todo el alto (una barra lateral). null si ningún frame de ese ancho la contiene: no hay con qué situarla.
 */
function regionBox(box, frame, owners) {
  if (holds(frame, box)) return relative(box, frame);
  const owner = owners.find((o) => Math.round(o.w) === Math.round(frame.w) && holds(o, box));
  if (!owner) return null;
  const at = relative(box, owner);
  const [height, own] = [Math.round(frame.h), Math.round(owner.h)];
  const below = own - at.y - at.h;
  if (at.h > own / 2) return { ...at, h: Math.max(1, height - at.y - below) };
  return below < at.y ? { ...at, y: height - below - at.h } : at;
}

const plain = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Las anclas de una página que su vista debe marcar: secciones de primer nivel y regiones con nodo en el frame. */
export function fidelityAnchors(model, page, urlOf = (reference) => reference?.figma) {
  const own = urlOf(page.spec.reference);
  const frame = nodeOf(model, own);
  if (!frame?.png) return [];
  const anchors = [];
  const layout = model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope);
  const owners = [layout, ...model.pages.map((p) => p.spec)].map((piece) => nodeOf(model, urlOf(piece?.reference))?.box).filter(Boolean);
  const add = (kind, id, url) => {
    const node = nodeOf(model, url);
    if (!node?.box || nodeIdOf(url) === nodeIdOf(own)) return;
    const anchor = anchorOf(kind, id, node, frame.box);
    const box = kind === 'region' ? regionBox(node.box, frame.box, owners) : anchor.box;
    if (box) anchors.push({ ...anchor, box });
  };
  for (const region of layout?.regions ?? []) add('region', region.id, urlOf(region.reference));
  // El nodo de una región que lleva dentro a otra sin nodo propio (la cabecera, con su menú): se compara con las dos (F153).
  for (const anchor of anchors) {
    const has = new Set(anchor.texts.map((text) => plain(text.text)));
    const inside = (layout?.regions ?? []).filter((region) => {
      const labels = (region.actions ?? []).map((action) => plain(action.label));
      return region.id !== anchor.id && !nodeOf(model, urlOf(region.reference)) && labels.length > 1 && labels.every((label) => has.has(label));
    });
    if (inside.length) anchor.holdsRegions = inside.map((region) => region.id);
  }
  for (const section of page.spec.sections ?? []) add('section', section.id, urlOf(section.reference));
  for (const anchor of anchors.filter((a) => a.kind === 'section')) {
    const section = page.spec.sections.find((s) => s.id === anchor.id);
    Object.assign(anchor, heldSections(model, page.spec.sections, section, urlOf(section.reference), urlOf));
    // Una hermana sin nodo puede estar dibujada dentro del de esta (F155): en la app se sabe por sus textos.
    const bare = page.spec.sections.filter((other) => other !== section && !nodeOf(model, urlOf(other.reference))).map((other) => other.id);
    if (bare.length) anchor.bare = bare;
    // Un hero dibujado desde el borde de la página lleva la cabecera dentro (F143): se compara con los dos juntos.
    const regions = anchors.filter((a) => a.kind === 'region' && a.box.w * a.box.h < anchor.box.w * anchor.box.h && holds(anchor.box, a.box) && holds(anchor.box, { x: a.box.x + a.box.w, y: a.box.y + a.box.h, w: 0, h: 0 }));
    if (regions.length) anchor.holdsRegions = regions.map((a) => a.id);
  }
  return anchors;
}

/** El nodo de una pieza a otro ancho (`reference.variants`, DSL 0.3), o undefined. */
const variantUrl = (width) => (reference) => (reference?.variants ?? []).find((v) => v.width === width)?.figma;

/** Las cabeceras del layout de una página: en una ventana estrecha se pliegan, no crecen. */
function headersOf(model, page) {
  const layout = model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope);
  const headers = (layout?.regions ?? []).filter((r) => r.type === 'header').map((r) => r.id);
  // El ancho justo en que se despliega lo plegado: ahí es donde la cabecera va más justa.
  const folds = [...new Set((layout?.regions ?? []).flatMap((r) => r.collapse?.below ?? []))].sort((a, b) => b - a);
  return { ...(layout ? { layout: `${layout.scope}/${layout.name}` } : {}), ...(headers.length ? { headers } : {}), ...(folds.length ? { folds } : {}) };
}

/** Las familias que dibuja un frame, tengan o no nodo propio sus secciones, y con qué pesos; nada si lo guardado no las trae. */
function fontsOf(frame) {
  const fonts = [...new Set((frame?.texts ?? []).flatMap((text) => text.family ?? []))].sort();
  if (!fonts.length) return {};
  const weightsOf = (family) => [...new Set(frame.texts.filter((text) => text.family === family).flatMap((text) => text.weight ?? []))].sort((a, b) => a - b);
  return { fonts, fontWeights: Object.fromEntries(fonts.map((family) => [family, weightsOf(family)])) };
}

/** Los textos del frame que no caen en ninguna de sus anclas: los de una sección sin nodo propio también se miden. */
function looseTexts(frame, anchors) {
  const texts = (frame?.texts ?? []).filter((text) => text.box && !anchors.some((anchor) => holds(anchor.box, text.box)));
  const lines = (frame?.lines ?? []).filter((line) => !anchors.some((anchor) => holds(anchor.box, line)));
  const icons = (frame?.icons ?? []).filter((icon) => !anchors.some((anchor) => holds(anchor.box, icon)));
  const photos = (frame?.photos ?? []).filter((photo) => !anchors.some((anchor) => holds(anchor.box, photo)));
  return { ...(texts.length ? { texts } : {}), ...(photos.length ? { photos } : {}), ...(lines.length ? { lines } : {}), ...(icons.length ? { icons } : {}) };
}

/** El render de un nodo como archivo del proyecto, una sola vez aunque lo citen dos estados. */
function frameFile(files, file, node) {
  if (!files.some((f) => f.path === file)) files.push({ path: file, content: node.png });
  return file;
}

/**
 * Los estados de una página que se miden aparte: cada modal con nodo propio (abierto como lo abre la aceptación)
 * y cada sección de una pestaña con nodo propio (con su pestaña activa), comparada con su propio render.
 */
function pageStates(model, page, screens, files, { urlOf = (reference) => reference?.figma, suffix = '', width = null } = {}) {
  const states = [];
  const stateUrl = (state) => (width === null ? state.figma : (state.variants ?? []).find((v) => v.width === width)?.figma);
  const base = `${FRAMES_DIR}/${page.module}/${page.name}`;
  for (const modal of page.spec.modals ?? []) {
    const node = nodeOf(model, urlOf(modal.reference));
    const screen = screens.find((s) => s.id === `${page.id}#${modal.id}`);
    if (!node?.png || !screen?.open) continue;
    const anchors = (modal.sections ?? [])
      .map((section) => ({ section, inner: nodeOf(model, urlOf(section.reference)) }))
      .filter(({ section, inner }) => inner?.box && nodeIdOf(urlOf(section.reference)) !== nodeIdOf(urlOf(modal.reference)))
      .map(({ section, inner }) => anchorOf('section', section.id, inner, node.box));
    states.push({
      kind: 'modal',
      id: modal.id,
      // Con la acción que lo abre o, si no lo abre ninguna, por su dirección.
      ...(screen.open.goto ? { goto: screen.open.goto } : { press: screen.open.press }),
      dialog: screen.open.dialog,
      frame: frameFile(files, `${base}--${modal.id}${suffix}.png`, node),
      width: Math.round(node.box.w),
      height: Math.round(node.box.h),
      images: node.images ?? null,
      texts: node.texts ?? [],
      ...linesIn(node),
      anchors
    });
  }
  const walk = (sections) => {
    for (const section of sections ?? []) {
      for (const tab of section.tabs ?? []) {
        for (const inner of tab.sections ?? []) {
          const node = nodeOf(model, urlOf(inner.reference));
          if (!node?.png) continue;
          states.push({
            kind: 'tab',
            id: `${section.id}/${tab.id}/${inner.id}`,
            tab: tab.label,
            frame: frameFile(files, `${base}--${section.id}-${tab.id}-${inner.id}${suffix}.png`, node),
            anchors: [{ kind: 'section', id: inner.id, box: { x: 0, y: 0, w: Math.round(node.box.w), h: Math.round(node.box.h) }, images: node.images ?? null, texts: node.texts ?? [], ...linesIn(node), ...heldSections(model, tab.sections, inner, urlOf(inner.reference), urlOf, stateUrl) }]
          });
        }
        walk(tab.sections);
      }
    }
  };
  // Las secciones de las pestañas, con su pestaña activa: a otro ancho, solo las que declaran su nodo a ese ancho.
  walk(page.spec.sections);
  // reference.states (DSL 0.3): un estado de una sección que el diseño dibuja aparte (el menú abierto, tres elegidos).
  // Se llega con sus pasos y se compara con su nodo: la sección en ese estado o, con `part: popup`, lo que abren.
  const drawn = (section, { tab = null, modal = null, among = [] } = {}) => {
    for (const state of drawnStates(section)) {
      // A otro ancho, el nodo del estado a ese ancho (`variants` del estado): sin él, allí no se mide.
      const node = nodeOf(model, stateUrl(state));
      if (!node?.png) continue;
      const id = `${section.id}@${state.id}`;
      states.push({
        kind: 'state',
        id,
        ...(tab ? { tab } : {}),
        ...(modal ? { modal } : {}),
        steps: state.when,
        ...(state.part ? { part: state.part } : {}),
        frame: frameFile(files, `${base}--${section.id}--${state.id}${suffix}.png`, node),
        anchors: [
          {
            kind: 'section',
            id,
            selector: state.part === 'popup' ? `[data-feel-state="${id}"]` : `[data-feel-section="${section.id}"]`,
            box: { x: 0, y: 0, w: Math.round(node.box.w), h: Math.round(node.box.h) },
            images: node.images ?? null,
            texts: node.texts ?? [],
            ...linesIn(node),
            ...(state.part === 'popup' ? {} : heldSections(model, among, section, stateUrl(state), urlOf, stateUrl))
          }
        ]
      });
    }
  };
  const drawnIn = (sections, tab = null) => {
    for (const section of sections ?? []) {
      drawn(section, { tab, among: sections });
      for (const inner of section.tabs ?? []) drawnIn(inner.sections, inner.label);
    }
  };
  {
    drawnIn(page.spec.sections);
    for (const modal of page.spec.modals ?? []) {
      const open = screens.find((s) => s.id === `${page.id}#${modal.id}`)?.open;
      if (open) for (const section of modal.sections ?? []) drawn(section, { among: modal.sections, modal: { ...(open.goto ? { goto: open.goto } : { press: open.press }), dialog: open.dialog } });
    }
  }
  return states;
}

/**
 * Plan de la puerta, renders de los nodos y runner. Sin páginas con frame de Figma no se emite nada. `screens`
 * (screensPlan) da la URL de cada página con sus parámetros resueltos contra los mocks y cómo se abre cada modal. `served`
 * ({ origin }): el servidor de la app decide las flags en cada petición, así que van en una cookie.
 */
export function fidelityFiles(model, { header = '', screens = [], served = null } = {}) {
  // Una página sin frame (un boceto, una imagen) no se compara, pero tampoco se desborda: entra en el plan sin él.
  const pages = model.pages;
  if (!pages.some((page) => nodeIdOf(page.spec.reference?.figma))) return [];
  const files = [];
  // reference.variants: la página a cada otro ancho que el diseño dibuja, contra su propio frame.
  const variantsOf = (page) => {
    const variants = (page.spec.reference?.variants ?? [])
      .map(({ width }) => {
        const urlOf = variantUrl(width);
        const node = nodeOf(model, urlOf(page.spec.reference));
        if (!node?.png) return null;
        const suffix = `@${width}`;
        return {
          variant: width,
          frame: frameFile(files, `${FRAMES_DIR}/${page.module}/${page.name}${suffix}.png`, node),
          width: Math.round(node.box.w),
          height: Math.round(node.box.h),
          anchors: fidelityAnchors(model, page, urlOf),
          ...looseTexts(node, fidelityAnchors(model, page, urlOf)),
          states: pageStates(model, page, screens, files, { urlOf, suffix, width })
        };
      })
      .filter(Boolean);
    return variants.length ? { variants } : {};
  };
  const entries = pages.map((page) => {
    const frame = nodeOf(model, page.spec.reference?.figma);
    const file = frame?.png ? frameFile(files, `${FRAMES_DIR}/${page.module}/${page.name}.png`, frame) : null;
    return {
      id: page.id,
      url: screens.find((s) => s.id === page.id)?.url ?? page.path,
      signIn: sessionOf(page),
      // Las flags con las que existe la página (como en la aceptación), o null.
      features: (() => {
        const ids = screens.find((s) => s.id === page.id)?.features;
        return ids ? { key: featuresStorageKey(model.name), ids } : null;
      })(),
      ...storedLists(model, page),
      frame: file,
      width: file ? Math.round(frame.box.w) : null,
      height: file ? Math.round(frame.box.h) : null,
      ...fontsOf(frame),
      ...headersOf(model, page),
      anchors: fidelityAnchors(model, page),
      ...(file ? looseTexts(frame, fidelityAnchors(model, page)) : {}),
      states: pageStates(model, page, screens, files),
      ...variantsOf(page)
    };
  });
  const plan = { thresholds: fidelityThresholds(model.fidelity), metrics: FIDELITY_METRICS, ...(model.theme?.dark ? { dark: true } : {}), pages: entries };
  files.push({ path: FIDELITY_PLAN, content: `${JSON.stringify(plan, null, 2)}\n` });
  files.push({ path: FIDELITY_TEST, content: `${header}${runner(served)}` });
  return files;
}

const STORED_FLAGS = 'await page.addInitScript(({ key, ids }) => localStorage.setItem(key, JSON.stringify(ids)), entry.features);';

function runner(served) {
  const text = fs.readFileSync(path.join(here, 'fidelity-runner.ts.txt'), 'utf8');
  if (!served) return text;
  if (!text.includes(STORED_FLAGS)) throw new Error('fidelity-runner.ts.txt ya no guarda las flags como espera una app servida');
  return text.replace(STORED_FLAGS, `await page.context().addCookies([{ name: entry.features.key, value: entry.features.ids.join('.'), url: '${served.origin}' }]);`);
}

/** El render del frame de una página como imagen de referencia para el revisor, o null. */
export function frameImageOf(model, page) {
  const frame = nodeOf(model, page?.spec?.reference?.figma);
  return frame?.png ? `${FRAMES_DIR}/${page.module}/${page.name}.png` : null;
}
