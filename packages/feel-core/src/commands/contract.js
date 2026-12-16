import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { APP_FILE, requireWorkspace } from '../lib/assets.js';
import YAML from 'yaml';
import { loadApp, operationUsage, resolveAppDir } from '../lib/app.js';
import { CONTRACT_FILES, compareContracts, contractDir, deref, loadContract, responseSchema } from '../lib/contracts.js';
import { assignTexts, buildRow, exampleBody, exampleTargets, extractRecords, rowProperties, rowSchemaOf, shownSlots } from '../lib/design-examples.js';
import { fetchNodeTrees, figmaToken, renderNodes } from '../lib/figma-api.js';
import { collectionOf } from '../gen/model.js';
import { sampleFromSchema } from '../gen/samples.js';
import { PROVISIONAL_COPY, deriveProvisional, isProvisional, provisionalDocument } from '../lib/provisional.js';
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
  // Sustituir un contrato (una versión nueva, o el real en lugar de un provisional): se compara con el anterior.
  // De un provisional se guarda además una copia, con sus x-feel-need, para remapear (/feel-sync-contract).
  const previous = loadContract(root, service);
  const replacing = previous.error ? null : previous;
  const wasProvisional = Boolean(replacing && isProvisional(replacing.doc));
  if (wasProvisional) fs.copyFileSync(replacing.file, path.join(dir, PROVISIONAL_COPY));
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

  if (replacing) reportReplacement({ service, previous: replacing, next: contract, wasProvisional, appDir });
}

