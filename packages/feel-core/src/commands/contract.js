import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { APP_FILE, requireWorkspace } from '../lib/assets.js';
import YAML from 'yaml';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { CONTRACT_FILES, contractDir, loadContract } from '../lib/contracts.js';
import { PROVISIONAL_COPY, compareWithReal, deriveProvisional, isProvisional, provisionalDocument } from '../lib/provisional.js';
import { assertName } from '../lib/scaffold.js';
import { readDocument, writeDocument } from '../lib/yaml.js';

/**
 * Dónde está el openapi de un servicio a partir de lo que pasa el usuario: el archivo,
 * una carpeta que lo contiene o un workspace keel (docs/<servicio>/openapi.yaml, donde lo
 * deja /keel-docs).
 */
function findSource(from, service) {
  const resolved = path.resolve(from);
  if (!fs.existsSync(resolved)) throw new Error(`No existe ${from}.`);
  if (fs.statSync(resolved).isFile()) return resolved;
  const dirs = [resolved, path.join(resolved, 'docs', service)];
  for (const dir of dirs) {
    const found = CONTRACT_FILES.map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
    if (found) return found;
  }
  throw new Error(`No encuentro el openapi de «${service}» en ${from} (ni en ${from}/docs/${service}/).`);
}

/** Añade el servicio a contracts de la app, conservando comentarios del manifiesto. */
function registerInApp(root, appDir, service) {
  const file = path.join(appDir, APP_FILE);
  const doc = readDocument(file);
  const current = doc.get('contracts')?.toJSON?.() ?? [];
  if (current.includes(service)) return false;
  doc.set('contracts', doc.createNode([...current, service]));
  writeDocument(file, doc);
  return path.relative(root, file).split(path.sep).join('/');
}

export function addContract(service, { from, app } = {}) {
  const root = requireWorkspace();
  assertName(service, 'El nombre del servicio');
  if (!from) throw new Error('Indica de dónde copiar el contrato con --from <archivo | carpeta | workspace keel>.');

  const source = findSource(from, service);
  const dir = contractDir(root, service);
  // Sustituir un provisional por el real: se guarda una copia para remapear (/feel-consume) y se compara.
  const previous = loadContract(root, service);
  const replacing = !previous.error && isProvisional(previous.doc) ? previous : null;
  if (replacing) fs.copyFileSync(replacing.file, path.join(dir, PROVISIONAL_COPY));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of CONTRACT_FILES) fs.rmSync(path.join(dir, f), { force: true }); // un solo openapi por servicio
  const target = path.join(dir, `openapi${path.extname(source)}`);
  fs.copyFileSync(source, target);
  const copied = [target];

  // El contrato en prosa viaja con el formal cuando existe (keel: /keel-integrate).
  const integration = path.join(path.dirname(source), 'INTEGRATION.md');
  if (fs.existsSync(integration)) {
    fs.copyFileSync(integration, path.join(dir, 'INTEGRATION.md'));
    copied.push(path.join(dir, 'INTEGRATION.md'));
  }

  const contract = loadContract(root, service);
  if (contract.error) throw new Error(`${path.relative(root, target)}: ${contract.error}.`);
  for (const file of copied) console.log(`  ${pc.green('+')} ${path.relative(root, file).split(path.sep).join('/')}`);

  let appDir = null;
  try {
    appDir = resolveAppDir(root, app);
  } catch {
    // Sin --app y con varias apps (o ninguna), el registro se deja al diseñador.
  }
  const registered = appDir ? registerInApp(root, appDir, service) : false;
  if (registered) console.log(`  ${pc.green('~')} ${registered} ${pc.dim(`(contracts: + ${service})`)}`);

  console.log(pc.green(`✔ Contrato ${service}: ${contract.operations.size} operación(es) con operationId.`));
  if (!appDir) console.log(pc.dim(`  Añádelo a contracts de la app que lo consuma (o usa --app <app>).`));
  console.log(pc.dim(`  Las páginas lo referencian como ${service}.<operationId>.`));

  if (replacing) {
    const comparison = compareWithReal(replacing.operations, contract.operations);
    const mark = { same: pc.green('='), moved: pc.yellow('~'), missing: pc.red('✗') };
    console.log(pc.yellow(`\n! Sustituye a un contrato PROVISIONAL (copia en contracts/${service}/${PROVISIONAL_COPY}):`));
    for (const { id, route, status, match } of comparison) {
      const what = { same: 'igual', moved: `ahora es ${service}.${match}`, missing: 'el real no tiene nada parecido' }[status];
      console.log(`  ${mark[status]} ${service}.${id} ${pc.dim(route)} → ${what}`);
    }
    if (comparison.some((c) => c.status !== 'same')) {
      console.log(pc.dim(`  Las páginas que usan lo cambiado darán REF-OPERATION: remapéalas con /feel-consume ${service}.`));
    }
  }
}

