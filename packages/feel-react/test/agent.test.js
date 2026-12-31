import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { stackSkills, workUnits } from '../src/scaffold/agent.js';
import { uiComponents } from '../src/scaffold/ui-classes.js';
import { DEPENDENCIES } from '../src/lib/stack-catalog.js';
import { locateUi } from '../src/lib/ui-source.js';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const ws = readyWorkspace();
const first = feelReact(ws, 'build', 'shop', '--defaults');
const app = projectDir(ws);
const pkg0 = () => JSON.parse(read(ws, 'package.json'));

const feelCheck = (...args) => {
  const result = spawnSync(process.execPath, ['scripts/feel-check.js', ...args], { cwd: app, encoding: 'utf8' });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
};
const write = (relative, content) => {
  fs.mkdirSync(path.dirname(path.join(app, relative)), { recursive: true });
  fs.writeFileSync(path.join(app, relative), content);
};

/** Aplica `change`, ejecuta feel:check y deshace el cambio (archivos nuevos o editados). */
function violating(files, fn) {
  const backup = files.map((f) => [f, fs.existsSync(path.join(app, f)) ? read(ws, f) : null]);
  try {
    fn();
    return feelCheck();
  } finally {
    for (const [f, content] of backup) {
      if (content === null) fs.rmSync(path.join(app, f), { force: true });
      else write(f, content);
    }
  }
}

