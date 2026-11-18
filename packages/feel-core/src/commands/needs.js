import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { loadContract } from '../lib/contracts.js';
import { collectNeeds, groupByService } from '../lib/needs.js';
import { isProvisional } from '../lib/provisional.js';

export const NEEDS_FILE = 'API-NEEDS.md';

const ACCESS = { read: 'lectura', write: 'escritura' };
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const list = (items) => (items?.length ? items.map((i) => `\`${i}\``).join(', ') : '—');

/** Contratos provisionales de la app (feel contract fake) con sus operaciones: la propuesta para el backend. */
function provisionalContracts(root, model) {
  return (model.manifest.data?.contracts ?? [])
    .map((service) => loadContract(root, service))
    .filter((contract) => !contract.error && isProvisional(contract.doc))
    .map((contract) => ({
      service: contract.service,
      file: path.relative(root, contract.file).split(path.sep).join('/'),
      operations: [...contract.operations].map(([id, op]) => ({ id, method: op.method, path: op.path, need: op.operation['x-feel-need'] ?? {} }))
    }));
}

function renderProvisional(provisionals) {
  const lines = [
    '## Contratos provisionales (propuesta)',
    '',
    'El front ya se desarrolla contra estos contratos, derivados de las demandas con `feel contract fake`: son',
    '**lo que la interfaz espera**. Implementadlos (o decid en qué difiere el real); cuando el contrato del backend',
    'llegue, `/feel-sync-contract` lo sustituye y remapea cada operación.',
    ''
  ];
  for (const { service, file, operations } of provisionals) {
    lines.push(`### ${service} — \`${file}\``, '', '| Operación | Método y ruta | Para qué | Dónde |', '|---|---|---|---|');
    for (const op of operations) lines.push(`| \`${op.id}\` | \`${op.method} ${op.path}\` | ${cell(op.need.description)} | ${cell(op.need.where)} |`);
    lines.push('');
  }
  return lines;
}

function renderMarkdown(model, groups, provisionals) {
  const title = model.manifest.data?.app?.title ?? model.name;
  const lines = [
    `# API-NEEDS — ${title}`,
    '',
    `<!-- feel:derived Se regenera con \`feel needs ${model.name}\`. No se edita a mano: se cambia el diseño. -->`,
    '',
    'Datos que la interfaz necesita y que **ningún contrato de `contracts/` ofrece todavía**. Cada fila es una',
    'sección o una acción del diseño que declara `needs` en lugar de `operation`. Cuando el backend publique el',
    'contrato (`feel contract add`), `/feel-sync-contract` sustituye cada demanda por su operación.',
    '',
    'Si el backend es keel, este documento es la entrada de `/keel-design` para los casos de uso que faltan.',
    ''
  ];
  for (const [service, needs] of groups) {
    lines.push(`## ${service ?? 'Sin servicio asignado'}`, '');
    lines.push('| Página | Dónde | Acceso | Qué necesita | Envía | Recibe | Diseño |', '|---|---|---|---|---|---|---|');
    for (const need of needs) {
      const design = need.figma ? `[Figma](${need.figma})` : '—';
      lines.push(
        `| \`${need.module}/${need.page}\` | \`${cell(need.where)}\` | ${ACCESS[need.access]} | ${cell(need.description)}` +
          `${need.notes ? `<br>${cell(need.notes)}` : ''} | ${list(need.input)} | ${list(need.output)} | ${design} |`
      );
    }
    lines.push('');
  }
  if (provisionals.length) lines.push(...renderProvisional(provisionals));
  return lines.join('\n');
}

/** Lista las demandas de datos y los contratos provisionales de una app y los deja en specs/<app>/API-NEEDS.md. */
export function needs(target) {
  const root = requireWorkspace();
  const model = loadApp(resolveAppDir(root, target, { how: 'feel needs <app>' }));
  const file = path.join(model.dir, NEEDS_FILE);
  const relative = path.relative(root, file).split(path.sep).join('/');
  const found = collectNeeds(model);
  const provisionals = provisionalContracts(root, model);

  if (found.length === 0 && provisionals.length === 0) {
    if (fs.existsSync(file)) {
      fs.rmSync(file);
      console.log(`  ${pc.red('-')} ${relative} ${pc.dim('(ya no quedan demandas)')}`);
    }
    console.log(pc.green(`✔ ${model.name} no tiene demandas de datos pendientes: todo sale de contracts/.`));
    return;
  }

  const groups = groupByService(found);
  for (const [service, items] of groups) {
    console.log(pc.bold(service ?? 'sin servicio asignado'));
    for (const need of items) {
      console.log(`  ${pc.cyan('○')} ${need.module}/${need.page} ${pc.dim(need.where)} ${pc.dim(`(${ACCESS[need.access]})`)}`);
      console.log(`    ${need.description}`);
    }
  }
  for (const { service, operations } of provisionals) {
    console.log(`${pc.bold(service)} ${pc.yellow('(contrato provisional)')}`);
    for (const op of operations) console.log(`  ${pc.yellow('◇')} ${service}.${op.id} ${pc.dim(`${op.method} ${op.path}`)}`);
  }

  fs.writeFileSync(file, renderMarkdown(model, groups, provisionals));
  console.log(`\n  ${pc.green('+')} ${relative}`);
  const parts = [
    found.length ? `${found.length} demanda(s) de datos en ${groups.length} servicio(s)` : null,
    provisionals.length ? `${provisionals.length} contrato(s) provisional(es) por confirmar` : null
  ].filter(Boolean);
  console.log(pc.yellow(`! ${parts.join(' y ')}: entrega ${relative} al equipo de backend.`));
}
