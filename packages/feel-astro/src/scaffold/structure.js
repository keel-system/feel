// Dónde queda cada pieza del plano en el código: lo lee el visor (lib/plan.js). Sale de los archivos que se escriben.
import { walkSections } from '@feel-system/feel-core';
import { customFile, hookName, pageHookFile } from '@feel-system/feel-react/shared';
import { pageFile } from './render.js';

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
