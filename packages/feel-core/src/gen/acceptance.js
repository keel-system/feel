// Pruebas de aceptación derivadas del spec: el oráculo de la funcionalidad de cada página, que no
// escribe el agente que compone las vistas. Dos capas:
//
//   · `acceptancePlan(model)`: los casos de cada página como DATOS (pasos y expectativas). Las
//     expectativas de datos se calculan con el mismo servidor de mocks que sirve la prueba
//     (mock-server.js), así que prueba y mock no pueden discrepar.
//   · `acceptanceFiles(model)`: esos casos como pruebas de Playwright que tratan la app como una caja
//     negra: solo rol accesible, etiqueta, texto del spec y URL. Valen igual para cualquier framework;
//     cada generador aporta `accept/adapter.ts` (`ready`, `signIn`, `labels`) y la configuración que
//     construye y sirve su app contra el servidor de mocks.
//
// Contrato de accesibilidad que deben cumplir las vistas de cualquier generador: el título de la
// página es el h1; un modal es role=dialog con nombre; un toast es role=status (éxito) o role=alert
// (error); una tabla expone columnheader y cell; las pestañas son role=tab; un campo tiene label y,
// si es inválido, aria-invalid="true"; acciones y navegación son button o link con su texto.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionActions } from '../lib/app.js';
import { collectionOf, parseParam, pathParams } from './model.js';
import { createMockState, mockRespond } from './mock-server.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ACCEPT_DIR = 'accept';
export const MOCKS_PORT = 4318;

/**
 * Lo que necesita el servidor de mocks: cada operación usada con su respuesta de ejemplo y, si la app declara
 * auth, qué operaciones abren, consultan, renuevan y cierran la sesión (el servidor la guarda).
 */
export function mockData(model) {
  const key = (ref) => {
    const op = ref ? model.operations.get(ref) : null;
    return op ? opKey(op) : null;
  };
  const auth = model.auth?.signIn
    ? {
        signIn: key(model.auth.signIn),
        signOut: key(model.auth.signOut),
        me: key(model.auth.me),
        refresh: key(model.auth.refresh),
        token: model.auth.token.from,
        user: model.auth.user
      }
    : null;
  return {
    operations: [...model.operations.values()]
      .map((op) => ({ method: op.method, path: op.path, success: op.success }))
      .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)),
    ...(auth ? { auth } : {})
  };
}

