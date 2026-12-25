// Escritura de un proyecto generado con su manifiesto (`feel-generated.json`).
//
// Cada archivo tiene dueño:
//   - generator: lo reescribe `--refresh` siempre que nadie lo haya tocado desde la última
//     generación (su hash coincide con el del manifiesto). Si se tocó, es un conflicto y no se
//     pisa salvo `force`.
//   - agent:     se siembra una vez y después es del agente (o de la persona): nunca se pisa una
//     vez tocado. Mientras siga idéntico a su semilla, es como del generador: se actualiza si la
//     semilla cambia. Si ya es del agente y la semilla cambia, queda en `reseeded` (el agente
//     debe reconciliarlo); el manifiesto guarda el hash de la última semilla en `seed`.
//
// Lo que el diseño ya no produce y sigue intacto se borra: lo del generador, siempre (es suyo y
// nadie lo tocó: un frame o un `*.gen.*` de una pieza que ya no existe se leería como vigente);
// una semilla del agente sin tocar, con `--prune` (es tan regenerable como lo del generador, pero
// el agente puede contar con ella).

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const GENERATED_MANIFEST = 'feel-generated.json';

export const sha256 = (content) => crypto.createHash('sha256').update(content).digest('hex');

export function readGeneratedManifest(projectDir) {
  const file = path.join(projectDir, GENERATED_MANIFEST);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// En bytes: un archivo producido puede ser binario (un PNG es un Buffer). El hash de un texto es el de sus bytes UTF-8,
// así que los manifiestos de antes siguen valiendo.
const readIfExists = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const sameContent = (current, content) => current.equals(Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8'));

/**
 * Qué haría escribir `files` (`[{ path, content, owner }]`, `content` texto o Buffer) en `projectDir`, sin tocar nada.
 * Rutas relativas con `/`.
 */
export function planMaterialize(files, projectDir, { force = false } = {}) {
  const previous = readGeneratedManifest(projectDir)?.files ?? {};
  const plan = { create: [], update: [], unchanged: [], seeded: [], reseeded: [], conflicts: [], prune: [], modifiedOrphans: [] };
  const produced = new Set();

  for (const file of files) {
    produced.add(file.path);
    const current = readIfExists(path.join(projectDir, file.path));
    if (current === null) {
      plan.create.push(file.path);
      continue;
    }
    if (sameContent(current, file.content)) {
      plan.unchanged.push(file.path);
      continue;
    }
    const known = previous[file.path];
    const untouched = known && known.sha256 === sha256(current);
    if (file.owner === 'agent') {
      if (untouched && known.owner === 'agent') {
        plan.update.push(file.path);
        continue;
      }
      plan.seeded.push(file.path);
      const lastSeed = known?.seed ?? known?.sha256;
      if (lastSeed && lastSeed !== sha256(file.content)) plan.reseeded.push(file.path);
      continue;
    }
    if (untouched || force) plan.update.push(file.path);
    else plan.conflicts.push(file.path);
  }

  for (const [relative, entry] of Object.entries(previous)) {
    if (produced.has(relative)) continue;
    const current = readIfExists(path.join(projectDir, relative));
    if (current === null) continue;
    if (sha256(current) === entry.sha256) plan.prune.push(relative);
    else plan.modifiedOrphans.push(relative);
  }

  for (const list of Object.values(plan)) list.sort();
  return plan;
}

/**
 * Aplica un plan de `planMaterialize`. Escribe el manifiesto con el hash de lo que queda en
 * disco para cada archivo producido (los conflictos y las semillas del agente conservan el hash
 * anterior: siguen contando como tocados). Los huérfanos tocados a mano siguen en el manifiesto
 * mientras existan. `stamp` se fusiona en el manifiesto (generador, versión, app…).
 */
export function applyMaterialize(plan, files, projectDir, { prune = false, stamp = {} } = {}) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const previous = readGeneratedManifest(projectDir)?.files ?? {};
  for (const relative of [...plan.create, ...plan.update]) {
    const target = path.join(projectDir, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, byPath.get(relative).content);
  }
  const removed = [];
  {
    for (const relative of plan.prune.filter((file) => prune || previous[file]?.owner === 'generator')) {
      fs.rmSync(path.join(projectDir, relative), { force: true });
      removed.push(relative);
      // Y las carpetas que deja vacías (una copia de public/ las publicaría vacías), sin salir del proyecto.
      for (let dir = path.dirname(path.join(projectDir, relative)); dir.startsWith(projectDir) && dir !== projectDir; dir = path.dirname(dir)) {
        if (!fs.existsSync(dir) || fs.readdirSync(dir).length > 0) break;
        fs.rmdirSync(dir);
      }
    }
  }

  const entries = {};
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    const kept = plan.conflicts.includes(file.path) || plan.seeded.includes(file.path);
    const hash = sha256(file.content);
    entries[file.path] = { owner: file.owner, sha256: kept ? (previous[file.path]?.sha256 ?? hash) : hash };
    if (file.owner === 'agent') entries[file.path].seed = hash;
  }
  for (const relative of [...plan.prune.filter((file) => !removed.includes(file)), ...plan.modifiedOrphans]) entries[relative] = previous[relative];
  const manifest = { ...stamp, files: entries };
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(path.join(projectDir, GENERATED_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  return { written: [...plan.create, ...plan.update], removed };
}
