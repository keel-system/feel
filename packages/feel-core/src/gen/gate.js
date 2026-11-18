// La puerta del diseño, común a todos los generadores: un diseño que uno rechaza no lo genera el
// otro, y uno no listo (`feel validate --ready` en rojo) solo se genera a sabiendas
// (`--accept-unready`, que queda estampado en el manifiesto de lo generado).

import { isFeelWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { validateApp } from '../lib/validate-app.js';

/**
 * Evalúa si `inputPath` se puede generar. No imprime ni lanza: devuelve
 * `{ ok, problems, appDir, report, ready, accepted }`. `problems` son líneas legibles.
 */
export function gateDesign({ inputPath, workspace, generator, acceptUnready = false }) {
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
  return { ok: true, problems: [], appDir, report, ready, accepted: !ready };
}
