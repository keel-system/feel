// Las sondas de robustez (PLAN-FEEL-REACT.md, R2): apps de fixtures/workspace que fuerzan lo que `store` no
// ejercita. No tienen golden: su red es react-check (`--app <sonda>`). Aquí se fija lo barato: que están listas,
// que generan y QUÉ deja el generador sin resolver (el inventario de TODO(feel) por tipo). Un TODO nuevo o uno que
// desaparece es una decisión, no un efecto secundario.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { todoInventory } from '../src/lib/todos.js';
import { appDir, feelReact, fixtureWorkspace } from './helpers.js';

const EXPECTED = {
  // Todos los widgets, tipos, validaciones, formatos y condiciones: el generador lo resuelve todo, salvo la acción
  // masiva `custom`, que es del agente.
  'forms-edge': { 'custom-action': 1, 'section-notes': 1 },
  // Un contrato pobre: cada sitio donde el generador se rinde sin que el diseño deje de estar listo.
  'contract-edge': {
    'action-is-read': 1,
    'body-required': 1,
    'button-style': 1,
    'button-unwired': 1,
    'chart-fields': 1,
    // Lo que se ve de un custom es del agente; sus datos y acciones ya están en el hook.
    'custom-section': 3,
    'form-no-submit': 1,
    optimistic: 1,
    'options-no-collection': 1,
    'options-not-query': 1,
    'page-no-count': 1,
    'page-no-param': 1,
    'points-no-operation': 1,
    'record-no-operation': 1,
    'record-not-single': 1,
    'region-custom': 1,
    'rows-no-collection': 1,
    'rows-no-operation': 1,
    'search-no-param': 1,
    'sort-no-param': 1,
    'unresolved-args': 1,
    'upload-path-params': 1
  },
  // Lo que rodea a las páginas: la acción custom, el idioma sin textos comunes y la región de avisos sin banner.
  'shell-edge': { 'custom-action': 2, 'i18n-untranslated': 1, 'region-notifications': 1 },
  // Lo que una SPA hace con la página abierta: el generador lo resuelve todo, salvo
  // cerrar una sesión por un id que nadie tiene.
  'live-edge': { 'auth-operation-args': 1, 'region-custom': 1 }
};

