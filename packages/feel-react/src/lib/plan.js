// El plan del proyecto React para el visor (feel-core, lib/plans.js): qué archivos se escriben, de quién son, dónde
// queda cada página y qué deja el generador sin resolver. Sale de los MISMOS archivos que escribe `build`
// (`scaffoldApp`), no de otra descripción de ellos: lo que el visor enseña es lo que se genera.

import path from 'node:path';
import { designFingerprint, walkSections } from '@feel-system/feel-core';
import { GENERATOR, packageVersion, projectDirFor } from './assets.js';
import { byPlace, todosOf } from './todos.js';
import { workUnits } from '../scaffold/agent.js';
import { customFile, hookName, pageHookFile } from '../scaffold/pages.js';
import { layoutFile, pageFile } from '../scaffold/render.js';
import { stateStoreFile } from '../scaffold/state.js';

const layoutId = (layout) => `${layout.scope}/${layout.name}`;
const stateId = (state) => `${state.module ?? 'app'}/${state.id}`;

/** Dónde queda una página. Solo cita un hook o un archivo que esté de verdad entre los que se escriben. */
function pagePlan(page, content) {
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

/** El plan de los archivos de `scaffoldApp(model)`, listo para `writePlan`. */
export function projectPlan(model, files, { workspace, stack }) {
  const content = new Map(files.map((f) => [f.path, typeof f.content === 'string' ? f.content : '']));
  return {
    generator: GENERATOR,
    generatorVersion: packageVersion(),
    app: model.name,
    design: designFingerprint({ root: workspace, appDir: model.dir, services: model.services }),
    project: path.relative(workspace, projectDirFor(workspace, model.name)).split(path.sep).join('/'),
    stack,
    files: files.map(({ path: file, owner }) => ({ path: file, owner })).sort((a, b) => a.path.localeCompare(b.path)),
    pages: Object.fromEntries(model.pages.map((page) => [page.id, pagePlan(page, content)])),
    layouts: Object.fromEntries(model.layouts.map((l) => [layoutId(l), layoutFile(l)])),
    state: Object.fromEntries(model.state.map((s) => [stateId(s), stateStoreFile(s)])),
    units: workUnits(model).map((u) => ({ id: u.id, layouts: u.layouts.map(layoutId), pages: u.pages.map((p) => p.id) })),
    todos: files
      .filter((f) => f.path.startsWith('src/') && typeof f.content === 'string')
      .flatMap((f) => todosOf(f.path, f.content))
      .sort(byPlace)
  };
}
