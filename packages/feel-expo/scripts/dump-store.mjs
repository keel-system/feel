// Herramienta de desarrollo (no es un test): vuelca lo que feel-expo emite para la fixture `store` en una carpeta,
// para instalarlo una vez y copiar encima lo que cambie al iterar. Uso: node scripts/dump-store.mjs <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { scaffoldApp } from '../src/scaffold/index.js';

const out = path.resolve(process.argv[2] ?? 'store-expo');
const ws = fixtureWorkspace();
const model = buildAppModel({ root: ws, appDir: path.join(ws, 'specs', 'store') });
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
let n = 0;
for (const file of await scaffoldApp(model, { stack: { appId: 'com.example.store' } })) {
  if (only && !only.test(file.path)) continue;
  const target = path.join(out, file.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, file.content);
  n++;
}
console.log(`${n} archivos en ${out}`);
