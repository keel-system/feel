// Puerta de fidelidad visual: lo que hace falta para medir, sección a sección, que la app se ve como su frame.
//
// La revisión de diseño la hace un agente que compara capturas (I9); esta puerta le da números: con los mocks
// llevando el contenido del frame (`feel contract examples`), la captura de la app y el render del frame se
// pueden comparar por geometría, imágenes y similitud. Aquí, neutral: el render de cada frame, el plan
// (`accept/design-fidelity.gen.json`: anclas, cajas, imágenes, umbrales) y el runner de Playwright, que busca
// cada sección o región en el DOM por su ancla (`data-feel-section` / `data-feel-region`). El generador añade
// el proyecto de Playwright, su script y el archivo de excepciones del agente.
//
// Los frames llegan en `model.designFrames` (lib/design-frames.js, con la API de Figma y caché): sin ellos, el
// plan sale con las páginas sin frame y el runner las salta diciendo por qué.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const FIDELITY_PLAN = 'accept/design-fidelity.gen.json';
export const FIDELITY_TEST = 'accept/design-fidelity.gen.ts';
export const FIDELITY_EXCEPTIONS = 'accept/design-fidelity.exceptions.json';
export const FRAMES_DIR = 'accept/design-frames';

/** Umbrales por defecto: tolerantes a fuentes y a algún píxel, no a una sección que falta o se ve distinta. */
export const FIDELITY_THRESHOLDS = Object.freeze({
  geometry: { ratio: 0.1, px: 24 },
  similarity: 0.6,
  pageSimilarity: 0.55,
  height: 0.15
});

const sessionOf = (page) => (page.access === 'public' ? null : { roles: page.roles.length ? [page.roles[0]] : [], permissions: page.permissions });
const relative = (box, frame) => ({ x: Math.round(box.x - frame.x), y: Math.round(box.y - frame.y), w: Math.round(box.w), h: Math.round(box.h) });

/** Las anclas de una página que su vista debe marcar: secciones de primer nivel y regiones con nodo en el frame. */
export function fidelityAnchors(model, page) {
  const frame = model.designFrames?.frames?.get(page.id);
  if (!frame) return [];
  const anchors = [];
  const layout = model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope);
  const nodeOf = (url) => (typeof url === 'string' ? (url.match(/node-id=([0-9]+-[0-9]+)/)?.[1] ?? null) : null);
  const add = (kind, id, url) => {
    const found = frame.nodes[nodeOf(url)];
    if (found?.box) anchors.push({ kind, id, box: relative(found.box, frame.box), images: found.images ?? null });
  };
  for (const region of layout?.regions ?? []) add('region', region.id, region.reference?.figma);
  for (const section of page.spec.sections ?? []) add('section', section.id, section.reference?.figma);
  return anchors;
}

/**
 * Plan de la puerta, renders de los frames y runner. Sin páginas con frame de Figma no se emite nada. `screens`
 * (screensPlan) da la URL de cada página con sus parámetros resueltos contra los mocks.
 */
export function fidelityFiles(model, { header = '', screens = [] } = {}) {
  const pages = model.pages.filter((page) => /node-id=/.test(page.spec.reference?.figma ?? ''));
  if (pages.length === 0) return [];
  const files = [];
  const entries = pages.map((page) => {
    const frame = model.designFrames?.frames?.get(page.id) ?? null;
    const file = frame ? `${FRAMES_DIR}/${page.module}/${page.name}.png` : null;
    if (frame) files.push({ path: file, content: frame.png });
    return {
      id: page.id,
      url: screens.find((s) => s.id === page.id)?.url ?? page.path,
      signIn: sessionOf(page),
      frame: file,
      width: frame ? Math.round(frame.box.w) : null,
      height: frame ? Math.round(frame.box.h) : null,
      anchors: fidelityAnchors(model, page)
    };
  });
  const plan = { thresholds: FIDELITY_THRESHOLDS, pages: entries };
  files.push({ path: FIDELITY_PLAN, content: `${JSON.stringify(plan, null, 2)}\n` });
  files.push({ path: FIDELITY_TEST, content: `${header}${fs.readFileSync(path.join(here, 'fidelity-runner.ts.txt'), 'utf8')}` });
  return files;
}
