// Cobertura del diseño: qué frames de Figma ya tienen dueño en el spec. Cuando el diseño llega por entregas,
// la sesión siguiente de /feel-design parte de aquí para inventariar solo lo nuevo (feel describe --frames).

import { sectionActions, walkSections } from './app.js';
import { parseFigmaUrl } from './figma.js';

/**
 * Los frames y nodos de Figma que cita el spec, agrupados por archivo:
 * Map<fileKey, [{ nodeId, kind, ref }]>. kind es page, layout, region, modal, section, action o excluded;
 * ref, quién lo cita (catalog/product-list, layout main, …) o, en los descartados, el motivo.
 */
export function coveredFrames(model) {
  const byFile = new Map();
  const add = (url, kind, ref) => {
    const { fileKey, nodeId } = parseFigmaUrl(url);
    if (!fileKey || !nodeId) return;
    const list = byFile.get(fileKey) ?? byFile.set(fileKey, []).get(fileKey);
    list.push({ nodeId, kind, ref });
  };

  for (const layout of [...model.layouts, ...model.modules.flatMap((m) => m.layouts)]) {
    const data = layout.data;
    if (!data) continue;
    const name = layout.scope === 'app' ? layout.name : `${layout.scope}/${layout.name}`;
    add(data.reference?.figma, 'layout', name);
    for (const region of data.regions ?? []) add(region.reference?.figma, 'region', `${name} · ${region.id}`);
  }
  for (const module of model.modules) {
    for (const page of module.pages) {
      const data = page.data;
      if (!data) continue;
      const ref = `${module.name}/${page.name}`;
      add(data.reference?.figma, 'page', ref);
      for (const modal of data.modals ?? []) add(modal.reference?.figma, 'modal', `${ref} · ${modal.id}`);
      walkSections(data, (section) => {
        add(section.reference?.figma, 'section', `${ref} · ${section.id}`);
        for (const { action } of sectionActions(section)) add(action.reference?.figma, 'action', `${ref} · ${section.id} · ${action.label}`);
      });
    }
  }
  for (const excluded of model.manifest.data?.design?.excluded ?? []) add(excluded.figma, 'excluded', excluded.reason);
  return byFile;
}

/** Los archivos de Figma de la app: el principal (design.figma) y los de las entregas (design.files). */
export function designFiles(app) {
  const files = [];
  const main = parseFigmaUrl(app?.design?.figma);
  if (main.fileKey) files.push({ fileKey: main.fileKey, figma: app.design.figma, scope: 'principal' });
  for (const file of app?.design?.files ?? []) {
    const { fileKey } = parseFigmaUrl(file.figma);
    if (fileKey) files.push({ fileKey, figma: file.figma, scope: file.scope ?? null });
  }
  return files;
}