/**
 * `feel contract fake <servicio>`: deriva un contrato PROVISIONAL de las demandas (`needs`) de ese servicio,
 * lo escribe marcado en contracts/<servicio>/openapi.yaml y sustituye cada `needs` del spec por su
 * `operation`. Si ya había un provisional, añade las demandas nuevas; si hay un contrato real, se niega.
 */
export function fakeContract(service, { app, unassigned = false } = {}) {
  const root = requireWorkspace();
  assertName(service, 'El nombre del servicio');
  const appDir = resolveAppDir(root, app, { how: '--app <app>' });
  const existing = loadContract(root, service);
  if (!existing.error && !isProvisional(existing.doc)) {
    throw new Error(`contracts/${service} ya tiene el contrato real del backend: usa sus operaciones (feel contract list), no uno provisional.`);
  }

  const { operations, rewrites } = deriveProvisional(loadApp(appDir), service, { includeUnassigned: unassigned });
  if (operations.length === 0) {
    throw new Error(`Ninguna demanda (needs) de «${service}» que derivar${unassigned ? '' : ' (las que no tienen servicio se incluyen con --unassigned)'}.`);
  }

  const doc = provisionalDocument(service, operations, existing.error ? null : existing.doc);
  const dir = contractDir(root, service);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of CONTRACT_FILES) fs.rmSync(path.join(dir, f), { force: true });
  const target = path.join(dir, 'openapi.yaml');
  fs.writeFileSync(target, YAML.stringify(doc, { lineWidth: 0 }));
  console.log(`  ${pc.green('+')} ${path.relative(root, target).split(path.sep).join('/')} ${pc.yellow('(provisional)')}`);
  const registered = registerInApp(root, appDir, service);
  if (registered) console.log(`  ${pc.green('~')} ${registered} ${pc.dim(`(contracts: + ${service})`)}`);

  // El spec deja de esperar: cada needs pasa a la operación derivada (los params que ya hubiera mandan).
  const byFile = Map.groupBy(rewrites, (r) => r.file);
  for (const [file, items] of byFile) {
    const page = readDocument(file);
    for (const { path: at, ref, params } of items) {
      page.deleteIn([...at, 'needs']);
      page.setIn([...at, 'operation'], ref);
      if (params) page.setIn([...at, 'params'], page.createNode({ ...params, ...(page.getIn([...at, 'params'])?.toJSON?.() ?? {}) }));
    }
    writeDocument(file, page);
    console.log(`  ${pc.green('~')} ${path.relative(root, file).split(path.sep).join('/')}`);
  }
  for (const { where, ref } of rewrites) {
    const op = operations.find((o) => `${service}.${o.operationId}` === ref);
    console.log(`    ${pc.dim(where)} → ${pc.cyan(ref)} ${pc.dim(`${op.method} ${op.path}`)}`);
  }
  console.log(pc.yellow(`! Contrato PROVISIONAL de ${service}: ${operations.length} operación(es) derivadas de las demandas.`));
  console.log(pc.dim('  Revisa tipos y ejemplos con el diseñador; entrégalo al backend como propuesta (feel needs).'));
  console.log(pc.dim(`  Cuando llegue el real: /feel-consume ${service} <origen>.`));
}

export function listContracts() {
  const root = requireWorkspace();
  const base = path.join(root, 'contracts');
  const services = fs.existsSync(base)
    ? fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : [];
  if (services.length === 0) {
    console.log(pc.dim('No hay contratos. Añade uno con `feel contract add <servicio> --from <ruta>`.'));
    return;
  }
  for (const service of services) {
    const contract = loadContract(root, service);
    if (contract.error) {
      console.log(`${pc.bold(service)} ${pc.red(contract.error)}`);
      continue;
    }
    const version = contract.doc.info?.version ? pc.dim(` v${contract.doc.info.version}`) : '';
    console.log(`${pc.bold(service)}${version}${isProvisional(contract.doc) ? ` ${pc.yellow('(provisional)')}` : ''}`);
    for (const [id, op] of contract.operations) console.log(`  ${pc.cyan(`${service}.${id}`)} ${pc.dim(`${op.method} ${op.path}`)}`);
  }
}