test('payload del agente: skill por app, agentes y contexto en cada harness, docs una sola vez', () => {
  assert.equal(first.status, 0, first.out);
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  for (const file of [
    '.claude/skills/feel-generate-react/SKILL.md',
    '.opencode/skills/feel-generate-react/SKILL.md',
    '.claude/agents/feel-react-builder.md',
    '.opencode/agent/feel-react-code-reviewer.md',
    'CLAUDE.md',
    'AGENTS.md',
    'docs/feel/architecture.md',
    'docs/feel/conventions/components.md',
    'scripts/feel-check.js'
  ]) {
    assert.equal(manifest.files[file]?.owner, 'generator', file);
  }

  const skill = read(ws, '.claude/skills/feel-generate-react/SKILL.md');
  assert.match(skill, /^---\nname: feel-generate-react\n/);
  assert.match(skill, /\| `page catalog\/product-list` \| `\.\.\/\.\.\/specs\/shop\/modules\/catalog\/pages\/product-list\.page\.feel\.yaml` \| `src\/modules\/catalog\/pages\/product-list\/product-list-page\.tsx` \|/);
  assert.match(skill, /node-id=3-4/, 'la URL del frame de cada página');
  assert.match(skill, /`layout app\/main`/);
  assert.match(skill, /\*\*Evolution mode\.\*\* If `EVOLUTION\.md` exists/);
  assert.match(skill, /`feel-react-builder`[\s\S]*`\.claude\/agents`/);
  // La puerta de fidelidad es un paso del ciclo de cada unidad y de las puertas finales.
  assert.match(skill, /d\. \*\*Fidelity gate\*\*[\s\S]*npm run design:fidelity -- -g "<module>\/"/);
  assert.match(skill, /npm run design:fidelity {3}# every page with a Figma frame/);
  const builder = read(ws, '.claude/agents/feel-react-builder.md');
  assert.match(builder, /\*\*Static content is part of the view\*\*, never a design gap/);
  assert.match(builder, /feel-react figma export <url-with-node-id>/);
  assert.match(read(ws, '.claude/agents/feel-react-design-reviewer.md'), /0\. \*\*The measurement\.\*\* Run `npm run design:fidelity/);
  assert.match(read(ws, '.opencode/skills/feel-generate-react/SKILL.md'), /`\.opencode\/agent`/);

  // compose necesita las herramientas MCP de Figma: sin lista cerrada en ningún harness.
  assert.doesNotMatch(read(ws, '.claude/agents/feel-react-builder.md'), /^tools:/m);
  const opencodeCompose = read(ws, '.opencode/agent/feel-react-builder.md');
  assert.doesNotMatch(opencodeCompose, /^tools:/m);
  assert.match(opencodeCompose, /task:\n {4}"\*": deny/);
  assert.match(read(ws, '.claude/agents/feel-react-code-reviewer.md'), /^tools: Read, Grep, Glob, Bash$/m);
  assert.match(read(ws, '.opencode/agent/feel-react-code-reviewer.md'), /edit: false/);
  // design-reviewer lee Figma por MCP (sin lista cerrada) y la skill lo lanza en la revisión de diseño.
  assert.doesNotMatch(read(ws, '.claude/agents/feel-react-design-reviewer.md'), /^tools:/m);
  // I10: un constructor por módulo, en secuencia (shell y después el orden de la navegación), jueces aparte.
  assert.match(skill, /in this order: `shell` → `module catalog` → `module admin`/);
  assert.match(skill, /\| `module catalog` \| `page catalog\/product-list` \|/);
  assert.match(skill, /\| `shell` \| theme \|/);
  assert.match(skill, /\*\*Design review\*\*[\s\S]*`feel-react-design-reviewer`/);
  assert.doesNotMatch(read(ws, '.claude/agents/feel-react-builder.md'), /commonRequests/);
  // F18: una fuente se carga desde theme.css, nunca con un paquete en package.json (del generador: conflicto en cada
  // --refresh). Lo dicen las convenciones, el builder y el revisor de código.
  assert.match(read(ws, '.claude/agents/feel-react-builder.md'), /Never add dependencies: `package\.json` belongs to the generator/);
  assert.match(read(ws, '.claude/agents/feel-react-code-reviewer.md'), /`package\.json` \(and its lockfile\) unchanged: a new\s+dependency is `blocking`/);
  assert.match(read(ws, 'docs/feel/conventions/styling.md'), /\*\*Loading a font\*\*[\s\S]*never through npm/);
  // Una diferencia visible de posición, tamaño o forma no se cierra como «minor»: se arregla o es una excepción.
  assert.match(read(ws, '.claude/agents/feel-react-design-reviewer.md'), /\*\*Not `minor`\*\*: a visible\s+difference of position, size or shape/);
  assert.equal(pkg0().scripts['design:screens'], 'playwright test --project design-screens');
  // Chromium no es un paquete npm: lo descargan los pre-hooks la primera vez, no un paso manual ni postinstall.
  assert.equal(pkg0().scripts.preaccept, 'playwright install chromium');
  assert.equal(pkg0().scripts['predesign:screens'], 'playwright install chromium');
  assert.equal(pkg0().scripts.postinstall, undefined);

  for (const file of ['docs/feel/architecture.md', ...['components', 'styling', 'state', 'data', 'forms'].map((n) => `docs/feel/conventions/${n}.md`)]) {
    const text = read(ws, file);
    assert.doesNotMatch(text, /\{\{feel:|\.claude\/|\.opencode\/|CLAUDE\.md|AGENTS\.md/, `${file}: rutas de harness en una doc compartida`);
  }
  assert.match(read(ws, 'CLAUDE.md'), /docs\/feel\/architecture\.md/);
  assert.match(read(ws, 'README.md'), /EVOLUTION\.md/);
  const pkg = JSON.parse(read(ws, 'package.json'));
  assert.equal(pkg.scripts['feel:check'], 'node scripts/feel-check.js');
  assert.equal(pkg.scripts['feel:catalog'], 'node scripts/feel-check.js --write-catalog');
  assert.equal(manifest.files['src/common/components/catalog.json'].owner, 'agent');
  assert.ok(fs.existsSync(path.join(app, 'src/test/render-route.tsx')));
  assert.match(read(ws, 'src/test/pages.test.tsx'), /import \{ renderAt \} from '\.\/render-route';/);
});

test('skills de la pila: en cada harness, con las versiones instaladas, y las clases de feel-ui', () => {
  const manifest = JSON.parse(read(ws, 'feel-generated.json'));
  for (const name of ['feel-ui', 'feel-react-data', 'feel-react-routing', 'feel-react-forms', 'feel-react-state']) {
    for (const dir of ['.claude/skills', '.opencode/skills']) {
      const file = `${dir}/${name}/SKILL.md`;
      assert.equal(manifest.files[file]?.owner, 'generator', file);
      const text = read(ws, file);
      assert.match(text, new RegExp(`^---\\nname: ${name}\\ndescription: .{80,}\\n---\\n`), `${file}: frontmatter`);
      assert.doesNotMatch(text, /\{\{feel:/, `${file}: tokens sin resolver`);
    }
  }
  assert.match(read(ws, '.claude/skills/feel-react-forms/SKILL.md'), new RegExp(`\`zod\` ${DEPENDENCIES.zod.version.replace(/\./g, '\\.')}`));
  assert.match(read(ws, '.claude/skills/feel-react-state/SKILL.md'), new RegExp(`\`zustand\` ${DEPENDENCIES.zustand.version.replace(/\./g, '\\.')}`));
  assert.match(read(ws, '.claude/skills/feel-ui/SKILL.md'), /`docs\/feel\/ui-classes\.md`/);
  assert.match(read(ws, 'CLAUDE.md'), /`feel-ui`, `feel-react-data`, `feel-react-routing`, `feel-react-forms`, `feel-react-state`/);
  assert.match(read(ws, 'AGENTS.md'), /\*\*Skills of the stack\*\* \(`\.opencode\/skills`\)/);

  const doc = read(ws, 'docs/feel/ui-classes.md');
  assert.equal(manifest.files['docs/feel/ui-classes.md']?.owner, 'generator');
  assert.match(doc, /^\| `navbar` \| `navbar-start` `navbar-center` `navbar-end` \| — \| — \| — \|$/m);
  assert.match(doc, /^\| `btn` \| .* \| `button` \|$/m, 'marca el wrapper de common');
  assert.match(doc, /^\| `join` \| .*any group of controls/m, 'join no es solo de pagination');
});

