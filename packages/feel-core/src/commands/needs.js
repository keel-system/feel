import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { collectNeeds, groupByService } from '../lib/needs.js';

export const NEEDS_FILE = 'API-NEEDS.md';

const ACCESS = { read: 'lectura', write: 'escritura' };
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const list = (items) => (items?.length ? items.map((i) => `\`${i}\``).join(', ') : '—');

function renderMarkdown(model, groups) {
  const title = model.manifest.data?.app?.title ?? model.name;
  const lines = [
    `# API-NEEDS — ${title}`,
    '',
    `<!-- feel:derived Se regenera con \`feel needs ${model.name}\`. No se edita a mano: se cambia el diseño. -->`,
    '',
    'Datos que la interfaz necesita y que **ningún contrato de `contracts/` ofrece todavía**. Cada fila es una',
    'sección o una acción del diseño que declara `needs` en lugar de `operation`. Cuando el backend publique el',
    'contrato (`feel contract add`), `/feel-consume` sustituye cada demanda por su operación.',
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
  return lines.join('\n');
}

/** Lista las demandas de datos de una app y las deja en specs/<app>/API-NEEDS.md. */
export function needs(target) {
  const root = requireWorkspace();
  const model = loadApp(resolveAppDir(root, target, { how: 'feel needs <app>' }));
  const file = path.join(model.dir, NEEDS_FILE);
  const relative = path.relative(root, file).split(path.sep).join('/');
  const found = collectNeeds(model);

  if (found.length === 0) {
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

  fs.writeFileSync(file, renderMarkdown(model, groups));
  console.log(`\n  ${pc.green('+')} ${relative}`);
  console.log(pc.yellow(`! ${found.length} demanda(s) de datos en ${groups.length} servicio(s): entrega ${relative} al equipo de backend.`));
}
