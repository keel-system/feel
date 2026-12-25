import path from 'node:path';
import pc from 'picocolors';
import { APP_FILE, requireWorkspace, supportedDsl } from '../lib/assets.js';
import { resolveAppDir } from '../lib/app.js';
import { readDocument, writeDocument } from '../lib/yaml.js';

// Saltos de versión del DSL, en orden. `rewrite(appDir)` reescribe lo que cambia de forma en los specs y
// devuelve los archivos que tocó; hasta 0.3 no cambia nada (cada versión acepta los specs de la anterior tal cual).
const MIGRATIONS = [
  { from: '0.1', to: '0.2', rewrite: () => [] },
  { from: '0.2', to: '0.3', rewrite: () => [] }
];

/** `feel migrate [app]`: sube el manifiesto a la última versión del DSL que entiende esta CLI. */
export function migrate(target) {
  const root = requireWorkspace();
  const appDir = resolveAppDir(root, target, { how: 'feel migrate <app>' });
  const file = path.join(appDir, APP_FILE);
  const doc = readDocument(file);
  const from = String(doc.get('feel'));
  const latest = supportedDsl().at(-1);
  const app = path.basename(appDir);
  if (from === latest) {
    console.log(pc.green(`✔ ${app} ya está en el DSL feel ${latest}.`));
    return;
  }

  const steps = [];
  for (let version = from; version !== latest; ) {
    const step = MIGRATIONS.find((m) => m.from === version);
    if (!step) throw new Error(`No sé migrar el DSL feel ${version}: esta CLI entiende ${supportedDsl().join(', ')}.`);
    steps.push(step);
    version = step.to;
  }
  const touched = steps.flatMap((step) => step.rewrite(appDir));
  doc.set('feel', latest);
  writeDocument(file, doc);
  for (const changed of [file, ...touched]) console.log(`  ${pc.green('~')} ${path.relative(root, changed).split(path.sep).join('/')}`);
  console.log(pc.green(`✔ ${app}: DSL feel ${from} → ${latest}.`));
}