test('skills de la pila: solo las de las opciones elegidas', () => {
  assert.deepEqual(stackSkills({ router: 'tanstack-router', serverState: 'other', clientState: 'zustand', forms: 'react-hook-form-zod' }), [
    'feel-ui',
    'feel-react-routing',
    'feel-react-forms',
    'feel-react-state'
  ]);
});

test('clases de feel-ui: cada una existe en el CSS de la librería y no se cuelan las ajenas', () => {
  const components = uiComponents();
  const menu = components.find((c) => c.name === 'menu');
  assert.ok(menu.classes.includes('menu-horizontal'));
  assert.ok(!menu.classes.includes('btn'), 'menu restila btn, pero btn no es suyo');
  assert.equal(components.find((c) => c.name === 'button').base, 'btn');
  assert.ok(!components.some((c) => c.name === 'calendar'), 'el tema del calendario de terceros no es un componente');
  const compiled = path.join(locateUi().dir, 'feel.css');
  if (!fs.existsSync(compiled)) return; // librería sin compilar: lo demás ya está comprobado
  const css = fs.readFileSync(compiled, 'utf8');
  for (const { classes } of components) for (const cls of classes) assert.ok(css.includes(`.${cls}`), `${cls} no está en feel.css`);
});

test('feel:check: verde recién generado', () => {
  const result = feelCheck();
  assert.equal(result.status, 0, result.out);
});

test('feel:check: fronteras entre módulos y de common', () => {
  const view = 'src/modules/admin/pages/product-new/product-new-page.tsx';
  const crossModule = violating([view], () => {
    fs.appendFileSync(path.join(app, view), "import { ProductListPage } from '../../../catalog/pages/product-list/product-list-page';\n");
  });
  assert.equal(crossModule.status, 1);
  assert.match(crossModule.out, /\[modules\] src\/modules\/admin\/pages\/product-new\/product-new-page\.tsx:\d+: imports module "catalog"/);

  const fromCommon = violating(['src/common/lib/bad.ts'], () => write('src/common/lib/bad.ts', "export { routeTree } from '../../app/router.gen';\n"));
  assert.match(fromCommon.out, /\[modules\] src\/common\/lib\/bad\.ts:1: src\/common imports src\/app/);
});

test('feel:check: promoción a common y variante antes que componente', () => {
  const twice = ['src/modules/catalog/components/price-tag/price-tag.tsx', 'src/modules/admin/components/price-tag/price-tag.tsx'];
  const promoted = violating(twice, () => twice.forEach((f) => write(f, 'export function PriceTag() { return null; }\n')));
  assert.match(promoted.out, /\[promotion\] src\/modules\/\*\/components\/price-tag: defined by (catalog, admin|admin, catalog): promote it/);

  const redefined = ['src/modules/catalog/components/button/button.tsx'];
  const own = violating(redefined, () => write(redefined[0], 'export function Button() { return null; }\n'));
  assert.match(own.out, /\[promotion\] .*redefines the common component "button": add a variant/);
});

test('feel:check: colores, valores arbitrarios, estilos en línea y clases construidas', () => {
  const file = 'src/modules/catalog/components/promo/promo.tsx';
  const result = violating([file], () =>
    write(
      file,
      [
        '// a comment with #fff is fine',
        'const tone = "info";',
        'export function Promo() {',
        '  return (',
        '    <div className="bg-[#0f0] w-[13px] p-4" style={{ color: "red" }}>',
        '      <span className={`badge-${tone}`}>#bada55</span>',
        '      <p className="text-base-content/70">ok</p>',
        '    </div>',
        '  );',
        '}',
        ''
      ].join('\n')
    )
  );
  assert.equal(result.status, 1);
  assert.match(result.out, /\[theme\] src\/modules\/catalog\/components\/promo\/promo\.tsx:5: raw color "#0f0"/);
  assert.match(result.out, /\[theme\] .*:5: arbitrary value "w-\[13px\]"/);
  assert.match(result.out, /\[theme\] .*:5: inline style/);
  assert.match(result.out, /\[classes\] .*:6: class built at runtime/);
  assert.match(result.out, /raw color "#bada55"/);
  assert.doesNotMatch(result.out, /:1: /, 'los comentarios no cuentan');
  assert.doesNotMatch(result.out, /promo\.tsx:7: /, 'un token con opacidad no es un valor arbitrario');
});

