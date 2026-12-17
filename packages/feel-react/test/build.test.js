import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const first = feelReact(ws, 'build', 'shop', '--defaults');

/** Todos los archivos de código emitidos, relativos al proyecto. */
function sources(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sources(full, base);
    return /\.(tsx?|css)$/.test(e.name) ? [path.relative(base, full).split(path.sep).join('/')] : [];
  });
}

test('build genera el proyecto y su manifiesto', () => {
  assert.equal(first.status, 0, first.out);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.equal(manifest.generator, 'feel-react');
  assert.equal(manifest.app, 'shop');
  assert.equal(manifest.files['src/app/router.gen.tsx'].owner, 'generator');
  assert.equal(manifest.files['src/modules/catalog/pages/product-list/product-list-page.tsx'].owner, 'agent');
  assert.equal(JSON.parse(read(ws, 'feel-stack.json')).router, 'tanstack-router');
});

test('router: guardas por acceso y rol, páginas perezosas, layout en el shell', () => {
  const router = read(ws, 'src/app/router.gen.tsx');
  assert.match(router, /path: '\/admin\/products\/new',[\s\S]*?requireAccess\(context, location, \{ authenticated: true, roles: \['admin'\], permissions: \[\] \}\)/);
  assert.match(router, /path: '\/catalog',[\s\S]*?authenticated: false/);
  assert.match(router, /lazyRouteComponent\(\(\) => import\('\.\.\/modules\/catalog\/pages\/product-list\/product-list-page'\), 'ProductListPage'\)/);
  assert.match(router, /import \{ MainLayout \} from '\.\.\/common\/layouts\/main-layout';/);
  assert.match(router, /throw redirect\(\{ href: '\/catalog' \}\)/, "'/' redirige a routing.home");
  assert.match(router, /validateSearch: z\.object\(\{\n {4}q: z\.string\(\)\.optional\(\),/);
  assert.match(read(ws, 'src/app/guards.ts'), /LOGIN_PATH: string \| null = '\/catalog'/);
});

test('ningún módulo se importa estáticamente fuera de su carpeta', () => {
  for (const file of sources(projectDir(ws))) {
    const text = read(ws, file);
    const own = /^src\/modules\/([^/]+)\//.exec(file)?.[1];
    for (const [, target] of text.matchAll(/^import [^;]*? from '([^']+)';$/gm)) {
      if (!target.startsWith('.')) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), target));
      const module = /^src\/modules\/([^/]+)\//.exec(resolved)?.[1];
      assert.ok(!module || module === own, `${file} importa ${resolved}`);
    }
  }
});

