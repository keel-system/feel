// Demandas de datos (`needs`): lo que una sección o una acción necesita del backend cuando
// ningún contrato de contracts/ lo ofrece todavía. Son la entrada que feel le devuelve al
// backend (a /keel-design si es keel) en specs/<app>/API-NEEDS.md.

import { sectionActions, walkSections } from './app.js';

// Las secciones que capturan datos los ESCRIBEN; el resto los LEE.
const WRITES = new Set(['form']);

/**
 * Todas las demandas de una app, en orden de módulo y página:
 * [{ service, module, page, where, sectionType, access, description, input, output, notes, figma }]
 */
export function collectNeeds(model) {
  const needs = [];
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!page.data) continue;
      const base = { module: module.name, page: page.name, file: page.file };
      walkSections(page.data, (section, where) => {
        const figma = section.reference?.figma ?? page.data.reference?.figma ?? null;
        if (section.needs) {
          needs.push({
            ...base,
            ...section.needs,
            where,
            sectionType: section.type,
            access: WRITES.has(section.type) ? 'write' : 'read',
            figma
          });
        }
        for (const { action, list } of sectionActions(section)) {
          if (!action.needs) continue;
          needs.push({
            ...base,
            ...action.needs,
            where: `${where}.${list}.${action.id ?? action.label}`,
            sectionType: 'action',
            access: 'write',
            figma
          });
        }
      });
    }
  }
  return needs;
}

/** Agrupa por servicio; las demandas sin servicio van al final bajo null. */
export function groupByService(needs) {
  const groups = new Map();
  for (const need of needs) {
    const key = need.service ?? null;
    groups.set(key, [...(groups.get(key) ?? []), need]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a === null) - (b === null) || String(a).localeCompare(String(b)));
}
