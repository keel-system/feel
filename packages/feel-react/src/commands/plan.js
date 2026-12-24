import path from 'node:path';
import pc from 'picocolors';
import { loadDesignFrames, preview, writePlan } from '@feel-system/feel-core';
import { buildAppModel, gateDesign, readStackConfig, resolveStack } from '@feel-system/feel-core/gen';
import { GENERATOR, SUPPORTED_DSL, projectDirFor } from '../lib/assets.js';
import { projectPlan } from '../lib/plan.js';
import { STACK_QUESTIONS } from '../lib/stack.js';
import { locateUi, uiDependency } from '../lib/ui-source.js';
import { scaffoldApp } from '../scaffold/index.js';

/**
 * `feel-react plan specs/<app>`: calcula lo que escribiría `build`, sin tocar apps/, lo deja junto al visor y lo
 * repinta. Vale también con el diseño a medias (sin --ready): sirve para decidir antes de cerrarlo.
 */
export async function plan(inputPath, { figma = false, open = false } = {}) {
  const workspace = process.cwd();
  const gate = gateDesign({ inputPath, workspace, generator: { name: GENERATOR, supportedDsl: SUPPORTED_DSL }, acceptUnready: true, acceptUnapproved: true });
  if (!gate.ok) {
    for (const line of gate.problems) console.error(pc.red(line));
    process.exitCode = 1;
    return;
  }
  const model = buildAppModel({ root: workspace, appDir: gate.appDir });
  model.designFrames = await loadDesignFrames(model, { online: false });
  const projectDir = projectDirFor(workspace, model.name);
  const { stack } = await resolveStack({ questions: STACK_QUESTIONS, existing: readStackConfig(projectDir) ?? {}, defaults: true });
  const files = await scaffoldApp(model, { stack, uiDependency: uiDependency(stack.ui, locateUi(), projectDir) });
  const result = projectPlan(model, files, { workspace, stack });
  writePlan(gate.appDir, result);

  const agent = result.files.filter((f) => f.owner === 'agent').length;
  console.log(pc.green(`✔ Plan de ${result.project}: ${result.files.length} archivos (${agent} del agente), ${result.todos.length} sin resolver.`));
  if (!gate.ready) console.log(pc.yellow('! El diseño aún no pasa feel validate --ready: el plan puede cambiar.'));
  await preview(path.basename(gate.appDir), { figma, open });
}
