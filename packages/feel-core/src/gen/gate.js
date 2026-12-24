// La puerta del diseño, común a todos los generadores: un diseño que uno rechaza no lo genera el
// otro, y uno no listo (`feel validate --ready` en rojo) solo se genera a sabiendas
// (`--accept-unready`, que queda estampado en el manifiesto de lo generado). Y uno que cambió después de que el
// desarrollador aprobara su plano (`feel approve`, approval.js), solo con `--accept-unapproved`.

import { isFeelWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { validateApp } from '../lib/validate-app.js';
import { approvalStatus, changeText } from './approval.js';
import { appBlueprint } from './blueprint.js';
import { buildAppModel } from './model.js';

const SHOWN_CHANGES = 20;

/**
 * Evalúa si `inputPath` se puede generar. No imprime ni lanza: devuelve
 * `{ ok, problems, appDir, report, ready, accepted, approval }`. `problems` son líneas legibles; `notices`,
 * avisos que no impiden generar. `approval` es el estado de approvalStatus().
 */
export function gateDesign({ inputPath, workspace, generator, acceptUnready = false, acceptUnapproved = false }) {
  const fail = (...problems) => ({ ok: false, problems, appDir: null, report: null, ready: false, accepted: false });
  if (!isFeelWorkspace(workspace)) {
    return fail(`${workspace} no es un workspace feel (falta schema/app.schema.json). Ejecuta ${generator.name} desde la raíz del workspace.`);
  }
  let appDir;
  try {
    appDir = resolveAppDir(workspace, inputPath, { how: `${generator.name} build specs/<app>` });
  } catch (error) {
    return fail(error.message);
  }

  const model = loadApp(appDir);
  const dsl = model.manifest.data?.feel;
  if (dsl && generator.supportedDsl && !generator.supportedDsl.includes(dsl)) {
    return fail(`El diseño usa el DSL feel ${dsl}; ${generator.name} entiende ${generator.supportedDsl.join(', ')}.`);
  }

  const strict = validateApp(model, { root: workspace });
  if (strict.errors.length > 0) {
    return {
      ok: false,
      problems: ['El diseño tiene errores (feel validate):', ...strict.errors.map((e) => `  ${e.id}  ${e.file}  ${e.message}`)],
      appDir,
      report: strict,
      ready: false,
      accepted: false
    };
  }

  const report = validateApp(model, { root: workspace, ready: true });
  const ready = report.errors.length === 0;
  if (!ready && !acceptUnready) {
    return {
      ok: false,
      problems: [
        'El diseño no está listo para generar (feel validate --ready):',
        ...report.errors.map((e) => `  ${e.id}  ${e.file}  ${e.message}`),
        'Ciérralo en specs/ o genera a sabiendas con --accept-unready.'
      ],
      appDir,
      report,
      ready,
      accepted: false
    };
  }
  const approval = approvalStatus(appDir, appBlueprint(buildAppModel({ root: workspace, appDir })));
  const { state, approvedAt, changes } = approval;
  if (state === 'changed' && !acceptUnapproved) {
    return {
      ok: false,
      problems: [
        `El diseño cambió después de aprobarse el ${approvedAt} (${changes.length} cambio(s)):`,
        ...changes.slice(0, SHOWN_CHANGES).map((c) => `  ${changeText(c)}`),
        ...(changes.length > SHOWN_CHANGES ? [`  … y ${changes.length - SHOWN_CHANGES} más (feel approve ${model.name} --check)`] : []),
        `Revísalo en el visor y apruébalo con feel approve ${model.name}, o genera a sabiendas con --accept-unapproved.`
      ],
      appDir,
      report,
      ready,
      accepted: false,
      approval
    };
  }
  const notices = {
    none: [`El plano no está aprobado: revísalo en el visor y ejecuta feel approve ${model.name} para que un cambio posterior no pase sin verse.`],
    outdated: [`La aprobación es de otra versión de feel y no se puede comparar: revisa el visor y repite feel approve ${model.name}.`],
    changed: [`Se genera con ${changes.length} cambio(s) sin aprobar (--accept-unapproved): queda estampado en feel-generated.json.`]
  }[state] ?? [];
  return { ok: true, problems: [], notices, appDir, report, ready, accepted: !ready, approval };
}