test('design system: colores y medidas solo en el tema', async () => {
  const theme = read(ws, 'src/app/theme/theme.css');
  assert.match(theme, /themes: false;/);
  // Con @feel-system/ui compilada, un tema de marca con sus tokens; sin ella (un clon recién hecho, un sandbox), el tema
  // hereda el base por su nombre (theme.js). Se mide lo que toca, no lo que haya en este equipo.
  const compiled = await import('@feel-system/ui/theme/object').then(() => true, () => false);
  const brand = compiled ? 'shop-light' : 'feel-light';
  assert.match(theme, new RegExp(`name: "${brand}";\\n {2}default: true;`));
  // Sin theme.dark (el diseño no tiene modo oscuro) hay un solo tema, que no cambia con el sistema. Con él, dos:
  // lo vigila el golden de store.
  assert.equal(theme.match(/@plugin "@feel-system\/ui\/theme"/g).length, 1);
  assert.match(theme, new RegExp(`name: "${brand}";[\\s\\S]*?prefersdark: false;`));
  assert.doesNotMatch(theme, /shop-dark/);
  assert.match(theme, /The design has no dark mode/);
  assert.doesNotMatch(read(ws, 'src/common/lib/themes.gen.ts'), /dark/);
  // Los tokens sembrados solo si hay de dónde leerlos.
  if (compiled) assert.match(theme, /--color-primary: oklch\(/);
  else assert.match(theme, /tokens inherited from the built-in "feel-light" theme/);
  for (const file of sources(projectDir(ws)).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'))) {
    const text = read(ws, file);
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b|rgba?\(|oklch\(/, `${file}: color fuera del tema`);
    assert.doesNotMatch(text, /className="[^"]*\[[^\]]+\]/, `${file}: valor arbitrario de Tailwind`);
    assert.doesNotMatch(text, /className=\{`/, `${file}: clase construida`);
  }
});

test('textos del spec en el catálogo del módulo, no en JSX', () => {
  assert.match(read(ws, 'src/modules/catalog/messages.gen.ts'), /productList: \{\n {6}title: 'Productos',/);
  assert.match(read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx'), /\{messages\.pages\.productList\.title\}/);
  assert.match(read(ws, 'src/common/navigation.gen.ts'), /label: 'Administración', to: '\/admin\/products\/new'.*roles: \['admin'\]/);
});

test('capa de API: tipos del contrato, solo las operaciones usadas, señal de Query y mocks', () => {
  assert.match(read(ws, 'src/api/catalog/schema.gen.d.ts'), /^\/\/ @generated[\s\S]*export interface paths \{\n {4}"\/products": \{/);
  const queries = read(ws, 'src/api/catalog/queries.gen.ts');
  assert.match(queries, /export const listProductsQuery = \(params: ListProductsParams = \{\}\) =>/);
  assert.match(queries, /queryFn: \(\{ signal \}\) => request\(catalogApi\.GET\('\/products', \{ params, signal \}\)\)/);
  assert.match(queries, /export const getProductQuery = \(params: GetProductParams\) =>/, 'params de ruta obligatorios: sin valor por defecto');
  assert.doesNotMatch(queries + read(ws, 'src/api/catalog/mutations.gen.ts'), /updateProduct/, 'una operación que el diseño no usa no se emite');
  const mutations = read(ws, 'src/api/catalog/mutations.gen.ts');
  assert.match(mutations, /mutationFn: \(\{ params \}: DeleteProductVariables\) => request\(catalogApi\.DELETE\('\/products\/\{id\}', \{ params \}\)\)/);
  assert.match(mutations, /mutationFn: \(\{ body \}: CreateProductVariables\) => request\(catalogApi\.POST\('\/products', \{ body \}\)\)/);
  assert.match(read(ws, 'src/api/catalog/types.gen.ts'), /export interface DeleteProductVariables \{\n {2}params: DeleteProductParams;\n\}/);
  assert.match(read(ws, 'src/api/catalog/keys.gen.ts'), /listProducts: \(params: ListProductsParams\) => \[\.\.\.all, 'listProducts', params\] as const,/);

  const mocks = read(ws, 'src/api/catalog/mocks.gen.ts');
  assert.match(mocks, /import \{ http, HttpResponse \} from 'msw\/http';/);
  assert.match(mocks, /http\.delete\(apiUrl\('\/products\/:id'\), \(\) =>\n {4}new HttpResponse\(null, \{ status: 204 \}\),/);
  assert.match(mocks, /name: 'Desk lamp',/, 'el ejemplo del contrato, con el estilo del proyecto');
  assert.match(mocks, /http\.post\(apiUrl\('\/products'\), \(\) =>\n {4}HttpResponse\.json\(\{\n {6}name: 'Name 1',[\s\S]*?id: '1',\n {4}\}, \{ status: 201 \}\)/, 'sin ejemplo: derivado del schema');
  assert.match(read(ws, 'src/app/mocks.gen.ts'), /export const handlers = \[\.\.\.catalogHandlers\];/);

  const http = read(ws, 'src/common/lib/http.ts');
  assert.match(http, /AbortSignal\.any\(\[input\.signal, AbortSignal\.timeout\(TIMEOUT_MS\)\]\)/);
  assert.match(http, /export class ApiError extends Error/);
  assert.match(read(ws, 'src/main.tsx'), /if \(env\.apiMocks\) \{\n {2}const \[\{ network \}, \{ handlers \}\] = await Promise\.all\(\[import\('virtual:msw'\), import\('\.\/app\/mocks\.gen'\)\]\);/);
  assert.match(read(ws, 'src/test/setup.ts'), /server\.listen\(\{ onUnhandledFrame: 'error' \}\)/);
  assert.match(read(ws, 'src/test/api.test.ts'), /aborts the HTTP request when the query is cancelled/);
  assert.ok(!fs.existsSync(path.join(projectDir(ws), 'src/app/env.ts')), 'env vive en common (api y common no importan app)');
});

test('common: componentes con variantes literales, catálogo, toasts y confirmaciones montados', () => {
  assert.match(read(ws, 'src/common/components/button/button.variants.ts'), /export const buttonVariants = cva\('btn', \{[\s\S]*?primary: 'btn-primary',/);
  assert.match(read(ws, 'src/common/components/form-controls/form-controls.variants.ts'), /export const inputVariants = cva\('input w-full'/);
  const catalogJson = JSON.parse(read(ws, 'src/common/components/catalog.json'));
  assert.ok(catalogJson.components.some((c) => c.name === 'data-table' && c.aliases.includes('table')));
  const providers = read(ws, 'src/app/providers.tsx');
  assert.match(providers, /<Toaster \/>\n {6}<ConfirmDialog \/>/);
  assert.match(read(ws, 'src/common/sections/form-section.tsx'), /form\.handleSubmit\(onSubmit\)/);
  assert.match(read(ws, 'src/common/messages.ts'), /confirmTitle: /);
  assert.ok(JSON.parse(read(ws, 'package.json')).dependencies['react-hook-form']);
});

test('páginas: lógica generada por sección, vista sembrada, loader con las mismas queryOptions', () => {
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  assert.equal(manifest.files['src/modules/catalog/pages/product-list/use-product-list.gen.ts'].owner, 'generator');

  const list = read(ws, 'src/modules/catalog/pages/product-list/use-product-list.gen.ts');
  assert.match(list, /const route = getRouteApi\('\/layout-app-main\/catalog'\);/);
  assert.match(list, /useSuspenseQuery\(listProductsQuery\(\{ query: \{ q: search\.q \} \}\)\)/);
  assert.match(list, /if \(!\(await confirm\(texts\.products\.rowActions\.deleteProduct\.confirm, 'error'\)\)\) return;/);
  assert.match(list, /await deleteProduct\.mutateAsync\(\{ params: \{ path: \{ id: String\(row\.id\) \} \} \}\);/);
  assert.match(list, /await reload\(queryClient\);\n\s+useToastStore\.getState\(\)\.show\(texts\.products\.rowActions\.deleteProduct\.success\.toast\);/);
  assert.match(list, /link: \(row: \(typeof rows\)\[number\]\) => \(\{ to: '\/catalog\/\$id' as const, params: \{ id: String\(row\.id\) \} \}\)/);

  const router = read(ws, 'src/app/router.gen.tsx');
  assert.match(router, /loaderDeps: \(\{ search \}\) => search,\n {2}loader: async \(\{ context, deps: search \}\) => \{\n {4}await Promise\.all\(\[\n {6}context\.queryClient\.prefetchQuery\(listProductsQuery\(\{ query: \{ q: search\.q \} \}\)\),/);
  assert.match(router, /prefetchQuery\(getProductQuery\(\{ path: \{ id: params\.id \} \}\)\)/);
  assert.match(router, /detailsTab: z\.string\(\)\.optional\(\),/, 'la pestaña activa vive en la URL');
  assert.match(router, /export const routeTree = /);

  const form = read(ws, 'src/modules/admin/pages/product-new/use-product-new.gen.ts');
  assert.match(form, /name: text\(\)\.min\(1, common\.required\)\.max\(80\),\n {2}price: number\(\(n\) => n\.min\(0\)\),\n {2}description: optional\(text\(\)\),/);
  assert.match(form, /resolver: zodResolver\(productFormSchema\)/);
  assert.match(form, /setAlert\(texts\.productForm\.on\.error\.alert\);/);
  assert.match(form, /await navigate\(\{ to: '\/catalog' \}\);/);

  const view = read(ws, 'src/modules/catalog/pages/product-list/product-list-page.tsx');
  assert.match(view, /<AsyncBoundary>\n\s+<ProductsSection \/>\n\s+<\/AsyncBoundary>/);
  assert.match(view, /<Button size="sm" variant="error" loading=\{section\.rowActions\.deleteProduct\.pending\}/);
  assert.match(view, /className=\{buttonVariants\(\{ variant: 'primary' \}\)\}/, 'style del DSL → variante de Button');
  assert.match(read(ws, 'src/modules/catalog/messages.gen.ts'), /confirm: '¿Borrar el producto\?',/);
  assert.match(read(ws, 'src/test/pages.test.tsx'), /findAllByText\('Desk lamp'\)/);
});

test('un segundo build sin --refresh se niega; check no escribe', () => {
  const again = feelReact(ws, 'build', 'shop', '--defaults');
  assert.equal(again.status, 1);
  assert.match(again.out, /--refresh/);
  const before = read(ws, 'feel-generated.json');
  const check = feelReact(ws, 'check', 'shop');
  assert.equal(check.status, 0, check.out);
  assert.equal(read(ws, 'feel-generated.json'), before);
});

test('--refresh respeta las vistas del agente y avisa de lo tocado a mano', () => {
  const view = path.join(projectDir(ws), 'src/modules/catalog/pages/product-list/product-list-page.tsx');
  fs.writeFileSync(view, 'export function ProductListPage() { return null; }\n');
  const guards = path.join(projectDir(ws), 'src/app/guards.ts');
  fs.appendFileSync(guards, '// hand edit\n');
  const refreshed = feelReact(ws, 'build', 'shop', '--refresh', '--defaults');
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.match(refreshed.out, /Conflictos[\s\S]*src\/app\/guards\.ts/);
  assert.equal(fs.readFileSync(view, 'utf8'), 'export function ProductListPage() { return null; }\n');
  assert.match(fs.readFileSync(guards, 'utf8'), /hand edit/);
});

test('un diseño no listo no se genera salvo --accept-unready', () => {
  const other = readyWorkspace();
  const page = path.join(other, 'specs/shop/modules/catalog/pages/product-list.page.feel.yaml');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('status: ready', 'status: draft'));
  const blocked = feelReact(other, 'build', 'shop', '--defaults');
  assert.equal(blocked.status, 1);
  assert.match(blocked.out, /RDY-STATUS/);
  const accepted = feelReact(other, 'build', 'shop', '--defaults', '--accept-unready');
  assert.equal(accepted.status, 0, accepted.out);
  assert.equal(JSON.parse(read(other, 'feel-generated.json')).design.acceptedUnready, true);
});