const get = (row, field) => String(field).split('.').reduce((value, key) => (value == null ? undefined : value[key]), row);
/** Un valor que se ve tal cual en pantalla: texto no vacío (un número o una fecha dependen del formato). */
const plain = (value) => (typeof value === 'string' && value.trim() !== '' ? value : null);
const fill = (route, values) => route.replace(/[:{]([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, name) => encodeURIComponent(values[name] ?? '1'));
const opKey = (op) => `${op.method} ${op.path}`;

/** Valores de muestra de los parámetros de la ruta de una página: de quien navega hasta ella con `item.<x>`. */
function routeValues(model, state, target) {
  const values = {};
  for (const page of model.pages) {
    walkTop(page.spec, (section) => {
      for (const { action } of sectionActions(section)) {
        if (action.kind !== 'navigate' || action.to !== target.id) continue;
        const row = firstRow(model, state, section, {});
        for (const [name, expr] of Object.entries(action.params ?? {})) {
          const p = parseParam(expr);
          if (values[name] === undefined && p.source === 'item' && row?.[p.name] != null) values[name] = String(row[p.name]);
        }
      }
    });
  }
  for (const name of target.routeParams) values[name] ??= '1';
  return values;
}

/** Secciones de una página o de un modal, entrando en las pestañas. */
function walkTop(container, visit, { tabs = 'all' } = {}) {
  const walk = (sections, tab) => {
    for (const section of sections ?? []) {
      visit(section, tab);
      const list = section.tabs ?? [];
      for (const [i, t] of list.entries()) if (tabs === 'all' || i === 0) walk(t.sections, i === 0 ? tab : t);
    }
  };
  walk(container.sections, null);
}

/** Respuesta de la operación de lectura de una sección, con los parámetros de ruta resueltos. */
function sectionBody(model, state, section, values) {
  const op = section.operation ? model.operations.get(section.operation) : null;
  if (!op || op.kind !== 'query') return null;
  const params = {};
  for (const name of op.pathParams) {
    const p = parseParam(section.params?.[name] ?? `route.${name}`);
    params[name] = p.source === 'literal' ? String(p.value) : (values[p.name] ?? '1');
  }
  const response = mockRespond(state, { method: op.method, pathname: fill(op.path, params) });
  return response.status < 400 ? response.body : null;
}

function firstRow(model, state, section, values) {
  const body = sectionBody(model, state, section, values);
  const collection = collectionOf(body);
  return collection.found ? collection.row : null;
}

/** Texto que identifica una fila en pantalla: la primera columna (o el título) con texto tal cual. */
function rowLabel(section, row) {
  if (!row) return null;
  if (section.type === 'table') {
    for (const column of section.columns ?? []) {
      if (column.format && column.format !== 'text') continue;
      const value = plain(get(row, column.field));
      if (value) return value;
    }
    return null;
  }
  return section.item?.title ? plain(get(row, section.item.title)) : null;
}

/** Lo que una sección muestra al cargar. */
function sectionSteps(model, state, section, values, scope) {
  const steps = [];
  if (section.type === 'custom') return steps;
  if (section.title && section.type !== 'tabs') steps.push({ text: section.title, scope });
  switch (section.type) {
    case 'hero':
    case 'content':
      if (section.content) steps.push({ text: section.content, scope });
      break;
    case 'stats':
    case 'detail': {
      const body = sectionBody(model, state, section, values);
      for (const field of section.fields ?? []) {
        steps.push({ text: field.label ?? field.name, scope });
        const value = !field.format || field.format === 'text' ? plain(get(body, field.name)) : null;
        if (value) steps.push({ text: value, scope });
      }
      break;
    }
    case 'table': {
      for (const column of section.columns ?? []) steps.push({ columnheader: column.label ?? column.field });
      const label = rowLabel(section, firstRow(model, state, section, values));
      if (label) steps.push({ cell: label });
      break;
    }
    case 'cards':
    case 'list': {
      const label = rowLabel(section, firstRow(model, state, section, values));
      if (label) steps.push({ text: label, scope });
      break;
    }
    case 'form':
      for (const field of section.fields ?? []) if (field.widget !== 'hidden') steps.push({ field: field.label ?? field.name, scope });
      break;
    case 'tabs':
      for (const tab of section.tabs ?? []) steps.push({ tab: tab.label ?? tab.id });
      break;
    default:
      break;
  }
  for (const { action, list } of sectionActions(section)) {
    if (list === 'actions' && action.kind !== 'submit' && !gated(action)) steps.push({ action: action.label, scope });
  }
  return steps;
}

/** Una acción que solo ven algunos roles o permisos: la aceptación no la pulsa. */
const gated = (action) => Boolean(action.access?.length || action.permissions?.length);

/** Con qué sesión se entra en una página: null si es pública; si no, un rol suyo y todos sus permisos. */
const sessionFor = (page) => (page.access === 'public' ? null : { roles: page.roles.length ? [page.roles[0]] : [], permissions: page.permissions });

/** Un valor válido para un campo según sus reglas, o null si no se puede inventar uno. */
function validValue(field, rules) {
  if (rules.pattern || rules.valueType === 'file') return null;
  const widget = field.widget ?? 'input';
  if (widget === 'select' || widget === 'radio') return { kind: 'select' };
  if (rules.valueType === 'boolean') return { kind: 'check' };
  if (widget === 'rating' || widget === 'range') return null;
  switch (rules.valueType) {
    case 'number': {
      const min = rules.min ?? 0;
      const value = rules.max !== null ? Math.min(min + 1, rules.max) : min + 1;
      return { kind: 'text', value: String(value) };
    }
    case 'email':
      return { kind: 'text', value: 'prueba@example.com' };
    case 'url':
      return { kind: 'text', value: 'https://example.com' };
    case 'date':
      return { kind: 'text', value: '2026-01-15' };
    case 'datetime':
      return { kind: 'text', value: '2026-01-15T10:00' };
    case 'time':
      return { kind: 'text', value: '10:00' };
    default: {
      const text = `Prueba ${field.name}`;
      const min = rules.minLength ?? 0;
      const padded = text.length < min ? text.padEnd(min, 'x') : text;
      return { kind: 'text', value: rules.maxLength ? padded.slice(0, rules.maxLength) : padded };
    }
  }
}

/** Rellenar un formulario con valores válidos: pasos y valores, o null si un campo obligatorio no se puede rellenar. */
function fillForm(section, rulesOf, scope) {
  const steps = [];
  const values = {};
  for (const field of section.fields ?? []) {
    if (field.widget === 'hidden') continue;
    const rules = rulesOf(field.name);
    const value = rules.match ? { kind: 'text', value: values[rules.match] } : validValue(field, rules);
    if (!value || (rules.match && value.value === undefined)) {
      if (rules.required) return null;
      continue;
    }
    if (value.kind === 'select' && !rules.required) continue;
    if (value.kind === 'text') values[field.name] = value.value;
    steps.push({ fill: field.label ?? field.name, kind: value.kind, value: value.value ?? null, scope });
  }
  return { steps, values };
}

/** Lo que el usuario ve tras una acción, según `on.success` / `on.error`. */
function outcomeSteps(model, outcome, { scope, values, rowGone, created }) {
  const steps = [];
  if (!outcome) return steps;
  if (outcome.toast) steps.push({ toast: outcome.toast });
  if (outcome.alert) steps.push({ alert: outcome.alert, scope });
  if (outcome.close) steps.push({ dialogClosed: true });
  if (outcome.navigate) {
    const target = model.page(outcome.navigate);
    if (target) steps.push({ path: fill(target.path, values) });
  }
  if (outcome.reload && rowGone) steps.push({ gone: rowGone });
  if (outcome.reload && created) steps.push({ text: created, scope: 'page' });
  return steps;
}

/** Dirección a la que lleva una acción `navigate`, con sus parámetros resueltos. */
function navigatePath(model, action, row, values) {
  const target = model.page(action.to);
  if (!target) return null;
  const params = { ...values };
  for (const [name, expr] of Object.entries(action.params ?? {})) {
    const p = parseParam(expr);
    if (p.source === 'item') params[name] = row?.[p.name] != null ? String(row[p.name]) : undefined;
    else if (p.source === 'route') params[name] = values[p.name];
    else if (p.source === 'literal') params[name] = String(p.value);
  }
  if (pathParams(target.path).some((name) => params[name] === undefined)) return null;
  return fill(target.path, params);
}

/**
 * Casos de aceptación de cada página, como datos. Un caso: `{ title, signIn, mocks, session, steps }`;
 * `signIn` es la sesión con la que entrar (`{ roles, permissions }`; null: anónimo), `mocks` los escenarios
 * forzados en el servidor y `session` el usuario que devolverá el login (null: el del ejemplo).
 */
export function acceptancePlan(model) {
  const plans = [];
  const login = model.routing.login ? model.page(model.routing.login) : null;
  const forbidden = model.routing.forbidden ? model.page(model.routing.forbidden) : null;
  // Tras cerrar la sesión se vuelve al login (o a la portada, si no hay).
  const signedOut = login?.path ?? (model.routing.home ? model.page(model.routing.home)?.path : null) ?? '/';
  for (const page of model.pages) {
    const state = createMockState(mockData(model));
    const values = routeValues(model, state, page);
    const url = fill(page.path, values);
    const signIn = sessionFor(page);
    const cases = [];
    const add = (title, steps, extra = {}) => cases.push({ title, signIn, mocks: [], ...extra, steps: [{ goto: url }, ...steps] });
    const rulesFor = (section) => {
      const model_ = page.sections.find((s) => s.id === section.id);
      return (name) => model_?.rules.find((r) => r.name === name) ?? { valueType: 'string', required: false, min: null, max: null, minLength: null, maxLength: null, pattern: null, match: null };
    };
    const collectionSections = [];

    // Carga: título, secciones visibles (la primera pestaña de cada grupo) con sus datos.
    const load = page.spec.title ? [{ heading: page.spec.title }] : [];
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      load.push(...sectionSteps(model, state, section, values, 'page'));
      if (section.operation && collectionOf(sectionBody(model, state, section, values)).found) collectionSections.push(section);
    }, { tabs: 'first' });
    add('muestra sus secciones con los datos', load);

    // Acceso: un anónimo no entra en una página autenticada (va al login, con la vuelta en ?redirect); sin el rol
    // o el permiso, va a routing.forbidden.
    if (page.access !== 'public') {
      cases.push({
        title: 'un anónimo no entra',
        signIn: null,
        mocks: [],
        steps: [{ goto: url }, ...(login ? [{ path: login.path }, ...(model.auth ? [{ query: 'redirect' }] : [])] : [{ notPath: url }])]
      });
      if (forbidden && (page.roles.length || page.permissions.length)) {
        cases.push({
          title: `sin ${page.roles.length ? 'el rol' : 'el permiso'} va a «${forbidden.id}»`,
          signIn: { roles: [], permissions: [] },
          mocks: [],
          steps: [{ goto: url }, { path: forbidden.path }]
        });
      }
    }

    // Pestañas: cada pestaña que no es la primera muestra lo suyo al seleccionarla.
    walkTop(page.spec, (section, tab) => {
      if (tab || section.type !== 'tabs') return;
      for (const t of (section.tabs ?? []).slice(1)) {
        const steps = [{ selectTab: t.label ?? t.id }];
        walkTop(t, (inner) => steps.push(...sectionSteps(model, state, inner, values, 'page')), { tabs: 'first' });
        add(`la pestaña «${t.label ?? t.id}» muestra lo suyo`, steps);
      }
    }, { tabs: 'first' });

    // Vacío y error de cada colección y de cada lectura.
    walkTop(page.spec, (section, tab) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      if (!op || op.kind !== 'query' || section.type === 'form') return;
      const reach = tab ? [{ selectTab: tab.label ?? tab.id }] : [];
      if (section.empty && collectionOf(op.success.body).found) {
        add(`«${section.id}» vacía muestra su estado vacío`, [...reach, { text: section.empty, scope: 'page' }], { mocks: [{ operation: opKey(op), empty: true }] });
      }
      add(`«${section.id}» con error del servidor lo avisa`, [...reach, { alert: null, scope: 'page' }], { mocks: [{ operation: opKey(op), status: 500 }] });
    });

    // Filtros: aplicarlos los lleva a la URL.
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      for (const filter of section.filters ?? []) {
        if ((filter.widget ?? 'input') !== 'input') continue;
        add(`el filtro «${filter.label ?? filter.name}» va a la URL`, [
          { fill: filter.label ?? filter.name, kind: 'text', value: 'prueba', scope: 'page', submit: true },
          { query: filter.name }
        ]);
      }
    }, { tabs: 'first' });

    // Acciones de la página y de sus filas.
    const formCases = (section, scope, prefix) => {
      const op = section.operation ? model.operations.get(section.operation) : null;
      const submit = (section.actions ?? []).find((a) => a.kind === 'submit');
      if (!op || !submit) return;
      const filled = fillForm(section, rulesFor(section), scope);
      if (!filled) return;
      const listed = collectionSections.find((s) => model.operations.get(s.operation)?.path === op.path && op.method === 'POST');
      const shown = listed ? rowLabel(listed, filled.values) : null;
      const success = outcomeSteps(model, section.on?.success, { scope, values, created: shown });
      // El login (auth.signIn): entra con el usuario que pide su destino y, si llegó desde una página protegida,
      // vuelve a ella (?redirect); unas credenciales malas son un 401.
      const signsIn = Boolean(model.auth?.signIn) && section.operation === model.auth.signIn;
      const destination = signsIn && section.on?.success?.navigate ? model.page(section.on.success.navigate) : null;
      add(`«${section.id}» se envía`, [...prefix, ...filled.steps, { press: submit.label, scope }, ...(success.length ? success : [{ toast: null }])], {
        session: destination ? sessionFor(destination) : null
      });
      if (signsIn && page.login) {
        const back = model.pages.find((p) => p.access !== 'public' && p.routeParams.length === 0 && p.id !== page.id);
        if (back) {
          cases.push({
            title: `«${section.id}» vuelve a la página de ?redirect`,
            signIn: null,
            mocks: [],
            session: sessionFor(back),
            steps: [{ goto: `${url}?redirect=${encodeURIComponent(back.path)}` }, ...prefix, ...filled.steps, { press: submit.label, scope }, { path: back.path }]
          });
        }
      }
      const error = section.on?.error ? outcomeSteps(model, section.on.error, { scope, values }) : [{ alert: null, scope }];
      add(`«${section.id}» ${signsIn ? 'con credenciales incorrectas' : 'con error del servidor'} lo avisa`, [...prefix, ...filled.steps, { press: submit.label, scope }, ...error], {
        mocks: [{ operation: opKey(op), status: signsIn ? 401 : 500 }]
      });
      const required = (section.fields ?? []).find((f) => f.widget !== 'hidden' && rulesFor(section)(f.name).required);
      if (required) {
        add(`«${section.id}» no se envía sin «${required.label ?? required.name}»`, [
          ...prefix,
          { press: submit.label, scope },
          { invalid: required.label ?? required.name, scope }
        ]);
      }
    };

    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      const row = firstRow(model, state, section, values);
      const label = rowLabel(section, row);
      for (const { action, list } of sectionActions(section)) {
        if (gated(action)) continue;
        const onRow = list === 'rowActions';
        if (onRow && !row) continue;
        const press = { press: action.label, scope: 'page', row: onRow };
        if (action.kind === 'navigate') {
          const target = navigatePath(model, action, onRow ? row : null, values);
          if (target) add(`«${action.label}» navega`, [press, { path: target }]);
        } else if (action.kind === 'open') {
          const modal = (page.spec.modals ?? []).find((m) => m.id === action.to);
          if (!modal) continue;
          const open = [press, { dialog: modal.title ?? null }];
          add(`«${action.label}» abre el modal`, open);
          for (const inner of modal.sections ?? []) if (inner.type === 'form') formCases(inner, 'dialog', open);
        } else if (action.kind === 'operation') {
          const op = model.operations.get(action.operation);
          if (!op) continue;
          const confirm = action.confirm ? [{ confirm: typeof action.confirm === 'string' ? action.confirm : null }] : [];
          const sameList = op.method === 'DELETE' && onRow && model.operations.get(section.operation)?.path === op.path.replace(/\/\{[^}]+\}$/, '');
          const success = outcomeSteps(model, action.on?.success, { scope: 'page', values, rowGone: sameList ? label : null });
          add(`«${action.label}» se ejecuta`, [press, ...confirm, ...(success.length ? success : [{ toast: null }])]);
          const error = action.on?.error ? outcomeSteps(model, action.on.error, { scope: 'page', values }) : [{ alert: null, scope: 'page' }];
          add(`«${action.label}» con error del servidor lo avisa`, [press, ...confirm, ...error], { mocks: [{ operation: opKey(op), status: 500 }] });
        } else if (action.kind === 'signOut') {
          // Se entra con sesión (aunque la página sea pública) y se sale al login.
          add(`«${action.label}» cierra la sesión`, [press, { path: signedOut }], { signIn: signIn ?? { roles: [], permissions: [] } });
        }
      }
      if (section.type === 'form') formCases(section, 'page', []);
    }, { tabs: 'first' });

    plans.push({ page: page.id, module: page.module, name: page.name, url, cases });
  }
  return plans;
}