test('feel:check: el movimiento se declara en el diseño; una vista solo matiza colores, opacidad o posición', () => {
  const file = 'src/modules/catalog/components/promo/promo.tsx';
  const css = 'src/modules/catalog/components/promo/promo.css';
  const line = (classes) => `export const x = '${classes}';`;
  const result = violating([file, css], () => {
    write(file, ['p-4 transition-all', 'hover:animate-bounce', 'transition-opacity duration-700', 'transition-colors duration-200 motion-reduce:animate-none'].map(line).join('\n'));
    write(css, '/* @keyframes in a comment */\n@keyframes promo { to { width: 10px } }\n');
  });
  assert.equal(result.status, 1);
  assert.match(result.out, /\[motion\] .*promo\.tsx:1: "transition-all"/);
  assert.match(result.out, /\[motion\] .*promo\.tsx:2: "animate-bounce"/);
  assert.match(result.out, /\[motion\] .*promo\.tsx:3: "duration-700": over 500 ms/);
  assert.doesNotMatch(result.out, /promo\.tsx:4/);
  assert.match(result.out, /\[motion\] .*promo\.css:2: "@keyframes promo"/);
  assert.doesNotMatch(result.out, /promo\.css:1/);
});

test('feel:check: el catálogo sigue a las variantes reales y feel:catalog lo sincroniza', () => {
  const variants = 'src/common/components/badge/badge.variants.ts';
  const extra = 'src/common/components/chip/chip.variants.ts';
  const files = [variants, extra, 'src/common/components/catalog.json'];
  const result = violating(files, () => {
    write(variants, read(ws, variants).replace("      ghost: 'badge-ghost',\n", "      ghost: 'badge-ghost',\n      subtle: 'badge-ghost opacity-70',\n"));
    write(extra, "import { cva } from 'class-variance-authority';\n\nexport const chipVariants = cva('badge', { variants: { size: { sm: 'badge-sm', lg: 'badge-lg' }, look: looks } });\n\nconst looks = { flat: '', raised: 'shadow' };\n");
    const drift = feelCheck();
    assert.match(drift.out, /\[catalog\] .*variants of "badge" differ from badge\.variants\.ts: run npm run feel:catalog/);
    assert.match(drift.out, /\[catalog\] .*"chip" is not listed/);

    const synced = feelCheck('--write-catalog');
    assert.equal(synced.status, 0, synced.out);
    const catalog = JSON.parse(read(ws, 'src/common/components/catalog.json'));
    assert.ok(catalog.components.find((c) => c.name === 'badge').variants.tone.includes('subtle'));
    assert.deepEqual(catalog.components.find((c) => c.name === 'chip').variants, { size: ['sm', 'lg'], look: ['flat', 'raised'] }, 'también los de una constante (F164)');
    assert.ok(catalog.components.find((c) => c.name === 'form-controls').variants.input, 'los componentes con varios cva se listan por control');
  });
  assert.equal(result.status, 0, result.out);
});

test('feel:check: generados intactos y EVOLUTION.md resuelto', () => {
  const generatedFile = 'src/common/stores/toast.store.ts';
  const edited = violating([generatedFile], () => fs.appendFileSync(path.join(app, generatedFile), '// tweak\n'));
  assert.match(edited.out, /\[generated\] src\/common\/stores\/toast\.store\.ts: generated file edited by hand/);

  const dependency = violating(['package.json'], () => write('package.json', read(ws, 'package.json').replace('"dependencies": {', '"dependencies": {\n    "date-fns": "4.1.0",')));
  assert.equal(dependency.status, 0, `npm install <pkg> no es una edición prohibida: ${dependency.out}`);

  const pending = violating(['EVOLUTION.md'], () => write('EVOLUTION.md', '# Evolution of shop\n'));
  assert.match(pending.out, /\[evolution\] EVOLUTION\.md: pending design changes/);
});

test('unidades: un módulo con más de 6 páginas se reparte en tandas consecutivas', () => {
  const pages = Array.from({ length: 8 }, (_, i) => ({ id: `big/p${i}` }));
  const model = {
    layouts: [{ name: 'main', scope: 'app' }, { name: 'side', scope: 'big' }],
    navigation: [{ module: 'big' }],
    modules: [{ name: 'small', pages: [{ id: 'small/a' }] }, { name: 'big', pages }]
  };
  const units = workUnits(model);
  assert.deepEqual(units.map((u) => u.id), ['shell', 'module big (1/2)', 'module big (2/2)', 'module small']);
  assert.deepEqual(units.map((u) => u.pages.length), [0, 6, 2, 1]);
  assert.deepEqual(units[1].layouts.map((l) => l.name), ['side'], 'los layouts del módulo van en su primera tanda');
  assert.deepEqual(units[0].layouts.map((l) => l.name), ['main']);
});
