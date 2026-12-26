// Dónde queda cada pieza del plano en el código: lo leen el visor (lib/plan.js) y la regla `structure` de feel:check
// (accept/structure.gen.json). Sale de los archivos que se escriben, no de otra descripción de ellos.

import path from 'node:path';
import { walkSections } from '@feel-system/feel-core';
import { STRUCTURE_PLAN } from '@feel-system/feel-core/gen';
import { customFile, logicName } from './pages.js';
import { generated, layoutFile, pageFile, pageLogicFile } from './render.js';

const layoutId = (layout) => `${layout.scope}/${layout.name}`;
export const contentOf = (files) => new Map(files.map((f) => [f.path, typeof f.content === 'string' ? f.content : '']));

/** Dónde queda una página. Solo cita un hook o un archivo que esté de verdad entre los que se escriben. */
export function pagePlan(page, content) {
  const logic = pageLogicFile(page);
  const sections = {};
  walkSections(page.spec, (section, where) => {
    const hook = logicName(section);
    const file = section.type === 'custom' ? customFile(page, section) : null;
    sections[where] = {
      ...(content.get(logic)?.includes(`export function ${hook}(`) ? { hook } : {}),
      ...(file && content.has(file) ? { file } : {})
    };
  });
  return { view: pageFile(page), logic: content.has(logic) ? logic : null, sections };
}

export function structureFile(model, files) {
  const content = contentOf(files);
  const plan = {
    modules: model.modules.map((m) => m.name),
    layouts: model.layouts
      .filter((l) => content.has(layoutFile(l)))
      .map((l) => ({ id: layoutId(l), file: layoutFile(l), regions: l.regions.map((r) => r.id) })),
    pages: model.pages.map((page) => {
      const { view, sections } = pagePlan(page, content);
      const ids = new Map();
      const texts = new Map();
      walkSections(page.spec, (section, where) => {
        ids.set(where, section.id);
        if (section.texts) texts.set(where, { texts: Object.keys(section.texts) });
      });
      return { id: page.id, dir: path.posix.dirname(view), view, sections: Object.entries(sections).map(([where, piece]) => ({ where, id: ids.get(where), ...piece, ...texts.get(where) })) };
    })
  };
  return generated(STRUCTURE_PLAN, `${JSON.stringify(plan, null, 2)}\n`);
}