// ── Emisión: Playwright ─────────────────────────────────────────────────────────────────────

const q = (text) => JSON.stringify(text);
const scopeOf = (step) => (step.scope === 'dialog' ? 'dialog(page)' : 'page');

function stepCode(step) {
  if (step.goto) return `await page.goto(${q(step.goto)});\n    await ready(page);`;
  if (step.heading) return `await expect(page.getByRole('heading', { level: 1, name: ${q(step.heading)} })).toBeVisible();`;
  if (step.columnheader) return `await expect(page.getByRole('columnheader', { name: ${q(step.columnheader)}, exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.cell) return `await expect(page.getByRole('cell', { name: ${q(step.cell)}, exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.field) return `await expect(field(${scopeOf(step)}, ${q(step.field)})).toBeVisible();`;
  if (step.tab) return `await expect(page.getByRole('tab', { name: ${q(step.tab)}, exact: true })).toBeVisible();`;
  if (step.selectTab) {
    return `await page.getByRole('tab', { name: ${q(step.selectTab)}, exact: true }).click();
    await expect(page.getByRole('tab', { name: ${q(step.selectTab)}, exact: true })).toHaveAttribute('aria-selected', 'true');`;
  }
  if (step.action) return `await expect(action(${scopeOf(step)}, ${q(step.action)})).toBeVisible();`;
  if (step.press) return `await action(${scopeOf(step)}, ${q(step.press)}).click();`;
  if (step.fill) {
    const field = `field(${scopeOf(step)}, ${q(step.fill)})`;
    if (step.kind === 'select') return `await chooseFirst(${field});`;
    if (step.kind === 'check') return `await ${field}.check();`;
    return `await ${field}.fill(${q(step.value)});${step.submit ? `\n    await ${field}.press('Enter');` : ''}`;
  }
  if (step.text !== undefined) return `await expect(${scopeOf(step)}.getByText(${q(step.text)}, { exact: true }).filter({ visible: true }).first()).toBeVisible();`;
  if (step.path) return `await expect.poll(() => new URL(page.url()).pathname).toBe(${q(step.path)});`;
  if (step.notPath) return `await expect.poll(() => new URL(page.url()).pathname).not.toBe(${q(step.notPath)});`;
  if (step.query) return `await expect.poll(() => new URL(page.url()).searchParams.has(${q(step.query)})).toBe(true);`;
  if ('toast' in step) return step.toast ? `await expect(toast(page, ${q(step.toast)})).toBeVisible();` : `await expect(toast(page)).toBeVisible();`;
  if ('alert' in step) {
    const where = scopeOf(step);
    return step.alert
      ? `await expect(${where}.getByRole('alert').filter({ hasText: ${q(step.alert)} }).filter({ visible: true }).first()).toBeVisible();`
      : `await expect(${where}.getByRole('alert').filter({ visible: true }).first()).toBeVisible();`;
  }
  if ('dialog' in step) {
    return step.dialog
      ? `await expect(page.getByRole('dialog', { name: ${q(step.dialog)} })).toBeVisible();`
      : `await expect(dialog(page)).toBeVisible();`;
  }
  if (step.dialogClosed) return `await expect(page.getByRole('dialog')).toBeHidden();`;
  if (step.gone) return `await expect(page.getByText(${q(step.gone)}, { exact: true })).toHaveCount(0);`;
  if (step.invalid) return `await expect(field(${scopeOf(step)}, ${q(step.invalid)})).toHaveAttribute('aria-invalid', 'true');`;
  if ('confirm' in step) {
    const text = step.confirm ? `\n    await expect(dialog(page).getByText(${q(step.confirm)})).toBeVisible();` : '';
    return `await expect(dialog(page)).toBeVisible();${text}\n    await dialog(page).getByRole('button', { name: labels.confirm, exact: true }).click();`;
  }
  throw new Error(`paso de aceptación desconocido: ${JSON.stringify(step)}`);
}

/** Entrar con una sesión: los permisos solo si los hay (el adaptador los toma como opcionales). */
const signInCode = (session) => `await signIn(page, ${q(session.roles)}${session.permissions.length ? `, ${q(session.permissions)}` : ''});`;

function caseCode(c) {
  const setup = [
    ...c.mocks.map((m) => `await mocks.scenario(${q(m)});`),
    ...(c.session ? [`await mocks.session(${q(c.session)});`] : []),
    ...(c.signIn ? [signInCode(c.signIn)] : [])
  ];
  const body = [...setup, ...c.steps.map(stepCode)].map((line) => `    ${line}`).join('\n');
  return `  test(${q(c.title)}, async ({ page }) => {\n${body}\n  });`;
}

function pageTest(plan, header) {
  const cases = plan.cases.map(caseCode).join('\n\n');
  // Solo lo que se usa: el lint del proyecto no admite imports muertos.
  const used = (names) => names.filter((name) => new RegExp(`\\b${name}[.(]`).test(cases));
  const adapter = used(['labels', 'ready', 'signIn']);
  const helpers = ['mocks', ...used(['action', 'chooseFirst', 'dialog', 'field', 'toast'])].sort();
  return `${header}// Acceptance of page "${plan.page}", derived from its spec: the views must satisfy it as they are.
import { expect, test } from '@playwright/test';
${adapter.length ? `import { ${adapter.join(', ')} } from '../adapter';\n` : ''}import { ${helpers.join(', ')} } from '../feel.gen';

test.describe(${q(plan.page)}, () => {
  test.beforeEach(async () => {
    await mocks.reset();
  });

${cases}
});
`;
}

function supportFile(header, { auth = false } = {}) {
  const session = auth
    ? `
  /** The user the mock server answers for the session (sign-in and me), without signing in. */
  async session(user: { roles: string[]; permissions: string[] }) {
    await fetch(\`\${MOCKS_URL}/__feel/session\`, { method: 'POST', body: JSON.stringify(user) });
  },`
    : '';
  return `${header}// Helpers of the acceptance tests: roles and texts only, never the markup of a framework.
import type { Locator, Page } from '@playwright/test';
import { MOCKS_URL } from './adapter';

/** The stateful mock server: reset before each test, force an operation's state. */
export const mocks = {
  async reset() {
    await fetch(\`\${MOCKS_URL}/__feel/reset\`, { method: 'POST' });
  },
  async scenario(scenario: { operation: string; status?: number; empty?: boolean }) {
    await fetch(\`\${MOCKS_URL}/__feel/scenario\`, { method: 'POST', body: JSON.stringify(scenario) });
  },${session}
};

/** A button or a link with this exact text (the first one: row actions act on the first row). */
export const action = (scope: Page | Locator, name: string) =>
  scope
    .getByRole('button', { name, exact: true })
    .or(scope.getByRole('link', { name, exact: true }))
    .filter({ visible: true })
    .first();

/** The visible control labelled with this text; a trailing required mark (" *") is not part of it. */
export const field = (scope: Page | Locator, label: string) =>
  scope
    .getByLabel(new RegExp(\`^\${label.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&')}\\\\s*\\\\*?$\`))
    .filter({ visible: true })
    .first();

/** The open dialog. */
export const dialog = (page: Page) => page.getByRole('dialog').last();

/** A toast: role=status on success, role=alert on error. */
export const toast = (page: Page, text?: string) => {
  const any = page.getByRole('status').or(page.getByRole('alert'));
  return (text ? any.filter({ hasText: text }) : any).first();
};

/** Picks the first real option of a select (skipping an empty placeholder). */
export async function chooseFirst(select: Locator) {
  const values = await select.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  if (values[0] !== undefined) await select.selectOption(values[0]);
}
`;
}

/**
 * Archivos de aceptación de un generador, sin cabecera de propiedad propia: `header` es el comentario
 * @generated del generador (JSON no lleva). El generador añade `accept/adapter.ts` y su configuración.
 */
export function acceptanceFiles(model, { header = '' } = {}) {
  const plans = acceptancePlan(model);
  const server = fs.readFileSync(path.join(here, 'mock-server.js'), 'utf8');
  const screens = screensPlan(model, plans);
  return [
    { path: `${ACCEPT_DIR}/feel.gen.ts`, content: supportFile(header, { auth: Boolean(model.auth?.signIn) }) },
    { path: `${ACCEPT_DIR}/mock-server.mjs`, content: `${header}${server}` },
    { path: `${ACCEPT_DIR}/mocks.gen.json`, content: `${JSON.stringify(mockData(model), null, 2)}\n` },
    ...plans.map((plan) => ({ path: `${ACCEPT_DIR}/${plan.module}/${plan.name}.accept.gen.ts`, content: pageTest(plan, header) })),
    { path: `${ACCEPT_DIR}/design-screens.gen.ts`, content: screensTest(screens, header) },
    { path: `${ACCEPT_DIR}/design-screens.gen.json`, content: `${JSON.stringify(screensIndex(model, screens), null, 2)}\n` }
  ];
}

// ── Capturas para la revisión de diseño (I9) ───────────────────────────────────────────────
//
// La fidelidad a Figma no se decide con píxeles (Figma enseña datos de ejemplo y la app los del mock):
// la juzga un agente distinto del que compone, que compara la captura de cada pantalla con la del
// frame. Aquí solo se producen las capturas, al ancho del frame (FEEL_SCREEN_WIDTH), con los mismos
// datos y la misma sesión que la aceptación, y el índice unidad → frame → captura.

export const SCREENS_DIR = `${ACCEPT_DIR}/design-screens`;

/** Pantallas a capturar: cada página y cada modal abierto desde ella. */
export function screensPlan(model, plans = acceptancePlan(model)) {
  const screens = [];
  for (const plan of plans) {
    const page = model.page(plan.page);
    const signIn = sessionFor(page);
    screens.push({ id: plan.page, module: plan.module, unit: `page ${plan.page}`, url: plan.url, signIn, open: null, figma: page.spec.reference?.figma ?? null, image: page.spec.reference?.image ?? null, file: `${SCREENS_DIR}/${plan.module}/${plan.name}.png` });
    walkTop(page.spec, (section, tab) => {
      if (tab) return;
      for (const { action, list } of sectionActions(section)) {
        if (action.kind !== 'open' || list !== 'actions' || gated(action)) continue;
        const modal = (page.spec.modals ?? []).find((m) => m.id === action.to);
        if (!modal || screens.some((s) => s.id === `${plan.page}#${modal.id}`)) continue;
        screens.push({
          id: `${plan.page}#${modal.id}`,
          module: plan.module,
          unit: `page ${plan.page}`,
          url: plan.url,
          signIn,
          open: { press: action.label, dialog: modal.title ?? null },
          figma: modal.reference?.figma ?? null,
          image: modal.reference?.image ?? null,
          file: `${SCREENS_DIR}/${plan.module}/${plan.name}--${modal.id}.png`
        });
      }
    }, { tabs: 'first' });
  }
  return screens;
}

/** Índice para el agente de verificación: qué frame y qué captura corresponden a cada unidad (`module` null: el shell). */
function screensIndex(model, screens) {
  const layouts = model.layouts.map((layout) => {
    const page = model.pages.find((p) => p.layout?.name === layout.name && p.layout?.scope === layout.scope);
    const shot = page ? screens.find((s) => s.id === page.id) : null;
    return { unit: `layout ${layout.scope}/${layout.name}`, module: layout.scope === 'app' ? null : layout.scope, screen: shot?.file ?? null, figma: layout.reference?.figma ?? null, image: layout.reference?.image ?? null };
  });
  return {
    width: { env: 'FEEL_SCREEN_WIDTH', default: 1440 },
    design: model.design.figma,
    screens: [
      ...screens.map((s) => ({ unit: s.unit, module: s.module, screen: s.file, figma: s.figma, image: s.image, state: s.open ? `modal «${s.open.dialog ?? s.open.press}» open` : 'loaded' })),
      ...layouts
    ]
  };
}

function screensTest(screens, header) {
  const cases = screens.map((s) => {
    const lines = [
      ...(s.signIn ? [signInCode(s.signIn)] : []),
      `await page.goto(${q(s.url)});`,
      'await ready(page);',
      ...(s.open
        ? [
            `await action(page, ${q(s.open.press)}).click();`,
            s.open.dialog ? `await expect(page.getByRole('dialog', { name: ${q(s.open.dialog)} })).toBeVisible();` : 'await expect(dialog(page)).toBeVisible();'
          ]
        : []),
      `await page.screenshot({ path: ${q(s.file)}, fullPage: true, animations: 'disabled' });`
    ];
    return `  test(${q(s.id)}, async ({ page }) => {\n${lines.map((l) => `    ${l}`).join('\n')}\n  });`;
  });
  const helpers = ['mocks', ...['action', 'dialog'].filter((name) => cases.some((c) => c.includes(`${name}(`)))].sort();
  const adapter = ['ready', ...(screens.some((s) => s.signIn) ? ['signIn'] : [])];
  return `${header}// Screenshots for the design review against Figma (\`npm run design:screens\`): every page and every modal,
// at the frame's width (FEEL_SCREEN_WIDTH), with the acceptance data. Judged by an agent, not by pixels.
import { ${screens.some((s) => s.open) ? 'expect, test' : 'test'} } from '@playwright/test';
import { ${adapter.join(', ')} } from './adapter';
import { ${helpers.join(', ')} } from './feel.gen';

const width = Number(process.env.FEEL_SCREEN_WIDTH ?? 1440);

test.describe('design-screens', () => {
  test.use({ viewport: { width, height: 900 } });

  test.beforeEach(async () => {
    await mocks.reset();
  });

${cases.join('\n\n')}
});
`;
}
