// El visor como plano del proyecto: la vista «Proyecto» (carpetas, rutas, accesos, datos, estado, lo que queda por
// resolver) y, en cada página, el panel «Cómo se construye». Pinta el plano de gen/blueprint.js (las decisiones,
// del mismo modelo con el que se genera) y los planes que dejan los generadores (lib/plans.js: archivos y dueños).
//
// Regla: el visor no calla nada del spec. Cada pieza pinta a su manera las claves que conoce y `facts` enseña el
// resto tal cual, con su nombre del DSL: una clave nueva del DSL sale en el visor desde el primer día. Lo vigila
// feel-react/test/plan.test.js.

import { changeText } from '../gen/approval.js';
import { PLANNERS } from './assets.js';
import { esc, moduleFolders, named, pageHash } from './preview-html.js';

const SOURCE = { page: 'lo declara la página', module: 'heredado del módulo', app: 'heredado de la app', default: 'por defecto' };
const OWNER = { generator: 'generador', agent: 'agente' };

/** Qué ejecutar para ver los archivos de un proyecto: vale cualquier generador que sepa planearlo. */
const planCommands = (app) => PLANNERS.map((generator) => `<code>${esc(generator)} plan ${esc(app)}</code>`).join(' o ');

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const code = (v) => `<code>${esc(v)}</code>`;
const muted = (text) => `<small class="fp-muted">${text}</small>`;
const pageLink = (id) => `<a class="link" href="${pageHash(...id.split('/'))}">${esc(id)}</a>`;
const list = (items, empty = '—') => (items.length ? items.join(', ') : empty);

// ── Valores del spec como texto ─────────────────────────────────────────────────

const OPERATORS = { eq: '=', ne: '≠', in: 'es uno de', has: 'contiene' };
const isCondition = (v) => isObject(v) && ('when' in v || 'all' in v || 'any' in v || 'not' in v);

/** Cuánto dura un estado de cliente, por su persist. */
const PERSISTS = { none: 'no: se pierde al recargar', session: 'hasta cerrar la pestaña', local: 'entre visitas' };

/** Una condición del DSL (`{ when: form.type, eq: x }`, all, any, not) en una frase, ya escapada. */
export function conditionText(c) {
  if (!isCondition(c)) return valueText(c);
  const group = (items, word) => items.map((i) => (isCondition(i) && ('all' in i || 'any' in i) ? `(${conditionText(i)})` : conditionText(i))).join(` ${word} `);
  if (Array.isArray(c.all)) return group(c.all, 'y');
  if (Array.isArray(c.any)) return group(c.any, 'o');
  if ('not' in c) return `no (${conditionText(c.not)})`;
  const op = Object.keys(OPERATORS).find((name) => name in c);
  if (op) return `${code(c.when)} ${OPERATORS[op]} ${valueText(c[op])}`;
  return `${code(c.when)} ${c.empty === false ? 'no está vacío' : 'está vacío'}`;
}

/** Cualquier valor del spec en una línea, ya escapado. */
export function valueText(value) {
  if (typeof value === 'boolean') return value ? 'sí' : 'no';
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value)) return value.length ? value.map((v) => (isObject(v) ? `{ ${valueText(v)} }` : valueText(v))).join(', ') : '(vacío)';
  if (isCondition(value)) return conditionText(value);
  if (isObject(value)) return Object.entries(value).map(([k, v]) => `${esc(k)}: ${isObject(v) && !isCondition(v) ? `{ ${valueText(v)} }` : valueText(v)}`).join(' · ') || '(vacío)';
  return esc(value);
}

const LABELS = {
  operation: 'operación', params: 'parámetros', visible: 'visible si', disabled: 'desactivado si', readonly: 'solo lectura si',
  confirm: 'confirma', style: 'estilo', to: 'lleva a', options: 'opciones', description: 'descripción', content: 'contenido', empty: 'si está vacía',
  sort: 'orden', search: 'búsqueda', pagination: 'paginación', item: 'cada elemento', filters: 'filtros', refresh: 'se refresca', cache: 'caché',
  realtime: 'tiempo real', defaults: 'valores iniciales', unsaved: 'salir con cambios', steps: 'pasos', selection: 'selección', feature: 'flag',
  track: 'evento', rowLink: 'cada fila lleva a', needs: 'espera contrato', source: 'origen', notes: 'notas', optimistic: 'cambio optimista',
  upload: 'subida', document: 'documento', breadcrumb: 'miga', value: 'valor', key: 'clave', reset: 'se vacía al cambiar', set: 'rellena', badge: 'contador', menu: 'submenú', total: 'suma', collapse: 'se pliega', below: 'por debajo de (px)', keep: 'a la vista', into: 'dentro de', param: 'parámetro',
  hidden: 'oculta', toggleable: 'se puede mostrar', sortable: 'ordena', route: 'dirección', kind: 'tipo', format: 'formato', on: 'al terminar', component: 'componente'
};

