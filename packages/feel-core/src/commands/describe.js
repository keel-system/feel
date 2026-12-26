import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { effectiveLayout, fullRoute, loadApp, resolveAppDir, walkSections } from '../lib/app.js';
import { loadContract } from '../lib/contracts.js';
import { coveredFrames, designFiles } from '../lib/coverage.js';
import { isProvisional } from '../lib/provisional.js';
import { buildAppModel } from '../gen/model.js';
import { motionSections } from '../gen/motion.js';

const STATUS = { ready: pc.green('ready'), review: pc.yellow('review'), draft: pc.dim('draft') };
const SOURCE = { page: 'página', module: 'módulo', app: 'app' };

/** Operaciones y demandas que usa una página, para mostrarlas bajo ella. */
function pageOperations(page) {
  const ops = new Set();
  const need = (n) => ops.add(pc.yellow(`needs:${n.service ?? '?'}`));
  walkSections(page, (section) => {
    if (section.operation) ops.add(section.operation);
    if (section.needs) need(section.needs);
    for (const a of [...(section.actions ?? []), ...(section.rowActions ?? [])]) {
      if (a.operation) ops.add(a.operation);
      if (a.needs) need(a.needs);
    }
  });
  return [...ops];
}

/** El movimiento de la app (D19): nivel, cómo se navega y para qué. */
const motionText = ({ level, navigation, why }) => [level, navigation ? `navegar: ${navigation}` : null, why].filter(Boolean).join(' · ');

/** Lo que declara una página: cómo entra ella y qué secciones entran o continúan. */
function pageMotionText(page) {
  const own = page.motion?.enter ? [`entra con ${page.motion.enter}`] : [];
  return [...own, ...motionSections(page).filter((s) => s.enter || s.shared).map((s) => (s.shared ? `${s.id} continúa (${s.shared})` : `${s.id} entra con ${s.enter}`))].join(', ');
}

const KIND = { page: 'página', layout: 'layout', region: 'región', modal: 'modal', section: 'sección', action: 'acción', excluded: 'descartado' };

/**
 * Los frames de Figma que ya cita el spec, por archivo: lo que la siguiente entrega no tiene que volver a
 * inventariar. Los archivos de la app (design.figma y design.files) van primero, aunque aún no citen nada.
 */
function describeFrames(model, app) {
  const covered = coveredFrames(model);
  const files = designFiles(app);
  const known = new Set(files.map((f) => f.fileKey));
  console.log(`${pc.bold(app.app?.title ?? model.name)} ${pc.dim('· frames de Figma que cita el spec')}`);
  const print = (fileKey, label) => {
    const items = covered.get(fileKey) ?? [];
    console.log(`\n${pc.bold(fileKey)} ${label}`);
    if (!items.length) console.log(pc.dim('  (ningún frame todavía)'));
    for (const item of items) {
      const line = `  ${KIND[item.kind].padEnd(11)} ${item.nodeId.padEnd(12)} ${item.ref}`;
      console.log(item.kind === 'excluded' ? pc.dim(line) : line);
    }
  };
  for (const file of files) print(file.fileKey, pc.dim(`${file.scope ?? ''} · ${file.figma}`));
  for (const fileKey of covered.keys()) if (!known.has(fileKey)) print(fileKey, pc.yellow('no es de la app: regístralo con feel design add'));
  console.log(pc.dim('\nUn frame que no esté aquí está por inventariar.'));
}

/**
 * Resume una app como árbol: módulos, páginas con su ruta, estado, referencia de diseño, layout
 * efectivo (y de dónde sale) y operaciones; al final, qué cubre cada layout. Con `frames`, en su lugar,
 * los frames de Figma que ya cita el spec.
 */
