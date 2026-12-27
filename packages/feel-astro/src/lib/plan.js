// El plan del proyecto Astro para el visor (feel-core, lib/plans.js): qué archivos se escriben, de quién son, dónde
// queda cada página y qué deja el generador sin resolver. Sale de los MISMOS archivos que escribe `build`
// (`scaffoldApp`), no de otra descripción de ellos: lo que el visor enseña es lo que se genera.

import path from 'node:path';
import { designFingerprint, moduleDirs } from '@feel-system/feel-core';
import { checksPlan } from '@feel-system/feel-core/gen';
import { stateStoreFile, workUnits } from '@feel-system/feel-react/shared';
import { GENERATOR, packageVersion, projectDirFor } from './assets.js';
import { byPlace, todosOf } from './todos.js';
import { blocksFile } from '../scaffold/blocks.js';
import { layoutFile, routeFile } from '../scaffold/render.js';
import { contentOf, pagePlan } from '../scaffold/structure.js';

const layoutId = (layout) => `${layout.scope}/${layout.name}`;
const stateId = (state) => `${state.module ?? 'app'}/${state.id}`;

/** El sitio de una página para el visor: además de lo que comprueba feel:check, su dirección (src/pages) y el archivo de sus bloques. */
function placeOf(page, content) {
  const place = pagePlan(page, content);
  const route = routeFile(page.path);
  const blocks = blocksFile(page);
  if (content.has(route)) place.route = route;
  if (content.has(blocks)) for (const section of Object.values(place.sections)) section.component = blocks;
  return place;
}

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
    pages: Object.fromEntries(model.pages.map((page) => [page.id, placeOf(page, content)])),
    layouts: Object.fromEntries(model.layouts.filter((l) => content.has(layoutFile(l))).map((l) => [layoutId(l), layoutFile(l)])),
    state: Object.fromEntries(model.state.map((s) => [stateId(s), stateStoreFile(s)])),
    units: workUnits(model).map((u) => ({ id: u.id, layouts: u.layouts.map(layoutId), pages: u.pages.map((p) => p.id) })),
    checks: checksPlan(model, files),
    todos: files
      .filter((f) => f.path.startsWith('src/') && typeof f.content === 'string')
      .flatMap((f) => todosOf(f.path, f.content))
      .sort(byPlace)
  };
}
