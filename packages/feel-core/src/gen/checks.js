// Lo que se comprobará de la app una vez generada, dicho antes de generarla (el visor lo enseña con el plan de cada
// generador): qué medirá la puerta de fidelidad de cada página y a qué anchos, y qué casos de aceptación salen de su
// spec. Sale de los MISMOS archivos que escribe `build` (el plan de la puerta y los tests de aceptación), no de otra
// descripción de ellos.

import { drawnStates } from '../lib/design-states.js';
import { acceptancePlan } from './acceptance.js';
import { FIDELITY_PLAN } from './fidelity.js';

const contentOf = (files, file) => {
  const content = files.find((f) => f.path === file)?.content;
  return typeof content === 'string' ? content : content ? String(content) : null;
};

/**
 * La cobertura de la puerta en una página: los anchos a los que la página tiene frame y, por pieza con su ancla
 * (región, sección, modal, estado dibujado), a cuáles se mide. `declared`: el spec le cita un nodo. Una pieza
 * declarada que no se mide a ningún ancho es un nodo que no llegó de Figma o que queda fuera del frame.
 */
function coverageOf(model, page, entry) {
  if (!entry?.frame) {
    return { frame: false, widths: [], pieces: [], reason: page.spec.reference?.figma ? 'Su frame no está descargado (FIGMA_TOKEN, o repite el plan con --figma).' : 'El spec no le cita un frame de Figma (reference.figma).' };
  }
  const views = [{ width: entry.width, variant: null, anchors: entry.anchors ?? [], states: entry.states ?? [] }, ...(entry.variants ?? []).map((v) => ({ width: v.width, variant: v.variant, anchors: v.anchors ?? [], states: v.states ?? [] }))];
  const layout = model.layouts.find((l) => page.layout && l.name === page.layout.name && l.scope === page.layout.scope);
  const pieces = [];
  const add = (kind, id, label, declared, measuredIn) => pieces.push({ kind, id, label, declared: Boolean(declared), widths: views.filter(measuredIn).map((v) => v.width) });
  const anchored = (kind, id) => (view) => view.anchors.some((a) => a.kind === kind && a.id === id);
  for (const region of layout?.regions ?? []) if (region.type !== 'outlet') add('region', region.id, `región ${region.id}`, region.reference?.figma, anchored('region', region.id));
  const walk = (sections, { tab = null, modal = null } = {}) => {
    for (const section of sections ?? []) {
      const inTab = (view) => view.states.some((s) => s.kind === 'tab' && s.id.endsWith(`/${section.id}`));
      const inModal = (view) => view.states.some((s) => s.kind === 'modal' && s.id === modal && s.anchors.some((a) => a.id === section.id));
      add('section', section.id, `sección ${section.id}${tab ? ` (pestaña ${tab})` : ''}${modal ? ` (modal ${modal})` : ''}`, section.reference?.figma, modal ? inModal : tab ? (view) => inTab(view) || anchored('section', section.id)(view) : anchored('section', section.id));
      for (const state of drawnStates(section)) {
        const id = `${section.id}@${state.id}`;
        add('state', id, `${state.id === 'unsaved' ? 'salir con cambios' : `estado ${state.id}`} · ${section.id}`, true, (view) => view.states.some((s) => s.kind === 'state' && s.id === id));
      }
      for (const inner of section.tabs ?? []) walk(inner.sections, { tab: inner.label ?? inner.id, modal });
    }
  };
  walk(page.spec.sections);
  for (const modal of page.spec.modals ?? []) {
    add('modal', modal.id, `modal ${modal.id}`, modal.reference?.figma, (view) => view.states.some((s) => s.kind === 'modal' && s.id === modal.id));
    walk(modal.sections, { modal: modal.id });
  }
  return { frame: true, widths: views.map((v) => v.width), pieces };
}

/** Los casos de aceptación de cada página, como los nombra su test. */
function acceptanceOf(files) {
  const byPage = {};
  for (const file of files) {
    if (!/\.accept\.gen\.ts$/.test(file.path) || typeof file.content !== 'string') continue;
    const page = /test\.describe\((["'`])(.+?)\1/.exec(file.content)?.[2];
    if (!page) continue;
    byPage[page] = [...file.content.matchAll(/^\s*test(\.fixme|\.skip)?\((["'`])(.+?)\2,/gm)].map((m) => ({ title: m[3].replace(/\\(["'`])/g, '$1'), ...(m[1] ? { pending: true } : {}) }));
  }
  return byPage;
}

/**
 * `checks` del plan de un generador: `{ fidelity: { <página>: cobertura }, acceptance: { <página>: [casos] },
 * uncovered: { <página>: [{ what, why }] } }`. `uncovered`: lo que el spec declara y se queda sin caso, del mismo
 * plan del que se emiten los tests.
 */
export function checksPlan(model, files, { fidelity = true } = {}) {
  const text = contentOf(files, FIDELITY_PLAN);
  const gate = text ? JSON.parse(text) : null;
  return {
    // `fidelity: false`: el generador no tiene puerta de fidelidad (una app móvil no se compara con el frame).
    fidelity: fidelity ? Object.fromEntries(model.pages.map((page) => [page.id, coverageOf(model, page, gate?.pages.find((e) => e.id === page.id) ?? null)])) : null,
    thresholds: gate?.thresholds ?? null,
    acceptance: acceptanceOf(files),
    uncovered: Object.fromEntries(acceptancePlan(model).filter((plan) => plan.gaps.length).map((plan) => [plan.page, plan.gaps]))
  };
}