/** Qué cambió al sustituir el contrato de un servicio, operación a operación, y qué páginas lo notan. */
function reportReplacement({ service, previous, next, wasProvisional, appDir }) {
  const { operations, added } = compareContracts(previous.operations, next.operations);
  const usage = appDir ? operationUsage(loadApp(appDir)) : new Map();
  const pagesOf = (id) => usage.get(`${service}.${id}`) ?? [];
  const where = (id) => (pagesOf(id).length ? pc.dim(` · usada en ${pagesOf(id).join(', ')}`) : pc.dim(' · sin uso en el diseño'));
  const mark = { same: pc.green('='), changed: pc.yellow('≈'), moved: pc.yellow('~'), missing: pc.red('✗') };
  const what = (o) =>
    ({ same: 'igual', changed: 'mismo operationId; cambian parámetros, cuerpo o respuesta', moved: `ahora es ${service}.${o.match}`, missing: 'el nuevo no tiene nada parecido' })[o.status];

  const version = (c) => c.doc.info?.version ?? '?';
  console.log(
    pc.yellow(
      wasProvisional
        ? `\n! Sustituye a un contrato PROVISIONAL (copia en contracts/${service}/${PROVISIONAL_COPY}):`
        : `\n! Actualiza el contrato de ${service} (${version(previous)} → ${version(next)}):`
    )
  );
  for (const o of operations) console.log(`  ${mark[o.status]} ${service}.${o.id} ${pc.dim(o.route)} → ${what(o)}${where(o.id)}`);
  for (const o of added) console.log(`  ${pc.green('+')} ${service}.${o.id} ${pc.dim(o.route)} → nueva`);

  const touched = operations.filter((o) => o.status !== 'same' && pagesOf(o.id).length);
  const pages = [...new Set(touched.flatMap((o) => pagesOf(o.id)))].sort();
  if (pages.length) {
    const modules = [...new Set(pages.map((p) => p.split('/')[0]))];
    console.log(pc.yellow(`  Afecta a ${pages.length} página(s) de ${modules.length} módulo(s): ${modules.join(', ')} (${pages.join(', ')}).`));
  }
  if (operations.some((o) => ['moved', 'missing'].includes(o.status) && pagesOf(o.id).length)) {
    console.log(pc.dim(`  Las páginas que usan lo movido o desaparecido darán REF-OPERATION: remapéalas con /feel-sync-contract ${service}.`));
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
  console.log(pc.dim(`  Cuando llegue el real: /feel-sync-contract ${service} <origen>.`));
}

/** Carpeta, junto al contrato, de las imágenes de sus ejemplos: el valor de un campo de imagen es `media/<archivo>`. */
export const CONTRACT_MEDIA = 'media';

/**
 * `feel contract examples <servicio>`: el contenido que el diseño enseña en cada colección que lee del servicio
 * (tarjetas, filas) pasa a ser el `example` de la respuesta de su operación, con las imágenes renderizadas desde
 * Figma en contracts/<servicio>/media/. Los mocks, la aceptación y las capturas enseñan entonces lo mismo que el
 * frame. Solo en contratos provisionales: los ejemplos de un contrato real son del backend.
 */
export async function examplesContract(service, { app, fetch: fetchFn } = {}) {
  const root = requireWorkspace();
  assertName(service, 'El nombre del servicio');
  const appDir = resolveAppDir(root, app, { how: '--app <app>' });
  const contract = loadContract(root, service);
  if (contract.error) throw new Error(`contracts/${service}: ${contract.error}. Deriva antes el provisional con feel contract fake ${service}.`);
  if (!isProvisional(contract.doc)) {
    throw new Error(`contracts/${service} es el contrato real del backend: sus ejemplos son del backend, no del diseño. feel contract examples solo completa provisionales.`);
  }

  const targets = exampleTargets(loadApp(appDir), service);
  if (targets.length === 0) {
    throw new Error(`Ninguna colección (cards, list, table) de ${service} con reference.figma y node-id: no hay de dónde sacar ejemplos.`);
  }
  const token = figmaToken(root, 'feel contract examples');
  const options = { token, ...(fetchFn ? { fetch: fetchFn } : {}) };
  const { doc } = contract;
  const mediaDir = path.join(contractDir(root, service), CONTRACT_MEDIA);
  const file = readDocument(contract.file);
  const rel = (p) => path.relative(root, p).split(path.sep).join('/');
  let written = 0;

  for (const [fileKey, group] of Map.groupBy(targets, (t) => t.fileKey)) {
    const trees = await fetchNodeTrees(fileKey, group.map((t) => t.nodeId), options);
    for (const target of group) {
      const tree = trees.get(target.nodeId);
      const found = contract.operations.get(target.operationId);
      const schema = found ? responseSchema(doc, found.operation) : null;
      const label = `${pc.dim(target.where)} → ${pc.cyan(`${service}.${target.operationId}`)}`;
      if (!tree || !schema) {
        console.log(`  ${pc.yellow('!')} ${label}: ${!tree ? `el nodo ${target.nodeId} no existe en Figma` : 'la operación no tiene respuesta JSON'}`);
        continue;
      }
      const records = extractRecords(tree);
      const where = collectionOf(sampleFromSchema(doc, schema));
      const rowSchema = where.found ? rowSchemaOf(doc, schema, where.path) : null;
      if (records.length === 0 || !rowSchema) {
        console.log(`  ${pc.yellow('!')} ${label}: ${records.length === 0 ? 'no encuentro registros repetidos en el frame' : 'la respuesta no tiene una colección'}`);
        continue;
      }

      const { image, fields } = shownSlots(target.section);
      const { properties } = rowProperties(doc, rowSchema);
      const imageField = image && properties[image] ? image : null;
      // Las imágenes de esta operación se rehacen enteras: las de una extracción anterior sobran.
      fs.mkdirSync(mediaDir, { recursive: true });
      for (const old of fs.readdirSync(mediaDir).filter((f) => f.startsWith(`${target.operationId}-`))) fs.rmSync(path.join(mediaDir, old));
      const renders = imageField ? await renderNodes(fileKey, records.map((r) => r.image).filter(Boolean), { ...options, format: 'jpg', scale: 2 }) : new Map();

      const unmatched = new Set();
      const rows = records.map((record, i) => {
        const { values, unmatched: missing } = assignTexts(record, fields, properties);
        missing.forEach((m) => unmatched.add(m));
        const buffer = record.image ? renders.get(record.image) : null;
        if (imageField && buffer) {
          const name = `${target.operationId}-${i + 1}.jpg`;
          fs.writeFileSync(path.join(mediaDir, name), buffer);
          values[imageField] = `${CONTRACT_MEDIA}/${name}`;
        } else if (imageField) unmatched.add(imageField);
        return buildRow(doc, rowSchema, values, i + 1);
      });

      const status = Object.keys(found.operation.responses ?? {}).filter((c) => /^2\d\d$/.test(c)).sort()[0];
      const content = deref(doc, found.operation.responses[status])?.content ?? {};
      const media = content['application/json'] ? 'application/json' : Object.keys(content).find((t) => t.endsWith('+json'));
      const at = ['paths', found.path, found.method.toLowerCase(), 'responses', status, 'content', media];
      file.deleteIn([...at, 'examples']);
      file.setIn([...at, 'example'], file.createNode(exampleBody(doc, schema, rows)));
      written++;
      const partial = unmatched.size ? pc.yellow(` · el diseño no enseña ${[...unmatched].join(', ')} en algún registro (se omite, o se rellena si es obligatorio)`) : '';
      console.log(`  ${pc.green('~')} ${label}: ${rows.length} registro(s)${imageField ? `, ${renders.size} imagen(es)` : ''}${partial}`);
    }
  }

  if (written === 0) throw new Error('No saqué ningún ejemplo del diseño: revisa los avisos.');
  writeDocument(contract.file, file);
  console.log(`  ${pc.green('~')} ${rel(contract.file)}${fs.existsSync(mediaDir) ? pc.dim(` · imágenes en ${rel(mediaDir)}/`) : ''}`);
  console.log(pc.green(`✔ ${written} operación(es) de ${service} con los ejemplos del diseño.`));
  console.log(pc.dim('  Regenera el front (build --refresh) para que los mocks los sirvan.'));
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
