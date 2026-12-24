// EVOLUTION.md: lo que cambió en el diseño desde la última generación, traducido a los archivos
// del proyecto que el agente tiene que revisar. Lo escribe `build --refresh` y lo consume la skill:
// cada refresh añade una entrada al final; el agente borra el archivo cuando lo ha resuelto.
//
// Las rutas y el nombre del generador son de un `target` (REACT_TARGET por defecto): feel-expo pasa el suyo
// (pantallas en lugar de páginas, navegadores generados en lugar de vistas de layout) y comparte el resto.

import { hookName, pageHookFile } from '../scaffold/pages.js';
import { layoutFile, pageFile } from '../scaffold/render.js';

export const EVOLUTION_FILE = 'EVOLUTION.md';

/**
 * Lo que una entrada nombra del proyecto de un generador: la vista de una página, el archivo de un layout (y si es
 * una vista del agente o un archivo del generador), el tema y el archivo de la navegación.
 */
export const REACT_TARGET = {
  generator: 'feel-react',
  page: pageFile,
  layout: layoutFile,
  layoutSeeded: true,
  theme: 'src/app/theme/theme.css',
  navigation: 'src/common/navigation.gen.ts'
};

const pageOf = (id) => {
  const [module, name] = id.split('/');
  return { id, module, name };
};
const layoutOf = (key) => {
  const [scope, name] = key.split('/');
  return { scope, name };
};
const code = (text) => `\`${text}\``;
const sectionLabel = (s) => `${code(s.id)} (${s.type ?? 'section'}, ${code(s.where)})`;

function pageChanges(change, target) {
  const page = pageOf(change.id);
  const lines = [];
  const hook = code(pageHookFile(page));
  for (const s of change.sections.added) {
    const how =
      s.type === 'custom'
        ? `implement the seeded stub ${code(`src/modules/${page.module}/components/${s.id}/${s.id}.tsx`)} (if it reads an operation, with its hook ${code(hookName(s))} from ${hook})`
        : `compose it with ${code(hookName(s))} from ${hook}`;
    lines.push(`  - New section ${sectionLabel(s)}: ${how}.`);
  }
  for (const s of change.sections.removed) lines.push(`  - Removed section ${sectionLabel(s)}: delete its markup; its hook no longer exists.`);
  for (const s of change.sections.changed) lines.push(`  - Changed section ${sectionLabel(s)}: check fields, columns, actions and texts against ${code(hookName(s))}.`);
  if (change.path) lines.push(`  - Route ${code(change.path.from)} → ${code(change.path.to)}: typed links were regenerated; fix any link written by hand.`);
  if (change.layout) lines.push(`  - Layout ${code(change.layout.from ?? 'none')} → ${code(change.layout.to ?? 'none')}.`);
  if (change.access) lines.push('  - Access or roles changed: the route guard was regenerated; check role-dependent markup.');
  if (change.other) lines.push('  - The page spec changed (title, params, modals…): check the view against the spec.');
  return [`- ${code(change.id)} → ${code(target.page(page))}`, ...lines];
}

/** Un servicio cuyo contrato cambió: la capa src/api ya se regeneró; las vistas de esas páginas, no. */
function contractChanges({ service, status, operations }) {
  const pages = (list) => list.map((p) => code(p)).join(', ');
  const lines = [];
  if (status?.to === 'real') lines.push(`  - The provisional contract was replaced by the backend's: the API layer and the mocks were regenerated from it.`);
  if (status?.to === 'provisional') lines.push('  - The contract is now provisional (`feel contract fake`): the app runs against a proposal, not the backend.');
  for (const op of operations.changed) lines.push(`  - ${code(`${service}.${op.id}`)} changed (fields, types or response): check ${pages(op.pages)} against the regenerated types.`);
  for (const op of operations.added) lines.push(`  - ${code(`${service}.${op.id}`)} is now used by ${pages(op.pages)}.`);
  for (const op of operations.removed) lines.push(`  - ${code(`${service}.${op.id}`)} is no longer used (it was used by ${pages(op.pages)}).`);
  return [`- ${code(service)}`, ...lines];
}

