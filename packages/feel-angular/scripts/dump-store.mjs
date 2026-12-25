// Herramienta de desarrollo (no es un test): vuelca lo que feel-angular emite para una fixture en una carpeta, para instalarlo una
// vez y copiar encima lo que cambie al iterar. Uso: node scripts/dump-store.mjs <carpeta> [workspace] [app]
import fs from 'node:fs';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { scaffoldApp } from '../src/scaffold/index.js';

const out = path.resolve(process.argv[2] ?? 'store-angular');
const ws = process.argv[3] ? path.resolve(process.argv[3]) : fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', process.argv[4] ?? 'store') });
let n = 0;
for (const file of await scaffoldApp(model, { stack: {}, uiDependency: process.env.FEEL_UI ?? null })) {
  const target = path.join(out, file.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, file.content);
  n++;
}
console.log(`${n} archivos en ${out}`);