/** Una operación con su método y su ruta del contrato. */
const operationText = (ref, ctx) => {
  const op = ctx.operations.get(ref);
  return `${code(ref)}${op ? ` ${muted(`${esc(op.method)} ${esc(op.path)}`)}` : ' <small class="fp-need">no está en ningún contrato</small>'}`;
};

/** Las claves de una pieza que no se pintan de otra manera (`done`), una por línea: `[etiqueta, valor]`. */
function facts(spec, done, ctx) {
  const rows = Object.entries(spec ?? {})
    .filter(([key, value]) => !done.includes(key) && value !== undefined)
    .map(([key, value]) => [LABELS[key] ?? key, key === 'operation' ? operationText(value, ctx) : valueText(value)]);
  // reference.variants: los otros anchos a los que el diseño dibuja la pieza. Cada uno se mide contra su frame.
  const variants = spec?.reference?.variants ?? [];
  if (variants.length) {
    rows.push(['otros anchos', variants.map((v) => `<a href="${esc(v.figma)}" target="_blank" rel="noopener">${esc(v.width)} px</a>${v.notes ? ` ${muted(esc(v.notes))}` : ''}`).join(' · ')]);
  }
  // reference.states: los estados que el diseño dibuja aparte, con los pasos que llevan a cada uno.
  const stepText = (step) =>
    step.open !== undefined ? `abrir «${esc(step.open)}»` : step.press !== undefined ? `pulsar «${esc(step.press)}»` : step.check !== undefined ? `marcar «${esc(step.check)}»` : `rellenar «${esc(step.fill)}»${step.value !== undefined ? ` con «${esc(step.value)}»` : ''}`;
  const states = spec?.reference?.states ?? [];
  if (states.length) {
    rows.push(['estados dibujados', states.map((s) => `<a href="${esc(s.figma)}" target="_blank" rel="noopener">${code(s.id)}</a>${s.part ? ` ${muted(esc(s.part))}` : ''}: ${(s.when ?? []).map(stepText).join(', ')}${(s.variants ?? []).length ? ` ${muted('también a')} ${s.variants.map((v) => `<a href="${esc(v.figma)}" target="_blank" rel="noopener">${esc(v.width)} px</a>${v.notes ? ` ${muted(esc(v.notes))}` : ''}`).join(' · ')}` : ''}${s.notes ? ` ${muted(esc(s.notes))}` : ''}`).join('<br>')]);
  }
  return rows;
}

