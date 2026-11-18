import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { APP_FILE, requireWorkspace } from '../lib/assets.js';
import { resolveAppDir } from '../lib/app.js';
import { CONTRACT_FILES, contractDir, loadContract } from '../lib/contracts.js';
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
    console.log(`${pc.bold(service)}${version}`);
    for (const [id, op] of contract.operations) console.log(`  ${pc.cyan(`${service}.${id}`)} ${pc.dim(`${op.method} ${op.path}`)}`);
  }
}