export function describe(target, { frames = false } = {}) {
  const root = requireWorkspace();
  const model = loadApp(resolveAppDir(root, target, { how: 'feel describe <app>' }));
  const app = model.manifest.data;
  if (!app) throw new Error(`${model.manifest.file}: ${model.manifest.error}`);
  if (frames) return describeFrames(model, app);

  console.log(`${pc.bold(app.app?.title ?? model.name)} ${pc.dim(`(${model.name}, DSL feel ${app.feel})`)}`);
  if (app.design?.figma) {
    const excluded = app.design.excluded?.length ? pc.dim(` · ${app.design.excluded.length} frame(s) descartado(s)`) : '';
    console.log(`  figma: ${app.design.figma}${excluded}`);
  }
  if (app.contracts?.length) {
    const label = (service) => {
      const contract = loadContract(root, service);
      return !contract.error && isProvisional(contract.doc) ? `${service} ${pc.yellow('(provisional)')}` : service;
    };
    console.log(`  contratos: ${app.contracts.map(label).join(', ')}`);
  }
  const routing = app.routing ?? {};
  const dash = pc.dim('—');
  console.log(`  home: ${routing.home ?? dash} · login: ${routing.login ?? dash} · notFound: ${routing.notFound ?? dash}`);

  if (app.motion) console.log(`  movimiento: ${motionText(app.motion)}`);

  // Cobertura: layout → { scope, uses: Map<módulo, nº páginas> }. Los del módulo tapan a los de la app.
  const coverage = new Map();
  const keyOf = (scope, name) => `${scope}:${name}`;
  for (const l of model.layouts) coverage.set(keyOf('app', l.name), { name: l.name, scope: 'app', uses: new Map() });
  for (const m of model.modules) {
    for (const l of m.layouts) coverage.set(keyOf(m.name, l.name), { name: l.name, scope: m.name, uses: new Map() });
  }
  const unlaid = [];

  console.log(`\n${pc.bold('app')} ${pc.dim(`layout por defecto: ${routing.layout ?? '—'}`)}`);
  model.modules.forEach((module, mi) => {
    const lastModule = mi === model.modules.length - 1;
    const data = module.data ?? {};
    const branch = lastModule ? '└─' : '├─';
    const stem = lastModule ? '   ' : '│  ';
    const own = module.layouts.length ? pc.dim(` · layouts propios: ${module.layouts.map((l) => l.name).join(', ')}`) : '';
    console.log(`${branch} ${pc.bold(module.name)} ${pc.dim(`${data.basePath ?? ''}${data.access ? ` · ${data.access}` : ''}`)}${own}`);

    module.pages.forEach((page, pi) => {
      const lastPage = pi === module.pages.length - 1;
      const leaf = `${stem}${lastPage ? '└─' : '├─'}`;
      const under = `${stem}${lastPage ? '   ' : '│  '}   `;
      const p = page.data;
      if (!p) {
        console.log(`${leaf} ${pc.red('✖')} ${page.name} ${pc.red(page.error)}`);
        return;
      }

      const layout = effectiveLayout(p, data, app);
      let layoutText = pc.yellow('sin layout');
      if (layout.name === 'none') {
        layoutText = pc.dim('sin layout (none)');
        unlaid.push(`${module.name}/${page.name}`);
      } else if (layout.name) {
        const target = coverage.get(keyOf(module.name, layout.name)) ?? coverage.get(keyOf('app', layout.name));
        if (target) {
          target.uses.set(module.name, (target.uses.get(module.name) ?? 0) + 1);
          layoutText = `${layout.name} ${pc.dim(`← ${SOURCE[layout.source]}`)}`;
        } else {
          layoutText = pc.red(`${layout.name} (no existe)`);
        }
      }

      const ref = p.reference?.figma ? 'figma' : p.reference?.image ? 'imagen' : pc.yellow('sin referencia');
      const route = fullRoute(data.basePath, p.route);
      console.log(`${leaf} ${page.name.padEnd(22)} ${route.padEnd(26)} ${STATUS[p.status ?? 'draft']} · ${ref} · ${layoutText}`);
      const modals = (p.modals ?? []).map((m) => m.id);
      if (modals.length) console.log(pc.dim(`${under}modales: ${modals.join(', ')}`));
      const moves = pageMotionText(p);
      if (moves) console.log(pc.dim(`${under}movimiento: ${moves}`));
      const ops = pageOperations(p);
      if (ops.length) console.log(pc.dim(`${under}${ops.join(', ')}`));
    });
  });

  console.log(`\n${pc.bold('Cobertura de layouts')}`);
  for (const { name, scope, uses } of coverage.values()) {
    const where = scope === 'app' ? 'app' : `módulo ${scope}`;
    const used = [...uses].map(([m, n]) => `${m} (${n})`).join(', ');
    console.log(`  ${name.padEnd(14)} ${pc.dim(where.padEnd(18))} ${used || pc.yellow('sin uso')}`);
  }
  if (unlaid.length) console.log(`  ${'none'.padEnd(14)} ${pc.dim(''.padEnd(18))} ${unlaid.join(', ')}`);
  describeMobile(root, model);
}

const MOBILE_SOURCE = { layout: 'declarada en el layout', app: 'mobile de la app', heuristic: 'heurística' };

/** La navegación móvil de cada layout (D11): la declarada o la que decide la heurística, con sus entradas. */
function describeMobile(root, loaded) {
  let model;
  try {
    model = buildAppModel({ root, appDir: loaded.dir });
  } catch {
    return; // un diseño que no se puede modelar: feel validate dice por qué
  }
  console.log(`
${pc.bold('Navegación móvil')} ${pc.dim('(feel-expo)')}`);
  for (const layout of model.layouts) {
    const { kind, source, tabs, outside } = layout.mobile;
    const where = layout.scope === 'app' ? 'app' : `módulo ${layout.scope}`;
    const entries = kind === 'tabs' ? tabs : kind === 'drawer' ? [...tabs, ...outside] : [];
    const list = entries.length ? ` · ${entries.map((e) => e.module).join(', ')}` : '';
    const lost = kind === 'tabs' && outside.length ? pc.yellow(` · sin pestaña: ${outside.map((e) => e.module).join(', ')}`) : '';
    console.log(`  ${layout.name.padEnd(14)} ${pc.dim(where.padEnd(18))} ${kind}${pc.dim(` (${MOBILE_SOURCE[source]})${list}`)}${lost}`);
  }
  const push = model.mobile.push;
  if (push) {
    const unregister = push.unregister ? ` · borra con ${push.unregister}` : '';
    console.log(`  ${'push'.padEnd(14)} ${pc.dim('app'.padEnd(18))} ${push.register}${pc.dim(` · permiso: ${PUSH_ASK[push.ask]}${unregister}`)}`);
  }
}

const PUSH_ASK = { signIn: 'al abrir la sesión', launch: 'al arrancar', manual: 'lo pide una pantalla' };
