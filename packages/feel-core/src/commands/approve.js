import path from 'node:path';
import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { validateApp } from '../lib/validate-app.js';
import { approvalStatus, changeText, writeApproval } from '../gen/approval.js';
import { appBlueprint } from '../gen/blueprint.js';
import { buildAppModel } from '../gen/model.js';

/**
 * `feel approve [app]`: el desarrollador da por buenas las decisiones que enseña el visor. Solo sobre un diseño listo
 * (`--ready`). Con `check` no escribe: exit code 1 si lo aprobado no es lo que hay (para CI).
 */
export function approve(target, { check = false } = {}) {
  const root = requireWorkspace();
  const appDir = resolveAppDir(root, target, { how: 'feel approve <app>' });
  const loaded = loadApp(appDir);
  const { errors } = validateApp(loaded, { root, ready: true });
  if (errors.length && !check) {
    throw new Error(`${loaded.name} no está listo (${errors.length} pendiente(s) en feel validate ${loaded.name} --ready): se aprueba un diseño cerrado.`);
  }
  const blueprint = appBlueprint(buildAppModel({ root, appDir }));
  const { state, approvedAt, changes } = approvalStatus(appDir, blueprint);
  if (state === 'current') {
    console.log(pc.green(`✔ ${loaded.name}: aprobado el ${approvedAt}, sin cambios desde entonces.`));
    return;
  }
  if (changes.length) {
    console.log(pc.bold(`Cambios desde lo aprobado el ${approvedAt} (${changes.length}):`));
    for (const change of changes) console.log(`  ${changeText(change)}`);
  }
  if (check) {
    const why = { none: 'nunca se ha aprobado', outdated: 'la aprobación es de otra versión de feel y no se puede comparar', changed: 'el diseño cambió después de aprobarse' }[state];
    console.log(pc.red(`✖ ${loaded.name}: ${why}. Revísalo en el visor y ejecuta feel approve ${loaded.name}.`));
    process.exitCode = 1;
    return;
  }
  const file = path.relative(root, writeApproval(appDir, blueprint)).split(path.sep).join('/');
  console.log(pc.green(`✔ Plano de ${loaded.name} aprobado (${blueprint.pages.length} página(s)): ${file}. Versiónalo con el diseño.`));
}
