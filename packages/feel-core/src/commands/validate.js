import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { validateApp } from '../lib/validate-app.js';

function printGroup(items, color, mark) {
  const byFile = new Map();
  for (const item of items) byFile.set(item.file, [...(byFile.get(item.file) ?? []), item]);
  for (const [file, list] of byFile) {
    console.log(`  ${pc.bold(file)}`);
    for (const item of list) console.log(`    ${color(mark)} ${pc.dim(`[${item.id}]`)} ${item.message}`);
  }
}

export function validate(target, { wip = false, ready = false } = {}) {
  const root = requireWorkspace();
  const appDir = resolveAppDir(root, target, { how: 'feel validate <app>' });
  const model = loadApp(appDir);
  const { errors, warnings, pending } = validateApp(model, { root, wip, ready });

  const pages = model.modules.reduce((n, m) => n + m.pages.length, 0);
  console.log(pc.dim(`${model.name}: ${model.modules.length} módulo(s), ${pages} página(s), ${model.docs.length} archivo(s)\n`));

  if (errors.length > 0) {
    console.log(pc.bold(pc.red(`${errors.length} error(es):`)));
    printGroup(errors, pc.red, '✖');
    console.log();
  }
  if (warnings.length > 0) {
    console.log(pc.bold(pc.yellow(`${warnings.length} aviso(s):`)));
    printGroup(warnings, pc.yellow, '!');
    console.log();
  }
  if (pending.length > 0) {
    console.log(pc.bold(pc.cyan(`${pending.length} pendiente(s) para --ready:`)));
    printGroup(pending, pc.cyan, '○');
    console.log();
  }

  if (errors.length > 0) {
    console.log(pc.red(ready ? '✖ El diseño no está listo para generar.' : '✖ El diseño no es válido.'));
    process.exitCode = 1;
  } else if (ready) {
    console.log(pc.green('✔ Diseño listo para generar.'));
  } else {
    console.log(pc.green(`✔ Diseño válido${pending.length > 0 ? ' (aún no listo: ver pendientes)' : ''}.`));
  }
}