/**
 * Entrada de EVOLUTION.md para un refresh, o null si no hay nada que el agente deba revisar.
 * `diff` es el de `diffDesign`; `plan`, el de `planMaterialize`.
 */
export function evolutionEntry({ diff, plan, version, date = new Date(), target = REACT_TARGET }) {
  const blocks = [];
  const add = (title, lines) => {
    if (lines.length) blocks.push(`### ${title}\n\n${lines.join('\n')}`);
  };

  if (diff.known) {
    add(
      'New pages',
      diff.pages.added.map((id) => `- ${code(id)} → ${code(target.page(pageOf(id)))} was seeded: compose it from its Figma reference.`)
    );
    add('Changed pages', diff.pages.changed.flatMap((change) => pageChanges(change, target)));
    add(
      'Removed pages',
      diff.pages.removed.map(
        (id) => `- ${code(id)}: its route is gone. Delete ${code(`src/modules/${pageOf(id).module}/pages/${pageOf(id).name}/`)} if nothing else uses it.`
      )
    );
    add('Layouts', [
      ...diff.layouts.added.map((k) =>
        target.layoutSeeded
          ? `- New ${code(k)} → ${code(target.layout(layoutOf(k)))} was seeded.`
          : `- New ${code(k)} → its navigator ${code(target.layout(layoutOf(k)))} was generated: check the shell (theme, navigation menu) against its frame.`
      ),
      ...diff.layouts.changed.map((k) =>
        target.layoutSeeded
          ? `- Changed ${code(k)} → check the regions of ${code(target.layout(layoutOf(k)))}.`
          : `- Changed ${code(k)} → its navigator ${code(target.layout(layoutOf(k)))} was regenerated: check the shell against its frame.`
      ),
      ...diff.layouts.removed.map((k) =>
        target.layoutSeeded ? `- Removed ${code(k)} → delete ${code(target.layout(layoutOf(k)))} if nothing else uses it.` : `- Removed ${code(k)}: its navigator is gone.`
      )
    ]);
    add('Modules', [
      ...diff.modules.added.map((m) => `- New module ${code(m)} (${code(`src/modules/${m}/`)}).`),
      ...diff.modules.changed.map((m) => `- Module ${code(m)} changed (base path, access or title).`),
      ...diff.modules.removed.map((m) => `- Module ${code(m)} was removed: delete what is left in ${code(`src/modules/${m}/`)}.`)
    ]);
    add('Contracts', (diff.contracts ?? []).flatMap(contractChanges));
    add('App', [
      ...(diff.app ? [`- App manifest changed (title, theme, routing or contracts): check ${code(target.theme)} and the shell.`] : []),
      ...(diff.navigation ? [`- Navigation changed: ${code(target.navigation)} was regenerated; check layouts that render it.`] : [])
    ]);
  } else {
    blocks.push('_No design snapshot from the previous generation: only file-level changes are listed._');
  }

  add(
    'Agent files whose seed changed',
    plan.reseeded.map((f) => `- ${code(f)}: the generator would seed it differently now; reconcile your version.`)
  );
  add(
    'Generated files edited by hand (not overwritten)',
    plan.conflicts.map((f) => `- ${code(f)}: move the edit to a file without the \`@generated\` header, then \`${target.generator} build --refresh --force\`.`)
  );
  add(
    'Files the design no longer produces, edited by hand',
    plan.modifiedOrphans.map((f) => `- ${code(f)}: delete it or keep it as your own code.`)
  );

  const meaningful = blocks.filter((b) => b.startsWith('###'));
  if (meaningful.length === 0) return null;
  return `## Refresh ${date.toISOString().slice(0, 10)} — ${target.generator} ${version}\n\n${blocks.join('\n\n')}\n`;
}

export function evolutionHeader(app, target = REACT_TARGET) {
  return `# Evolution of ${app}

What changed in \`specs/${app}\` since each \`${target.generator} build --refresh\`, and which files are yours to update.
Generated files were already rewritten. Work through every entry, run the quality gates, then delete this file.
`;
}
