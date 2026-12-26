// `feel-expo plan specs/<app>`: sin generar nada, cómo quedará el proyecto Expo, en el visor (`feel preview`). El plan
// sale de los MISMOS archivos que escribe `build` (`scaffoldApp`), no de otra descripción de ellos, con el mismo
// contrato que el de feel-react y feel-angular (feel-core, lib/plans.js).

import path from 'node:path';
import pc from 'picocolors';
import { designFingerprint, moduleDirs, preview, walkSections, writePlan } from '@feel-system/feel-core';
import { buildAppModel, checksPlan, gateDesign, readStackConfig, resolveStack } from '@feel-system/feel-core/gen';
import { byPlace, todosOf, workUnits } from '@feel-system/feel-core/gen/code';
import { hookName, stateStoreFile } from '@feel-system/feel-react/shared';
import { GENERATOR, SUPPORTED_DSL, packageVersion, projectDirFor } from '../lib/assets.js';
import { STACK_QUESTIONS, appIdOf } from '../lib/stack.js';
import { scaffoldApp } from '../scaffold/index.js';
import { ROUTES_DIR, layoutGroup, pageDir, routeFile, screenFile } from '../scaffold/render.js';

const layoutId = (layout) => `${layout.scope}/${layout.name}`;
const layoutFile = (layout) => `${ROUTES_DIR}/(${layoutGroup(layout)})/_layout.tsx`;
const stateId = (state) => `${state.module ?? 'app'}/${state.id}`;

/** Dónde queda una página: su pantalla, su lógica y la pieza de cada sección que esté de verdad entre lo escrito. */
function pagePlan(page, files) {
  const dir = `${pageDir(page)}/`;
  const own = files.filter((f) => f.path.startsWith(dir) && typeof f.content === 'string');
  const logic = own.find((f) => f.owner === 'generator' && /\.gen\.tsx?$/.test(f.path)) ?? null;
  const sections = {};
  walkSections(page.spec, (section, where) => {
    const hook = hookName(section);
    const custom = section.type === 'custom' ? files.find((f) => f.owner === 'agent' && f.path.startsWith(`src/modules/${page.module}/components/${section.id}/`)) : null;
    sections[where] = { ...(logic?.content.includes(`export function ${hook}(`) ? { hook } : {}), ...(custom ? { file: custom.path } : {}) };
  });
  return { view: screenFile(page), logic: logic?.path ?? null, ...(files.some((f) => f.path === routeFile(page)) ? { route: routeFile(page) } : {}), sections };
}

/** El plan de los archivos de `scaffoldApp(model)`, listo para `writePlan`. */
export function projectPlan(model, files, { workspace, stack }) {
  const written = new Set(files.map((f) => f.path));
  const placed = (items, idOf, fileOf) => Object.fromEntries(items.filter((item) => written.has(fileOf(item))).map((item) => [idOf(item), fileOf(item)]));
  return {
    generator: GENERATOR,
    generatorVersion: packageVersion(),
    app: model.name,
    design: designFingerprint({ root: workspace, appDir: model.dir, services: model.services }),
    project: path.relative(workspace, projectDirFor(workspace, model.name)).split(path.sep).join('/'),
    stack,
    files: files.map(({ path: file, owner }) => ({ path: file, owner })).sort((a, b) => a.path.localeCompare(b.path)),
    modules: moduleDirs(model, files),
    pages: Object.fromEntries(model.pages.map((page) => [page.id, pagePlan(page, files)])),
    layouts: placed(model.layouts, layoutId, layoutFile),
    state: placed(model.state, stateId, stateStoreFile),
    // Las mismas unidades que reparte /feel-generate-expo, en su orden.
    units: workUnits(model).map((u) => ({ id: u.id, layouts: u.layouts.map(layoutId), pages: u.pages.map((p) => p.id) })),
    // Lo que se comprobará: los casos de aceptación web. Una app móvil no tiene puerta de fidelidad contra el frame.
    checks: checksPlan(model, files, { fidelity: false }),
    todos: files
      .filter((f) => f.path.startsWith('src/') && typeof f.content === 'string')
      .flatMap((f) => todosOf(f.path, f.content))
      .sort(byPlace)
  };
}

export async function plan(inputPath, { figma = false, open = false } = {}) {
  const workspace = process.cwd();
  const gate = gateDesign({ inputPath, workspace, generator: { name: GENERATOR, supportedDsl: SUPPORTED_DSL }, acceptUnready: true, acceptUnapproved: true });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }
  const model = buildAppModel({ root: workspace, appDir: gate.appDir });
  const saved = readStackConfig(projectDirFor(workspace, model.name)) ?? {};
  const { stack } = await resolveStack({ questions: STACK_QUESTIONS, existing: { ...saved, appId: appIdOf({ option: null, saved: saved.appId ?? null, app: model.name }).appId }, defaults: true });
  const files = await scaffoldApp(model, { stack });
  const result = projectPlan(model, files, { workspace, stack });
  writePlan(gate.appDir, result);

  const agent = result.files.filter((f) => f.owner === 'agent').length;
  console.log(pc.green(`✔ Plan de ${result.project}: ${result.files.length} archivos (${agent} del agente), ${result.todos.length} sin resolver.`));
  if (!gate.ready) console.log(pc.yellow('! El diseño aún no pasa feel validate --ready: el plan puede cambiar.'));
  await preview(path.basename(gate.appDir), { figma, open });
}
