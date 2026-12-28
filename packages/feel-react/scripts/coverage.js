#!/usr/bin/env node
// Matriz de cobertura del generador: qué rasgos del DSL ejercita cada app de un workspace (la fixture `store` y las
// sondas) y qué sitios del generador que dejan un TODO(feel) se emiten de verdad. Lo que sale «SIN SONDA» es lo que
// ningún test ni react-check mide: elige la próxima sonda del ciclo de robustez (PLAN-FEEL-REACT.md, R1).
//
//   npm run coverage -w @feel-system/feel-react [-- --workspace <dir>] [-- --json <archivo>] [-- --no-build]
//
// Rasgos: cada valor de un enum o const del JSON Schema del DSL (`section.type=table`, `field.widget=radio`) y cada
// propiedad cuyo nombre es único en el esquema (`placeholder`). Una propiedad que se llama igual en varios sitios
// (`label`, `type`) solo cuenta por sus valores: sin el contexto no se sabe de cuál es. TODOs: los tipos de
// src/lib/todos.js, sobre lo que genera `feel-react build` para cada app (sin instalar nada).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { FIXTURE_WORKSPACE, appDir, feelReact, fixtureWorkspace } from '../test/helpers.js';
import { KINDS, todoInventory } from '../src/lib/todos.js';

const require = createRequire(import.meta.url);
const SCHEMA_DIR = path.join(path.dirname(require.resolve('@feel-system/feel-core/package.json')), 'assets', 'core', 'schema');
const COMBINATORS = ['oneOf', 'anyOf', 'allOf', 'if', 'then', 'else', 'items', 'additionalProperties', 'not'];

/** Valores de enum o const de un esquema (también dentro de oneOf/anyOf/items). */
function enumValues(schema, out = new Set()) {
  if (!schema || typeof schema !== 'object') return out;
  for (const value of schema.enum ?? []) if (typeof value !== 'object') out.add(String(value));
  if ('const' in schema && typeof schema.const !== 'object') out.add(String(schema.const));
  for (const key of ['oneOf', 'anyOf', 'items']) {
    const next = schema[key];
    for (const part of Array.isArray(next) ? next : next ? [next] : []) enumValues(part, out);
  }
  return out;
}

/** Rasgos del DSL leídos de los JSON Schema: `{ values: Map<id, {ctx, prop, value}>, props: Map<prop, Set<ctx>> }`. */
export function schemaFeatures(schemaDir = SCHEMA_DIR) {
  const values = new Map();
  const props = new Map();
  const walk = (schema, ctx) => {
    if (!schema || typeof schema !== 'object') return;
    if (Array.isArray(schema)) return schema.forEach((part) => walk(part, ctx));
    for (const [prop, sub] of Object.entries(schema.properties ?? {})) {
      if (!props.has(prop)) props.set(prop, new Set());
      props.get(prop).add(ctx);
      for (const value of enumValues(sub)) values.set(`${ctx}.${prop}=${value}`, { ctx, prop, value });
      walk(sub, `${ctx}.${prop}`);
    }
    for (const key of COMBINATORS) if (schema[key]) walk(schema[key], ctx);
  };
  for (const file of fs.readdirSync(schemaDir).filter((name) => name.endsWith('.schema.json')).sort()) {
    const schema = JSON.parse(fs.readFileSync(path.join(schemaDir, file), 'utf8'));
    const base = file.replace('.schema.json', '');
    walk(schema, base);
    for (const [name, def] of Object.entries(schema.definitions ?? schema.$defs ?? {})) walk(def, name);
  }
  return { values, props };
}

/** Claves y pares clave=valor que usa una app del workspace (sus YAML, sin los catálogos de i18n). */
export function specUsage(appSpecDir) {
  const keys = new Set();
  const pairs = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      keys.add(key);
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== null && typeof item !== 'object') pairs.add(`${key}=${item}`);
      }
      visit(value);
    }
  };
  for (const file of fs.readdirSync(appSpecDir, { recursive: true })) {
    if (!/\.ya?ml$/.test(file) || file.split(/[\\/]/).includes('i18n') || file.split(/[\\/]/)[0].startsWith('.')) continue;
    visit(YAML.parse(fs.readFileSync(path.join(appSpecDir, file), 'utf8')));
  }
  return { keys, pairs };
}

/**
 * Lo que ninguna sonda ejerce a propósito: el patrón y por qué (P1 de PLAN-ROBUSTEZ-SPA.md). test/coverage.test.js falla si un rasgo se
 * queda sin sonda y sin motivo, o si un motivo ya sobra.
 */