// Lo que hace compilar cada sonda (react-check lo juzga con tsc; aquí, barato y en cada `npm test`).
const read = (project, file) => fs.readFileSync(path.join(project, file), 'utf8');
const EMITTED = {
  'forms-edge': (project) => {
    // D24: con on.success.reset y sin aviso, la aceptación comprueba que el envío llegó y que el campo queda vacío.
    assert.match(read(project, 'accept/people/directory.accept.gen.ts'), /newsletter[\s\S]+toHaveValue\(''\)/);
    // F12: la aceptación escribe en un input de color un hex, no un texto.
    assert.ok(read(project, 'accept/people/sign-up.accept.gen.ts').includes('field(page, "Color favorito").fill("#336699")'));
    // F20: un éxito sin nada a la vista (on.success: {}) se comprueba en el servidor, no con un aviso que nadie emite.
    assert.match(read(project, 'accept/people/directory.accept.gen.ts'), /«newsletter» se envía[\s\S]*?await expect\.poll\(\(\) => mocks\.sent\("POST", "\/[^"]+"\)\)\.toBe\(true\);/);
    const accept = read(project, 'accept/people/directory.accept.gen.ts');
    const view = read(project, 'src/modules/people/pages/directory/directory-page.tsx');
    // F75: la descripción de una sección es del plano, no un texto de la pantalla.
    assert.doesNotMatch(read(project, 'src/modules/people/messages.gen.ts') + view, /Rejilla de tarjetas/);
    // F76: un filtro de varios valores se siembra con sus opciones y viaja separado por comas; F81: la aceptación lo elige.
    assert.match(view, /<MultiSelect name="area"/);
    assert.match(view, /data\.getAll\('area'\)\.join\(','\)/);
    assert.match(accept, /await pickFilter\(page, "Área", "Diseño", "area", labels\.search\);/);
    assert.match(accept, /await pickFilter\(page, "Antigüedad", "Más de un año", "since", labels\.search\);/);
    // F113: lo elegido en un campo rellena otro (options.set).
    assert.match(read(project, 'src/modules/people/pages/sign-up/use-sign-up.gen.ts'), /form\.setValue\('planName', valueOr\(personalPlanChosen, 'name', ''\)\);/);
    // F77: un dato suelto de la tarjeta con su formato.
    assert.match(read(project, 'src/modules/people/pages/directory/use-directory.gen.ts'), /field: 'joinedAt',\s*format: 'date'/);
  },
  'contract-edge': (project) => {
    const items = read(project, 'src/modules/stock/pages/items/use-items.gen.ts');
    // F5: `data` es opcional en el sobre de listItems (y `items` en el de listLogs): sin él, filas vacías.
    assert.match(items, /const rows = \(data\.data \?\? \[\]\);/);
    assert.match(items, /const rows = \(data\.items \?\? \[\]\);/);
    // F6: unas opciones sin colección no dejan una query sin leer.
    assert.doesNotMatch(read(project, 'src/modules/stock/pages/new-item/use-new-item.gen.ts'), /categoryOptions/);
    // F3: el contrato exige `stock`, que el formulario solo enseña a veces: se envía tipado como el contrato.
    assert.match(read(project, 'src/modules/stock/pages/new-item/use-new-item.gen.ts'), /body: values as CreateItemBody/);
    // F21: un custom que lee una operación tiene su hook (respuesta entera; filas si es una colección) y lo usa.
    const board = read(project, 'src/modules/stock/pages/board/use-board.gen.ts');
    const hook = (name) => board.slice(board.indexOf(`export function ${name}(`)).split('\n}\n')[0];
    assert.match(hook('useStockBoardSection'), /const \{ data \} = useSuspenseQuery\(listItemsQuery\(\)\);[\s\S]*\n {4}data,\n {4}rows: \(data\.data \?\? \[\]\),/);
    assert.match(hook('useStockGaugeSection'), /\n {4}data,/);
    assert.doesNotMatch(hook('useStockGaugeSection'), /rows/);
    const component = (id) => read(project, `src/modules/stock/components/${id}/${id}.tsx`);
    assert.match(component('stock-board'), /export function StockBoard\(\{ open \}: \{ open: \(modal: 'figures'\) => void \}\)/);
    assert.match(component('stock-board'), /section\.rows\.length === 0 \? <EmptyState message=\{section\.text\.empty\} \/> : null/);
    // Con visible, oculta no pide sus datos: decide un componente y carga otro.
    assert.match(component('stock-gauge'), /return visible \? <StockGaugeContent \/> : null;/);
    assert.match(component('figures-map'), /const section = useFiguresMapSection\(\{ close \}\);/);
    const view = read(project, 'src/modules/stock/pages/board/board-page.tsx');
    assert.match(view, /<AsyncBoundary>\s*<StockBoard open=\{setModal\} \/>\s*<\/AsyncBoundary>/);
    // La ruta precarga lo que lee, como el resto de secciones.
    assert.match(read(project, 'src/app/router.gen.tsx'), /prefetchQuery\(getStatsQuery\(\)\)/);
  },
  'shell-edge': (project) => {
    // F7: con routing.notFound, la vista común de «no encontrado» no se importa.
    assert.doesNotMatch(read(project, 'src/app/router.gen.tsx'), /NotFoundView/);
    // F8: con el token en una cookie, la respuesta del login y del refresh no se guarda sin leerla.
    assert.doesNotMatch(read(project, 'src/common/lib/auth.gen.ts'), /const data = /);
    // F13: las capturas abren la página con la flag que la hace existir (y la puerta, igual).
    assert.match(read(project, 'accept/design-screens.gen.ts'), /await features\(page, \["beta-reports"\]\);\s+await signIn\(page, \["admin"\]\);\s+await page\.goto\("\/admin\/reports"\)/);
    // F9: la entrada de navegación con feature conserva el tipo de `to`.
    assert.match(read(project, 'src/common/navigation.gen.ts'), /\] satisfies NavigationItem\]|satisfies NavigationItem\] : \[\]/);
  },
  'live-edge': (project) => {
    // F62: si toda la política de errores navega, no quedan parámetros sin leer (no compilaba).
    const errors = read(project, 'src/common/lib/errors.gen.ts');
    assert.match(errors, /function applyPolicy\(error: unknown\): boolean/);
    assert.match(errors, /reportReadError\(error: unknown, _hadData: boolean\)/);
    const tickets = read(project, 'accept/desk/tickets.accept.gen.ts');
    // F63: la primera fila es la del orden por defecto (-priority), no la del ejemplo.
    assert.match(tickets, /toBe\("\/desk\/tickets\/t-3"\)/);
    // D24: on.success.reset vacía la nota enviada y la aceptación lo comprueba.
    assert.match(read(project, 'src/modules/desk/pages/ticket/use-ticket.gen.ts'), /form\.reset\(\);\n\s+(?:useToastStore|toast)[\s\S]{0,120}form\.reset\(form\.getValues\(\)\);/);
    // F32 y F33: la tarjeta entera abre el modal por su dirección, y los textos que el diseño no dibuja van solo para el lector.
    const activity = read(project, 'src/modules/desk/pages/activity/use-activity.gen.ts');
    assert.match(activity, /rowLink: \(row: .+\) => \(\{ to: '[^']*agents\/\$agentId'/);
    assert.match(activity, /titleHidden: true/);
    assert.match(read(project, 'accept/desk/activity.accept.gen.ts'), /getByRole\('link', \{ name: "Grace Hopper", exact: true \}\)/);
    // P3: la barra lateral es un panel por debajo de 1024 px; lo suelto de la cabecera se ve en «extras» por debajo de 768.
    const shell = read(project, 'src/common/layouts/main-layout.tsx');
    assert.match(shell, /<aside data-feel-region="navigation" id="navigation-panel" popover="auto" className="[^"]* lg:static lg:block /);
    const bar = read(project, 'src/common/layouts/main-layout-actions.tsx');
    assert.match(bar, /<Button popoverTarget="navigation-panel" className="lg:hidden">/);
    assert.match(bar, /export function ExtrasActions\(\) \{\n  const header = useHeaderRegion\(\);[\s\S]+md:hidden[\s\S]+header\.actions\.activity\.link/);
    assert.match(read(project, 'src/common/layouts/use-main-layout.gen.ts'), /min-width: 768px[\s\S]+min-width: 1024px/);
    // F64: con 5xx: error, la fila se va antes de salir de la página; su vuelta ya no se ve.
    const gone = tickets.slice(tickets.indexOf('«Descartar» quita la fila al momento"')).split('\n  });')[0];
    assert.match(gone, /toHaveCount\(0\);\n.*toBe\("\/desk"\);\n.*toBe\("\/desk\/error"\);$/);
  }
};

for (const [app, expected] of Object.entries(EXPECTED)) {
  test(`sonda ${app}: lista, genera y deja los TODO(feel) esperados`, () => {
    const ws = fixtureWorkspace({ app });
    try {
      const built = feelReact(ws, 'build', app, '--defaults');
      assert.equal(built.status, 0, built.out);
      const project = appDir(ws, app);
      const { byKind, items } = todoInventory(project);
      assert.deepEqual(byKind, expected, items.map((i) => `${i.kind} ${i.file}:${i.line} ${i.text}`).join('\n'));
      // Un TODO de una línea dentro de un objeto literal no lleva coma (F1): es un comentario, no una entrada.
      for (const item of items) {
        const line = fs.readFileSync(path.join(project, item.file), 'utf8').split('\n')[item.line - 1];
        assert.doesNotMatch(line.trim(), /^\/\/.*,$/, `${item.file}:${item.line}`);
      }
      EMITTED[app]?.(project);
    } finally {
      fs.rmSync(ws, { recursive: true, force: true });
    }
  });
}

test('dos páginas de un módulo con el mismo id de custom, y una lee datos: se avisa, no se comparte el componente', () => {
  const ws = fixtureWorkspace({ app: 'contract-edge' });
  try {
    const file = path.join(ws, 'specs/contract-edge/modules/stock/pages/overview.page.feel.yaml');
    fs.appendFileSync(file, '  - id: stock-gauge\n    type: custom\n    description: Otra aguja.\n');
    const built = feelReact(ws, 'build', 'contract-edge', '--defaults');
    assert.notEqual(built.status, 0);
    assert.match(built.out, /sección custom "stock-gauge"/);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('F122: el máximo de un multiselect llega a la vista con su campo', () => {
  const ws = fixtureWorkspace({ app: 'store' });
  const file = path.join(ws, 'specs/store/modules/admin/pages/product-new.page.feel.yaml');
  const spec = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, spec.replace(/( +)widget: multiselect\n/, '$&$1validation: { max: 3 }\n'));
  assert.notEqual(fs.readFileSync(file, 'utf8'), spec);
  const built = feelReact(ws, 'build', 'store', '--defaults', '--accept-unapproved');
  assert.equal(built.status, 0, built.stderr);
  const hook = fs.readFileSync(path.join(ws, 'apps/store-react/src/modules/admin/pages/product-new/use-product-new.gen.ts'), 'utf8');
  assert.match(hook, /widget: 'multiselect'.*max: 3/);
});