const inline = (rows) => rows.map(([k, v]) => `<span class="fp-fact"><em>${esc(k)}</em> ${v}</span>`).join(' ');
const definition = (rows) => (rows.length ? `<dl class="fp-dl">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '');
const table = (head, rows) =>
  rows.length ? `<div class="fp-scroll"><table class="fp-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';

// ── Una sección ─────────────────────────────────────────────────────────────────

function requiredText(field, rule) {
  if (field.required === true) return ['<b>obligatorio</b>'];
  if (isObject(field.required)) return [`obligatorio si ${conditionText(field.required)}`];
  return rule?.required ? [`<b>obligatorio</b> ${muted('lo exige el contrato')}`] : [];
}

/** Los campos de un formulario o un detalle, con los de sus grupos y filas sangrados bajo ellos. */
function fieldRows(fields, rules, ctx, prefix = '', depth = 0) {
  return (fields ?? []).flatMap((field) => {
    const name = prefix ? `${prefix}.${field.name}` : field.name;
    const rule = rules.find((r) => r.name === name);
    const inside = field.widget === 'repeater' ? fieldRows(field.fields, rule?.rows ?? [], ctx, '', depth + 1) : fieldRows(field.fields, rules, ctx, name, depth + 1);
    return [
      [
        `${'<span class="fp-indent"></span>'.repeat(depth)}${code(field.name)} ${esc(field.label ?? '')}`,
        esc([field.widget, field.type, field.format].filter(Boolean).join(' · ')),
        [...requiredText(field, rule), ...(field.validation ? [valueText(field.validation)] : [])].join('<br>'),
        inline(facts(field, ['name', 'label', 'widget', 'type', 'format', 'required', 'validation', 'fields'], ctx))
      ],
      ...inside
    ];
  });
}

const ACTION_LISTS = { actions: 'sección', rowActions: 'cada fila', bulkActions: 'selección' };

function actionTable(spec, ctx) {
  const rows = Object.entries(ACTION_LISTS).flatMap(([key, where]) =>
    (spec[key] ?? []).map((a) => [esc(a.label ?? a.id), where, esc(a.kind), inline(facts(a, ['label', 'kind', 'reference'], ctx))])
  );
  return table(['Acción', 'En', 'Tipo', 'Qué hace'], rows);
}

/** Lo que el contrato y la URL dicen de una colección: con qué parámetro ordena, busca y pagina. */
function collectionRows(collection) {
  if (!collection) return [];
  const missing = '<span class="fp-need">el contrato no tiene parámetro para esto</span>';
  const line = (part, label) => (part ? [[label, `${part.param ? `contrato ${code(`?${part.param}=`)}` : missing}${part.url ? ` · en la URL ${code(`?${part.url}=`)}` : ''}`]] : []);
  return [...line(collection.sort, 'orden →'), ...line(collection.search, 'búsqueda →'), ...line(collection.paging, 'paginación →')];
}

const SECTION_DONE = ['id', 'type', 'title', 'fields', 'columns', 'tabs', 'reference', ...Object.keys(ACTION_LISTS)];

function sectionDecisions(section, ctx, places) {
  const { spec } = section;
  const where = section.where.startsWith('modals.') ? ` ${muted(`en el modal ${esc(section.where.split('.')[1])}`)}` : section.where.includes('.tabs.') ? ` ${muted(`en la pestaña ${esc(section.where.split('.tabs.').at(-1).split('.')[0])}`)}` : '';
  const code_ = places.map((p) => p?.sections?.[section.where]).filter(Boolean).flatMap((p) => [...(p.hook ? [`lógica en ${code(p.hook)}`] : []), ...(p.file ? [`componente del agente en ${code(p.file)}`] : []), ...(p.component ? [`vista en ${code(p.component)}`] : [])]);
  const body = [
    code_.length ? `<p class="fp-muted">${code_.join(' · ')}</p>` : '',
    definition([
      ...facts(spec, SECTION_DONE, ctx),
      ...collectionRows(section.collection),
      ...(spec.reference?.notes ? [['notas del diseño', esc(spec.reference.notes)]] : []),
      ...(spec.tabs ? [['pestañas', spec.tabs.map((t) => `<b>${esc(t.label)}</b> ${inline(facts(t, ['label'], ctx))}`).join('<br>')]] : [])
    ]),
    table(['Campo', 'Control', 'Reglas', 'Además'], fieldRows(spec.fields, section.rules, ctx)),
    table(['Columna', 'Formato', 'Además'], (spec.columns ?? []).map((c) => [`${code(c.field)} ${esc(c.label ?? '')}`, esc(c.format ?? ''), inline(facts(c, ['field', 'label', 'format'], ctx))])),
    actionTable(spec, ctx)
  ].join('');
  return `<details class="fp-build-section" data-section="${esc(section.where)}" open><summary>${named(section.id, spec.title)} <span class="badge badge-xs">${esc(section.type)}</span>${where}</summary>${body}</details>`;
}

// ── Una página ──────────────────────────────────────────────────────────────────

const destination = (to) => (to ? `va a ${pageLink(to.page)}${to.path ? ` ${code(to.path)}` : ''}` : '<span class="fp-need">la app responde «no encontrado»: no declara a dónde ir</span>');

function accessRows(access) {
  const rows = [['acceso', `${{ authenticated: 'con sesión', public: 'público' }[access.level] ?? ''} ${code(access.level)} ${muted(SOURCE[access.source])}`]];
  if (access.roles.length) rows.push(['roles', `uno de: ${access.roles.map(code).join(', ')} ${muted(SOURCE[access.rolesSource])}`]);
  if (access.permissions.length) rows.push(['permisos', `todos: ${access.permissions.map(code).join(', ')} ${muted(SOURCE[access.permissionsSource])}`]);
  if (access.anonymous) rows.push(['sin sesión', destination(access.anonymous.to)]);
  if (access.denied) rows.push(['sin permiso', destination(access.denied.to)]);
  return rows;
}

const layoutText = (layout) => `${layout.id ? code(layout.id) : 'ninguno'} ${muted(SOURCE[layout.source] ?? 'nadie lo declara')}`;
const todoList = (todos) => (todos.length ? `<ul class="fp-todos">${todos.map((t) => `<li>${code(`${t.file}:${t.line}`)} ${esc(t.text || t.kind)}</li>`).join('')}</ul>` : '');
const planOf = (plan) => `<span class="badge badge-sm">${esc(plan.generator)}</span>`;

const contextOf = (blueprint) => ({ operations: new Map(blueprint.services.flatMap((s) => s.operations.map((op) => [op.ref, op]))) });

const changeList = (changes) => `<ul class="fp-todos fp-changes">${changes.map((c) => `<li>${esc(changeText(c))}</li>`).join('')}</ul>`;

/** Si el plano está aprobado y, si cambió después, qué cambió. */
function approvalCard(approval, app) {
  if (!approval) return '';
  const command = `<code>feel approve ${esc(app)}</code>`;
  const body = {
    none: `<p><span class="badge badge-warning">sin aprobar</span> Cuando estés de acuerdo con lo que enseña el visor, ejecuta ${command}: a partir de ahí, si el diseño cambia, <code>build</code> se detiene hasta que lo revises.</p>`,
    current: `<p><span class="badge badge-success">aprobado</span> el ${esc(approval.approvedAt)}, sin cambios desde entonces.</p>`,
    outdated: `<p><span class="badge badge-warning">por repetir</span> La aprobación es de otra versión de feel y no se puede comparar. Revisa el plano y ejecuta ${command}.</p>`,
    changed: `<p><span class="badge badge-error">cambió después de aprobarse</span> el ${esc(approval.approvedAt)}: ${approval.changes.length} cambio(s). <code>build</code> no genera hasta que ejecutes ${command}.</p>${changeList(approval.changes)}`
  }[approval.state];
  return card('Aprobación', body);
}

/**
 * «Qué se comprobará» de una página, del plan de un generador (`checks`, gen/checks.js): la cobertura de la puerta de
 * fidelidad, pieza por pieza y ancho por ancho, y los casos de aceptación que salen de su spec. Es lo que dirá si la
 * app generada está bien: verlo antes evita generar algo que nadie va a medir.
 */
function renderChecks(plans, id) {
  const plan = plans.find((p) => p.checks);
  if (!plan) return '';
  const who = plans.filter((p) => p.checks).map((p) => p.generator).join(', ');
  // La puerta de fidelidad es de los generadores web; un plan sin ella (móvil) solo aporta sus casos de aceptación.
  const gated = plans.find((p) => p.checks?.fidelity);
  const cover = gated?.checks.fidelity[id];
  const cases = plan.checks.acceptance?.[id] ?? [];
  let fidelity = '';
  if (cover && !cover.frame) fidelity = `<p class="fp-warn">La puerta de fidelidad no medirá esta página. ${esc(cover.reason)}</p>`;
  else if (cover) {
    const cell = (piece, width) => (piece.widths.includes(width) ? '<span class="fp-ok">✓ medida</span>' : `<span class="fp-need">${piece.declared ? 'sin nodo a este ancho' : 'sin nodo'}</span>`);
    const rows = [
      ['<b>la página entera</b>', ...cover.widths.map(() => '<span class="fp-ok">✓ altura y parecido</span>')],
      ...cover.pieces.map((piece) => [esc(piece.label), ...cover.widths.map((width) => cell(piece, width))])
    ];
    const blind = cover.widths.filter((width) => !cover.pieces.some((piece) => piece.widths.includes(width)));
    const lost = cover.pieces.filter((piece) => piece.declared && piece.widths.length === 0);
    fidelity = `${table(['Pieza', ...cover.widths.map((w, i) => `${esc(w)} px${i === 0 ? ' <span class="fp-muted">(principal)</span>' : ''}`)], rows)}${
      blind.length ? `<p class="fp-warn">A ${esc(blind.join(' y '))} px solo se compara el parecido global de la página: ninguna pieza cita su nodo a ese ancho, así que márgenes y espaciados distintos pueden pasar.</p>` : ''
    }${lost.length ? `<p class="fp-warn">Citan un nodo y aun así no se medirán (no llegó de Figma o queda fuera de su frame): ${esc(lost.map((p) => p.label).join(', '))}.</p>` : ''}`;
  }
  const acceptance = cases.length
    ? `<details><summary><b>${cases.length} caso(s) de aceptación</b> ${muted('salen del spec y se ejecutan en un navegador contra los mocks')}</summary><ol class="fp-cases">${cases.map((c) => `<li>${esc(c.title)}${c.pending ? ' <span class="fp-need">pendiente</span>' : ''}</li>`).join('')}</ol></details>`
    : '<p class="fp-warn">Ningún caso de aceptación sale del spec de esta página.</p>';
  // Lo declarado que se queda sin caso: si importa, que lo sepa quien diseña antes de generar.
  const gaps = plan.checks.uncovered?.[id] ?? [];
  const uncovered = gaps.length
    ? `<details open><summary><b class="fp-warn">${gaps.length} cosa(s) declarada(s) sin caso de aceptación</b> ${muted('nadie comprobará que funcionan: las revisa quien revise la app')}</summary><ul class="fp-cases">${gaps.map((g) => `<li><b>${esc(g.what)}</b>: ${esc(g.why)}.</li>`).join('')}</ul></details>`
    : '';
  return `<section class="fp-build fp-checks"><h3>Qué se comprobará ${muted(esc(who))}</h3>${gated ? `<h4>Contra Figma (puerta de fidelidad${plans.length > 1 ? `: ${esc(plans.filter((p) => p.checks?.fidelity).map((p) => p.generator).join(', '))}` : ''})</h4>${fidelity}` : `<p class="fp-muted">${esc(plan.generator)} no compara la app con el frame: la fidelidad la revisa el agente con las capturas.</p>`}<h4>Funcionamiento</h4>${acceptance}${uncovered}</section>`;
}

/** El panel «Cómo se construye» de una página: sus decisiones, con su motivo, y dónde queda su código. */
export function renderPageDecisions(blueprint, plans, id, approval = null) {
  const page = blueprint?.pages.find((p) => p.id === id);
  if (!page) return '';
  const ctx = contextOf(blueprint);
  const changed = (approval?.changes ?? []).filter((c) => c.page === id);
  const places = plans.map((plan) => plan.pages?.[id]);
  const files = plans.flatMap((plan) => {
    const place = plan.pages?.[id];
    if (!place) return [];
    const files_ = new Set([place.view, place.logic, ...Object.values(place.sections).flatMap((s) => [s.file, s.component])].filter(Boolean));
    const todos = plan.todos.filter((t) => files_.has(t.file));
    return [
      [`archivos (${plan.generator})`, `${code(place.view)} ${muted('la vista: la compone el agente')}${place.logic ? `<br>${code(place.logic)} ${muted('la lógica: del generador, se reescribe')}` : ''}${place.route ? `<br>${code(place.route)} ${muted('la ruta: del generador, se reescribe')}` : ''}`],
      ...(todos.length ? [[`por resolver (${plan.generator})`, todoList(todos)]] : [])
    ];
  });
  const modals = page.modals.map((m) => `${named(m.id, m.spec.title)} ${inline(facts(m.spec, ['id', 'title', 'reference'], ctx))}`);
  return `${renderChecks(plans, id)}<section class="fp-build">
    <h3>Cómo se construye</h3>
    ${changed.length ? `<p class="fp-warn">Cambió después de aprobarse:</p>${changeList(changed)}` : ''}
    ${definition([
      ['ruta', code(page.path)],
      ...accessRows(page.access),
      ['layout', `${layoutText(page.layout)}${plans.map((p) => p.layouts?.[page.layout.id]).filter(Boolean).map((f) => `<br>${code(f)}`).join('')}`],
      ...(files.length ? files : [['archivos', muted(`sin plan de proyecto: ejecuta ${planCommands(blueprint.app.name)}`)]]),
      ...(page.states.length ? [['estado de cliente', page.states.map(code).join(', ')]] : []),
      ...(page.record ? [['registro de la página', operationText(page.record, ctx)]] : []),
      ...facts(page.spec, ['page', 'title', 'route', 'status', 'access', 'roles', 'permissions', 'layout', 'reference', 'notes'], ctx),
      ...(page.spec.reference?.notes ? [['notas del diseño', esc(page.spec.reference.notes)]] : []),
      ...(modals.length ? [['modales', modals.join('<br>')]] : [])
    ])}
    ${page.sections.map((s) => sectionDecisions(s, ctx, places)).join('')}
  </section>`;
}

// ── El proyecto ─────────────────────────────────────────────────────────────────

/** Los archivos de un plan como árbol de carpetas; cada carpeta dice cuántos lleva y de quién son. */
function folder(files, todos, prefix = '') {
  const dirs = new Map();
  const own = [];
  for (const file of files) {
    const [head, ...rest] = file.path.slice(prefix.length).split('/');
    if (rest.length) dirs.set(head, [...(dirs.get(head) ?? []), file]);
    else own.push({ ...file, name: head });
  }
  const pending = (path_) => todos.filter((t) => t.file === path_ || t.file.startsWith(`${path_}/`)).length;
  const flag = (n) => (n ? ` <span class="fp-need">${n} por resolver</span>` : '');
  const open = (path_) => /^src(\/modules(\/[^/]+(\/pages)?)?)?$/.test(path_);
  return `<ul>${[...dirs]
    .map(([name, inside]) => {
      const here = `${prefix}${name}`;
      const agent = inside.filter((f) => f.owner === 'agent').length;
      return `<li><details${open(here) ? ' open' : ''}><summary><b>${esc(name)}/</b> ${muted(`${inside.length} archivo(s)${agent ? `, ${agent} del agente` : ''}`)}${flag(pending(here))}</summary>${folder(inside, todos, `${here}/`)}</details></li>`;
    })
    .join('')}${own.map((f) => `<li data-file="${esc(f.path)}"><span class="fp-owner fp-owner-${esc(f.owner)}" title="${OWNER[f.owner] ?? esc(f.owner)}"></span>${esc(f.name)}${flag(pending(f.path))}</li>`).join('')}</ul>`;
}

const card = (title, body, note = '') => (body ? `<section class="fp-card"><h2>${title}</h2>${note ? `<p class="fp-muted">${note}</p>` : ''}${body}</section>` : '');

/**
 * El trabajo que le queda al agente, por unidad: lo que el generador deja resuelto (secciones con su lógica y su
 * vista sembrada) frente a lo que hay que dibujar (secciones `custom`, lo marcado por resolver) y comparar con Figma
 * (los frames que medirá la puerta). Recuentos, no minutos: sirven para ver dónde se irá la corrida antes de lanzarla.
 */
function workRows(plan, blueprint) {
  const cover = plan.checks?.fidelity ?? {};
  return (plan.units ?? []).map((unit) => {
    const pages = unit.pages.map((id) => blueprint.pages.find((p) => p.id === id)).filter(Boolean);
    // Un módulo grande va en tandas: «module catalog (1/2)» (gen/code/units.js).
    const module = /^module (\S+)/.exec(unit.id)?.[1] ?? null;
    const inUnit = (file) => (module ? file.startsWith(`src/modules/${module}/`) : !file.startsWith('src/modules/'));
    const sections = pages.flatMap((p) => p.sections);
    const custom = sections.filter((s) => s.type === 'custom');
    const frames = pages.reduce((sum, p) => {
      const c = cover[p.id];
      return sum + (c?.frame ? c.widths.length + c.pieces.reduce((n, piece) => n + (piece.kind === 'region' ? 0 : piece.widths.length), 0) : 0);
    }, 0);
    const blind = pages.filter((p) => cover[p.id] && !cover[p.id].frame).length;
    return [
      `<b>${esc(unit.id)}</b>`,
      module ? `${pages.length} página(s), ${pages.reduce((n, p) => n + p.modals.length, 0)} modal(es)` : `${unit.layouts.length} layout(s), tema y componentes comunes`,
      module ? `${sections.length - custom.length} de ${sections.length}` : '—',
      custom.length ? `<span class="fp-need">${custom.length}</span> ${muted(esc(custom.map((s) => s.id).join(', ')))}` : module ? '0' : '—',
      module ? `${frames || '0'}${blind ? ` <span class="fp-need">${blind} página(s) sin frame</span>` : ''}` : '—',
      String(plan.todos.filter((t) => inUnit(t.file)).length || '0'),
      String(plan.files.filter((f) => f.owner === 'agent' && f.path.startsWith('src/') && inUnit(f.path)).length)
    ];
  });
}

function planCards(plan, blueprint) {
  const agent = plan.files.filter((f) => f.owner === 'agent').length;
  const stale = plan.stale ? `<p class="fp-warn">El diseño ha cambiado desde este plan (o desde la última generación): repítelo con <code>${esc(plan.generator)} plan ${esc(blueprint.app.name)}</code>.</p>` : '';
  const units = (plan.units ?? []).map((u) => `<li><b>${esc(u.id)}</b> ${muted(list([...u.layouts.map((l) => `layout ${esc(l)}`), ...u.pages.map(pageLink)], 'tema y componentes comunes'))}</li>`).join('');
  return [
    card(
      `Carpetas de ${code(`${plan.project}/`)} ${planOf(plan)}`,
      `${stale}<div class="fp-files-tree">${folder(plan.files, plan.todos)}</div>`,
      `${plan.files.length} archivos: <span class="fp-owner fp-owner-generator"></span> ${plan.files.length - agent} del generador (se reescriben al actualizar) y <span class="fp-owner fp-owner-agent"></span> ${agent} del agente (se siembran una vez). Pila: ${valueText(plan.stack)}.`
    ),
    card(`Queda por resolver ${planOf(plan)}`, plan.todos.length ? todoList(plan.todos) : '<p>Nada: el generador resuelve todo lo que pide el spec.</p>', 'Lo que el generador no puede deducir del spec y deja marcado como <code>TODO(feel)</code>.'),
    card(
      `Trabajo del agente ${planOf(plan)}`,
      table(['Unidad', 'Qué lleva', 'Secciones que salen resueltas', 'Secciones a dibujar (custom)', 'Frames a comparar', 'Por resolver', 'Vistas y componentes sembrados'], workRows(plan, blueprint)),
      'Dónde se irá la corrida del agente. Una sección resuelta sale con su lógica y una vista que ya pasa la aceptación: el agente la ajusta al frame. Una <code>custom</code> la dibuja entera. Cada frame a comparar es una medida de la puerta de fidelidad.'
    ),
    card(`Orden de composición ${planOf(plan)}`, units && `<ol class="fp-units">${units}</ol>`, 'Una unidad de trabajo del agente cada vez; cada una hereda los componentes de las anteriores.')
  ].join('');
}

/** La vista «Proyecto»: lo que vale para toda la app y, por cada plan, cómo queda su proyecto. */
export function renderProject(blueprint, plans, { problem = null, approval = null } = {}) {
  if (!blueprint) return `<div class="fp-pad fp-project"><a href="#/">← Mapa de la app</a><h1 class="text-3xl font-bold">Proyecto</h1><p class="fp-warn">El diseño aún no se puede modelar${problem ? `: ${esc(problem)}` : ''}. Corrige lo que dice <code>feel validate</code>.</p></div>`;
  const ctx = contextOf(blueprint);
  const { spec, routing } = blueprint;
  const fileOf = (kind, id) => plans.map((p) => p[kind]?.[id]).filter(Boolean).map((f) => `<br>${code(f)}`).join('');
  const special = [['home', 'inicio'], ['login', 'login'], ['forbidden', 'sin permiso'], ['error', 'error'], ['notFound', 'no encontrado']]
    .map(([key, label]) => [label, routing[key] ? `${pageLink(routing[key].page)} ${routing[key].path ? code(routing[key].path) : '<span class="fp-need">no existe</span>'}` : muted('sin declarar')]);
  // Lo de la app que ya tiene su tarjeta; el resto de su spec, tal cual.
  const done = ['feel', 'app', 'contracts', 'routing', 'state', 'design'];

  return `<div class="fp-pad fp-project">
    <a href="#/">← Mapa de la app</a>
    <h1 class="text-3xl font-bold">Proyecto de ${esc(blueprint.app.title)}</h1>
    <p class="fp-muted">Cómo quedará construida la app, según el mismo modelo con el que se genera.</p>
    ${approvalCard(approval, blueprint.app.name)}
    ${plans.length ? '' : `<p class="fp-warn">Aún no hay plan de carpetas y archivos: ejecuta ${planCommands(blueprint.app.name)}. Lo demás ya es definitivo.</p>`}
    ${plans.map((plan) => planCards(plan, blueprint)).join('')}
    ${card('Rutas y accesos', table(['Ruta', 'Página', 'Layout', 'Quién entra', 'Si no puede'], blueprint.pages.map((p) => {
      const rows = accessRows(p.access);
      const pick = (...keys) => rows.filter(([k]) => keys.includes(k)).map(([k, v]) => `${k === 'acceso' ? '' : `${k}: `}${v}`).join('<br>');
      return [code(p.path), pageLink(p.id), layoutText(p.layout), pick('acceso', 'roles', 'permisos'), pick('sin sesión', 'sin permiso') || '—'];
    })) + definition([...special, ...(routing.redirects.length ? [['redirecciones', routing.redirects.map((r) => `${code(r.from)} → ${pageLink(r.page)}`).join('<br>')]] : []), ['navegación', list(blueprint.navigation.map((n) => `${esc(n.label)} → ${n.page ? pageLink(n.page) : '—'}`))]]))}
    ${card('Layouts', blueprint.layouts.map((l) => `<h3>${code(l.id)} ${muted(`${l.usedBy.length} página(s): ${list(l.usedBy.map(pageLink))}`)}</h3>${fileOf('layouts', l.id).replace('<br>', '')}${table(['Región', 'Tipo', 'Además'], l.regions.map((r) => [code(r.id), esc(r.type), inline(facts(r, ['id', 'type', 'reference'], ctx))]))}`).join(''))}
    ${card('Datos', blueprint.services.map((s) => `<h3>${code(s.service)}${s.provisional ? ' <span class="badge badge-sm badge-warning">contrato provisional</span>' : ''}</h3>${table(['Operación', 'Contrato', 'La usan'], s.operations.map((op) => [code(op.ref.split('.')[1]), `${esc(op.method)} ${esc(op.path)}`, list(op.usedBy.map(pageLink), 'la app')]))}`).join(''))}
    ${card('Estado de cliente', table(['Estado', 'De', 'Se guarda', 'Forma', 'Lo usan'], blueprint.state.map((s) => {
      const owner = s.module ? blueprint.modules.find((m) => m.name === s.module)?.spec : spec;
      const raw = (owner?.state ?? []).find((d) => d.id === s.id) ?? {};
      return [`${code(s.id)}${raw.description ? `<br>${muted(esc(raw.description))}` : ''}${fileOf('state', `${s.module ?? 'app'}/${s.id}`)}`, s.module ? `módulo ${esc(s.module)}` : 'toda la app', `${PERSISTS[s.persist] ?? ''} ${muted(code(s.persist))}`, valueText(raw.shape), list(s.usedBy.map((u) => (u.startsWith('layout ') ? esc(u) : pageLink(u))))];
    })))}
    ${card('Decisiones de toda la app', definition(facts(spec, done, ctx)))}
    ${card('Módulos', table(['Módulo', 'Carpeta', 'Decisiones'], blueprint.modules.map((m) => [named(m.name, m.title), moduleFolders(plans, m.name).map((f) => code(`${f}/`)).join('<br>') || '—', inline(facts(m.spec, ['module', 'title', 'state'], ctx))])))}
    ${card('Piezas que comparten varios módulos', table(['Pieza', 'La usan'], blueprint.shared.map((s) => [code(s.piece), list(s.modules.map(esc))])))}
  </div>`;
}

export const PROJECT_CSS = `
.fp-project{max-width:80rem;margin:0 auto;display:grid;gap:1rem;grid-template-columns:minmax(0,1fr)}
.fp-card,.fp-build{background:var(--color-base-100,#fff);border-radius:.75rem;box-shadow:0 1px 3px rgb(0 0 0/.12);padding:.9rem 1.1rem;font-size:.85rem;min-width:0}
.fp-card h2,.fp-build h3{font-size:1.05rem;font-weight:700;margin:0 0 .5rem}
.fp-card h3{font-weight:600;margin:.9rem 0 .25rem}
.fp-scroll{overflow-x:auto}
.fp-table{width:100%;border-collapse:collapse;margin:.4rem 0}
.fp-table th{text-align:left;font-size:.72rem;opacity:.65;font-weight:600}
.fp-table th,.fp-table td{padding:.3rem .6rem .3rem 0;border-bottom:1px solid var(--color-base-300,#ddd);vertical-align:top}
.fp-dl{display:grid;grid-template-columns:minmax(7rem,max-content) minmax(0,1fr);gap:.25rem .9rem;margin:.4rem 0}
.fp-dl dt{opacity:.65}.fp-dl dd{margin:0;overflow-wrap:anywhere}
.fp-fact{display:inline-block;margin-right:.6rem}.fp-fact em{opacity:.6}
.fp-indent{display:inline-block;width:1rem}
.fp-build-section{border-left:3px solid var(--c-section);padding:.2rem 0 .2rem .8rem;margin-top:.8rem}
.fp-build-section>summary,.fp-files-tree summary{cursor:pointer}
.fp-checks{margin-bottom:1rem}.fp-checks h4{font-weight:700;margin:.7rem 0 .3rem}.fp-ok{color:var(--color-success,#15803d);font-weight:600}.fp-cases{margin:.4rem 0 0 1.2rem;list-style:decimal}.fp-checks summary{cursor:pointer}
.fp-files-tree ul{list-style:none;margin:0;padding-left:1.1rem}.fp-files-tree>ul{padding-left:0}
.fp-files-tree li{padding:.08rem 0;overflow-wrap:anywhere}
.fp-owner{display:inline-block;width:.55rem;height:.55rem;border-radius:50%;margin-right:.35rem}
.fp-owner-generator{background:var(--c-layer)}.fp-owner-agent{background:var(--c-page)}
.fp-todos,.fp-units{margin:0;padding-left:1.2rem;display:grid;gap:.25rem}
`;
