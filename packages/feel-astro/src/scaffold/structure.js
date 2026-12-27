// Dónde queda cada pieza del plano en el código: lo leen el visor (lib/plan.js) y la regla `structure` de feel:check
// (accept/structure.gen.json). Sale de los archivos que se escriben, no de otra descripción de ellos.
import { walkSections } from '@feel-system/feel-core';
import { STRUCTURE_PLAN, structurePlan } from '@feel-system/feel-core/gen';
import { customFile, hookName, pageHookFile } from '@feel-system/feel-react/shared';
import { generated, layoutFile, pageFile } from './render.js';

export const contentOf = (files) => new Map(files.map((f) => [f.path, typeof f.content === 'string' ? f.content : '']));

/** Dónde queda una página. Solo cita un hook o un archivo que esté de verdad entre los que se escriben. */
export function pagePlan(page, content) {
  const logic = pageHookFile(page);
  const sections = {};
  walkSections(page.spec, (section, where) => {
    const hook = hookName(section);
    const file = section.type === 'custom' ? customFile(page, section) : null;
    sections[where] = {
      ...(content.get(logic)?.includes(`export function ${hook}(`) ? { hook } : {}),
      ...(file && content.has(file) ? { file } : {})
    };
  });
  return { view: pageFile(page), logic: content.has(logic) ? logic : null, sections };
}

export const structureFile = (model, files) => generated(STRUCTURE_PLAN, `${JSON.stringify(structurePlan(model, contentOf(files), { layoutFile, pagePlan }), null, 2)}\n`);
