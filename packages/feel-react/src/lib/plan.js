// El plan del proyecto React para el visor (feel-core, lib/plans.js): qué archivos se escriben, de quién son, dónde
// queda cada página y qué deja el generador sin resolver. Sale de los MISMOS archivos que escribe `build`
// (`scaffoldApp`), no de otra descripción de ellos: lo que el visor enseña es lo que se genera.

import path from 'node:path';
import { designFingerprint, moduleDirs } from '@feel-system/feel-core';
import { checksPlan } from '@feel-system/feel-core/gen';
import { GENERATOR, packageVersion, projectDirFor } from './assets.js';
import { byPlace, todosOf } from './todos.js';
import { workUnits } from '../scaffold/agent.js';
import { layoutFile } from '../scaffold/render.js';
import { stateStoreFile } from '../scaffold/state.js';
import { contentOf, pagePlan } from '../scaffold/structure.js';

const layoutId = (layout) => `${layout.scope}/${layout.name}`;
const stateId = (state) => `${state.module ?? 'app'}/${state.id}`;

/** El plan de los archivos de `scaffoldApp(model)`, listo para `writePlan`. */
export function projectPlan(model, files, { workspace, stack }) {
  const content = contentOf(files);
  return {
    generator: GENERATOR,
    generatorVersion: packageVersion(),
    app: model.name,
    design: designFingerprint({ root: workspace, appDir: model.dir, services: model.services }),
    project: path.relative(workspace, projectDirFor(workspace, model.name)).split(path.sep).join('/'),
    stack,
    files: files.map(({ path: file, owner }) => ({ path: file, owner })).sort((a, b) => a.path.localeCompare(b.path)),
    modules: moduleDirs(model, files),
    pages: Object.fromEntries(model.pages.map((page) => [page.id, pagePlan(page, content)])),
    layouts: Object.fromEntries(model.layouts.map((l) => [layoutId(l), layoutFile(l)])),
    state: Object.fromEntries(model.state.map((s) => [stateId(s), stateStoreFile(s)])),
    units: workUnits(model).map((u) => ({ id: u.id, layouts: u.layouts.map(layoutId), pages: u.pages.map((p) => p.id) })),
    // Lo que se comprobará una vez generada: la cobertura de la puerta de fidelidad y los casos de aceptación.
    checks: checksPlan(model, files),
    todos: files
      .filter((f) => f.path.startsWith('src/') && typeof f.content === 'string')
      .flatMap((f) => todosOf(f.path, f.content))
      .sort(byPlace)
  };
}