export const EXEMPT = [
  { match: /^app\.design\./, why: 'notas de los archivos de Figma para el agente de diseño: no generan código' },
  { match: /^app\.fidelity(\.|$)/, why: 'umbrales de la puerta de fidelidad: sin frames de Figma no mide; lo prueban fidelity.test.js y feel-core' },
  { match: /^reference\.states\./, why: 'estados dibujados en Figma: los mide la puerta de fidelidad; los prueba feel-core' },
  { match: /^needs\./, why: 'un dato sin contrato (OBL-DATA-NEED) impide generar: no llega a ninguna app' },
  { match: /^app\.feel=0\.1$/, why: 'la app shop de test/helpers.js sigue en 0.1' },
  { match: /^layout\.regions\.collapse\.below=(640|1280)$/, why: 'el mismo código que 768 y 1024 con otra clase; lo prueba layout.test.js de feel-core' },
  { match: /^app\.motion\.level=none$/, why: 'es no emitir nada, como las apps sin motion; lo prueba motion.test.js de feel-core' }
];
export const EXEMPT_TODOS = {
  'action-needs': 'un dato sin contrato (OBL-DATA-NEED) impide generar',
  'download-needs': 'un dato sin contrato (OBL-DATA-NEED) impide generar',
  'client-state': 'un estado o un campo que no existe es un error del validador (REF-STATE)'
};
export const exemption = (id) => EXEMPT.find((e) => e.match.test(id))?.why ?? null;

const appsOf = (ws) => fs.readdirSync(path.join(ws, 'specs'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(ws, 'specs', entry.name, 'app.feel.yaml')))
  .map((entry) => entry.name)
  .sort();

/** La matriz: rasgos y tipos de TODO, cada uno con las apps que lo cubren. */
export function coverage(workspace = FIXTURE_WORKSPACE, { build = true } = {}) {
  const { values, props } = schemaFeatures();
  const apps = appsOf(workspace);
  const usage = Object.fromEntries(apps.map((app) => [app, specUsage(path.join(workspace, 'specs', app))]));
  const features = [];
  for (const [id, { prop, value }] of values) {
    features.push({ id, apps: apps.filter((app) => usage[app].pairs.has(`${prop}=${value}`)) });
  }
  for (const [prop, contexts] of props) {
    if (contexts.size !== 1) continue;
    features.push({ id: `${[...contexts][0]}.${prop}`, apps: apps.filter((app) => usage[app].keys.has(prop)) });
  }
  // Lo de `mobile` solo lo genera feel-expo: no es un hueco de feel-react.
  features.splice(0, features.length, ...features.filter((f) => !/mobile/i.test(f.id)));
  features.sort((a, b) => a.id.localeCompare(b.id));

  const todos = Object.fromEntries(KINDS.map((kind) => [kind.id, { where: kind.where, apps: [] }]));
  todos.other = { where: '(sin tipo: añadirlo a src/lib/todos.js)', apps: [] };
  const failed = [];
  if (build) {
    for (const app of apps) {
      let ws;
      try {
        ws = fixtureWorkspace({ source: workspace, app });
        const built = feelReact(ws, 'build', app, '--defaults');
        if (built.status !== 0) throw new Error(built.out.slice(-2000));
        for (const kind of Object.keys(todoInventory(appDir(ws, app)).byKind)) todos[kind].apps.push(app);
      } catch (error) {
        failed.push({ app, error: error.message.slice(0, 2000) });
      } finally {
        if (ws) fs.rmSync(ws, { recursive: true, force: true });
      }
    }
  }
  return { workspace, apps, features, todos, failed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = (name) => {
    const index = process.argv.indexOf(`--${name}`);
    return index > 0 ? process.argv[index + 1] : undefined;
  };
  const workspace = path.resolve(option('workspace') ?? FIXTURE_WORKSPACE);
  const result = coverage(workspace, { build: !process.argv.includes('--no-build') });
  console.log(`Apps en ${workspace}: ${result.apps.join(', ')}\n`);

  const alone = result.features.filter((f) => f.apps.length === 0);
  const uncovered = alone.filter((f) => !exemption(f.id));
  const byGroup = new Map();
  for (const { id } of uncovered) {
    const cut = id.includes('=') ? id.indexOf('=') : id.lastIndexOf('.');
    const group = id.slice(0, cut);
    byGroup.set(group, [...(byGroup.get(group) ?? []), id.slice(cut + 1)]);
  }
  console.log(`Rasgos del DSL: ${result.features.length - alone.length} de ${result.features.length} con sonda, ${alone.length - uncovered.length} exentos con su motivo. SIN SONDA: ${uncovered.length || 'ninguno'}`);
  for (const [group, ids] of [...byGroup].sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${group}: ${ids.join(', ')}`);

  if (!process.argv.includes('--no-build')) {
    const todoRows = Object.entries(result.todos);
    const hit = todoRows.filter(([, t]) => t.apps.length);
    console.log(`\nTipos de TODO(feel): ${hit.length} de ${KINDS.length} emitidos.`);
    for (const [id, t] of todoRows) {
      if (id === 'other' && !t.apps.length) continue;
      console.log(`  ${t.apps.length ? 'emitido  ' : EXEMPT_TODOS[id] ? 'exento   ' : 'SIN SONDA'}  ${id.padEnd(22)} ${t.apps.length ? `← ${t.apps.join(', ')}` : (EXEMPT_TODOS[id] ?? t.where)}`);
    }
    for (const { app, error } of result.failed) console.log(`\nAVISO: ${app} no se pudo generar:\n${error}`);
  }
  const json = option('json');
  if (json) {
    fs.writeFileSync(path.resolve(json), `${JSON.stringify(result, null, 2)}\n`);
    console.log(`\nmatriz: ${path.resolve(json)}`);
  }
  if (result.failed.length) process.exitCode = 1;
}
