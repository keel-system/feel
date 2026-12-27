// El payload del agente (E11 de PLAN-FEEL-EXPO.md): skill orquestadora, agentes, skills de la pila y de servicio en
// cada harness, el contexto con las skills y el MCP oficiales de Expo, feel:check y EVOLUTION.md tras un --refresh.
// Se genera con la CLI sobre la fixture `store`, como el usuario, para que feel-generated.json exista.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildAppModel } from '@feel-system/feel-core/gen';
import { fixtureWorkspace } from '../../feel-react/test/helpers.js';
import { EXPO_MCP_URL, EXPO_PLUGIN, SERVICE_SKILLS, STACK_SKILLS, skillsOf } from '../src/scaffold/agent.js';
import { scaffoldApp } from '../src/scaffold/index.js';
import { DEPENDENCIES } from '../src/lib/stack-catalog.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'cli.js');
const run = (cwd, ...args) => {
  const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
};

const ws = fixtureWorkspace();
const first = run(ws, CLI, 'build', 'specs/store', '--defaults', '--app-id', 'com.example.store');
const app = path.join(ws, 'apps', 'store-expo');
const read = (relative) => fs.readFileSync(path.join(app, relative), 'utf8');
const write = (relative, content) => {
  fs.mkdirSync(path.dirname(path.join(app, relative)), { recursive: true });
  fs.writeFileSync(path.join(app, relative), content);
};
const feelCheck = (...args) => run(app, 'scripts/feel-check.mjs', ...args);

/** Aplica `fn`, ejecuta feel:check y deshace el cambio (archivos nuevos o editados). */
function violating(files, fn) {
  const backup = files.map((f) => [f, fs.existsSync(path.join(app, f)) ? read(f) : null]);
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

test('payload del agente: skill por app, agentes, skills y contexto en cada harness; docs una sola vez', () => {
  assert.equal(first.status, 0, first.out);
  assert.match(first.out, /\/feel-generate-expo/, 'el siguiente paso nombra la skill');
  const manifest = JSON.parse(read('feel-generated.json'));
  for (const file of [
    '.claude/skills/feel-generate-expo/SKILL.md',
    '.opencode/skills/feel-generate-expo/SKILL.md',
    '.claude/agents/feel-expo-builder.md',
    '.opencode/agent/feel-expo-code-reviewer.md',
    '.claude/skills/feel-expo-ui/SKILL.md',
    '.opencode/skills/feel-expo-eas-release/SKILL.md',
    'CLAUDE.md',
    'AGENTS.md',
    'docs/feel/architecture.md',
    'docs/feel/conventions/styling.md',
    'scripts/feel-check.mjs'
  ]) {
    assert.equal(manifest.files[file]?.owner, 'generator', file);
  }
  // Las declaraciones de Expo son semillas: el equipo añade allí sus servidores y plugins.
  assert.equal(manifest.files['.mcp.json']?.owner, 'agent');
  assert.equal(manifest.files['.claude/settings.json']?.owner, 'agent');
  assert.deepEqual(JSON.parse(read('.mcp.json')), { mcpServers: { expo: { type: 'http', url: EXPO_MCP_URL } } });
  assert.deepEqual(JSON.parse(read('.claude/settings.json')), { enabledPlugins: { [EXPO_PLUGIN]: true } });

  const skill = read('.claude/skills/feel-generate-expo/SKILL.md');
  assert.match(skill, /^---\nname: feel-generate-expo\n/);
  assert.match(skill, /in this order: `shell` → `module storefront` → `module catalog` → `module admin` → `module auth`/);
  assert.match(skill, /\| `module catalog` \| `page catalog\/product-list` \| `\.\.\/\.\.\/specs\/store\/modules\/catalog\/pages\/product-list\.page\.feel\.yaml`, `\.\.\/\.\.\/specs\/store\/fragments\/product-fields\.fragment\.feel\.yaml` \| `src\/modules\/catalog\/pages\/product-list\/product-list-screen\.tsx` \| `src\/modules\/catalog\/pages\/product-list\/use-product-list\.gen\.ts` \| https:\/\/www\.figma\.com\/design\/fixture\/store\?node-id=3-1 \|/);
  // El layout en drawer lo viste el menú (del agente); el de pila, solo el tema.
  assert.match(skill, /\| `shell` \| `layout app\/main` \(drawer\) \| .* \| `src\/common\/navigation\/navigation-menu\.tsx` \| `src\/app\/\(main\)\/_layout\.tsx` \|/);
  assert.match(skill, /\| `module admin` \| `layout admin\/admin-shell` \(stack\) \| .* \| — \(generated navigator: theme only\) \|/);
  assert.match(skill, /npm run accept -- accept\/<module>\//);
  assert.match(skill, /npm run check && npm run feel:check -- --complete && npm run accept && npm run doctor/);
  assert.match(read('.opencode/skills/feel-generate-expo/SKILL.md'), /live in `\.opencode\/agent`/);

  const builder = read('.claude/agents/feel-expo-builder.md');
  assert.match(builder, /^---\nname: feel-expo-builder\n/);
  assert.doesNotMatch(builder, /\ntools:/, 'tools: all → sin lista (MCP de Figma incluidas)');
  assert.match(read('.claude/agents/feel-expo-code-reviewer.md'), /\ntools: Read, Grep, Glob, Bash\n/);
  assert.match(read('.opencode/agent/feel-expo-code-reviewer.md'), /task:\n {4}"\*": deny/);
  assert.match(builder, /`docs\/feel\/architecture\.md`/);
});

test('skills: de la pila y de servicio, con las versiones instaladas; push solo si el diseño lo pide', () => {
  for (const harness of ['.claude/skills', '.opencode/skills']) {
    for (const name of [...STACK_SKILLS, ...SERVICE_SKILLS.filter((s) => s !== 'feel-expo-eas-push')]) {
      const content = read(`${harness}/${name}/SKILL.md`);
      assert.match(content, new RegExp(`^---\\nname: ${name}\\n`), name);
      assert.doesNotMatch(content, /\{\{feel:/, `${name}: tokens sin resolver`);
    }
    assert.ok(!fs.existsSync(path.join(app, harness, 'feel-expo-eas-push')), 'store no tiene mobile.push');
  }
  const ui = read('.claude/skills/feel-expo-ui/SKILL.md');
  assert.match(ui, new RegExp(`\`nativewind\` ${DEPENDENCIES.nativewind.version.replace(/\./g, '\\.')}`));
  assert.match(ui, new RegExp(`Expo ${DEPENDENCIES.expo.version.slice(1).replace(/\./g, '\\.')}`), 'sin el ~ de expo install');
  assert.match(read('.claude/skills/feel-expo-routing/SKILL.md'), /`expo-router` \d+\.\d+\.\d+/);

  // Con mobile.push (y su operación de registro en un contrato), la skill de push.
  const withPush = { mobile: { push: { register: 'devices.registerDevice', ask: 'signIn' } }, operations: new Map([['devices.registerDevice', {}]]) };
  assert.ok(skillsOf(withPush).includes('feel-expo-eas-push'));
  assert.ok(!skillsOf({ mobile: {}, operations: new Map() }).includes('feel-expo-eas-push'));
});

test('contexto: skills oficiales y MCP de Expo según el harness, y que mandan las del proyecto', () => {
  const claude = read('CLAUDE.md');
  const agents = read('AGENTS.md');
  assert.match(claude, new RegExp(`claude plugin install ${EXPO_PLUGIN} --scope project`));
  assert.match(claude, /declared in `\.mcp\.json`/);
  assert.match(agents, /npx skills add expo\/skills/);
  assert.match(agents, new RegExp(EXPO_MCP_URL.replace(/\./g, '\\.')));
  assert.doesNotMatch(agents, /\.claude\//);
  for (const text of [claude, agents]) {
    assert.match(text, /this project's docs and skills win/);
    assert.match(text, /`feel-expo-eas-build`, `feel-expo-eas-submit`/);
    assert.match(text, /ask first/);
  }
});

test('feel:check: verde recién generado', () => {
  const result = feelCheck();
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /feel:check ✔/);
});

test('feel:check: fronteras entre módulos y de common', () => {
  const screen = 'src/modules/admin/pages/product-new/product-new-screen.tsx';
  const crossModule = violating([screen], () => {
    fs.appendFileSync(path.join(app, screen), "import { ProductListScreen } from '../../../catalog/pages/product-list/product-list-screen';\n");
  });
  assert.equal(crossModule.status, 1);
  assert.match(crossModule.out, /\[modules\] src\/modules\/admin\/pages\/product-new\/product-new-screen\.tsx:\d+: imports module "catalog"/);

  const fromCommon = violating(['src/common/lib/bad.ts'], () => write('src/common/lib/bad.ts', "export { default } from '../../app/_layout';\n"));
  assert.match(fromCommon.out, /\[modules\] src\/common\/lib\/bad\.ts:1: src\/common imports src\/app/);
});

test('feel:check: colores fuera del tema, valores arbitrarios, estilos fijos y clases construidas', () => {
  const file = 'src/modules/catalog/components/promo/promo.tsx';
  const result = violating([file], () =>
    write(
      file,
      [
        '// a comment with #fff is fine',
        'const tone = "info";',
        'export function Promo({ top, progress }: { top: number; progress: number }) {',
        '  return (',
        '    <View className="bg-[#0f0] w-[13px] w-[48%] p-4" style={{ padding: 8 }}>',
        '      <Text className={`bg-${tone}`}>#bada55</Text>',
        '      <View className="text-base-content/70" style={{ paddingTop: top + 8, width: `${progress}%` }} />',
        '    </View>',
        '  );',
        '}',
        ''
      ].join('\n')
    )
  );
  assert.equal(result.status, 1);
  assert.match(result.out, /\[theme\] src\/modules\/catalog\/components\/promo\/promo\.tsx:5: raw color "#0f0"/);
  assert.match(result.out, /\[theme\] .*:5: arbitrary value "w-\[13px\]"/);
  assert.doesNotMatch(result.out, /arbitrary value "w-\[48%\]"/, 'una fracción no es un valor de diseño');
  assert.match(result.out, /\[theme\] .*:5: inline style with a fixed value/);
  assert.match(result.out, /\[classes\] .*:6: class built at runtime/);
  assert.match(result.out, /raw color "#bada55"/);
  assert.doesNotMatch(result.out, /promo\.tsx:1: /, 'los comentarios no cuentan');
  assert.doesNotMatch(result.out, /promo\.tsx:7: /, 'un estilo calculado al vuelo pasa');

  // El tema es el único sitio con colores.
  const theme = violating(['src/theme/tokens.ts'], () => fs.appendFileSync(path.join(app, 'src/theme/tokens.ts'), "export const brand = '#123456';\n"));
  assert.equal(theme.status, 0, theme.out);
});

test('feel:check: el catálogo une los ejes de las piezas de un componente y feel:catalog lo sincroniza', () => {
  const variants = 'src/common/components/badge/badge.variants.ts';
  const files = [variants, 'src/common/components/catalog.json'];
  const result = violating(files, () => {
    // Un eje nuevo solo en la pieza del texto: el catálogo lo lista junto a los de la caja.
    write(variants, read(variants).replace(/(export const badgeTextVariants = cva\('[^']*', \{\n {2}variants: \{\n)/, "$1    emphasis: { normal: '', strong: 'font-bold' },\n"));
    const drift = feelCheck();
    assert.match(drift.out, /\[catalog\] .*variants of "badge" differ from badge\.variants\.ts: run npm run feel:catalog/);
    const synced = feelCheck('--write-catalog');
    assert.equal(synced.status, 0, synced.out);
    const catalog = JSON.parse(read('src/common/components/catalog.json'));
    const badge = catalog.components.find((c) => c.name === 'badge').variants;
    assert.deepEqual(badge.emphasis, ['normal', 'strong']);
    assert.ok(badge.tone && badge.size, 'y los ejes de la caja siguen');
    assert.ok(catalog.components.find((c) => c.name === 'form-controls').variants.input, 'los controles se listan uno a uno');
  });
  assert.equal(result.status, 0, result.out);
});

test('feel:check: generados intactos y EVOLUTION.md resuelto', () => {
  const generatedFile = 'src/common/stores/toast.store.ts';
  const edited = violating([generatedFile], () => fs.appendFileSync(path.join(app, generatedFile), '// tweak\n'));
  assert.match(edited.out, /\[generated\] src\/common\/stores\/toast\.store\.ts: generated file edited by hand/);
  const pending = violating(['EVOLUTION.md'], () => write('EVOLUTION.md', '# Evolution of store\n'));
  assert.match(pending.out, /\[evolution\] EVOLUTION\.md: pending design changes/);
});

test('feel:check: un custom sin dibujar avisa; con --complete, falla hasta que se dibuja', () => {
  const viewer = 'src/modules/catalog/components/viewer/viewer.tsx';
  const plain = feelCheck();
  assert.equal(plain.status, 0, plain.out);
  assert.match(plain.out, /! custom sections not drawn yet \(1\)/);
  const pending = feelCheck('--complete', 'catalog');
  assert.equal(pending.status, 1);
  assert.match(pending.out, /\[custom\] src\/modules\/catalog\/components\/viewer\/viewer\.tsx/);
  const seeded = read(viewer);
  try {
    write(viewer, "import { View } from 'react-native';\n\nexport function Viewer() {\n  return <View className=\"bg-base-200\" />;\n}\n");
    const drawn = feelCheck('--complete');
    assert.equal(drawn.status, 0, drawn.out);
  } finally {
    write(viewer, seeded);
  }
});

test('feel:check: un texto del diseño que ninguna vista enseña avisa; con --complete, falla', () => {
  const manifest = read('feel-generated.json');
  const data = JSON.parse(manifest);
  const cart = data.snapshot.pages['storefront/cart'];
  Object.values(cart.sections)[0].texts = ['resultCount'];
  try {
    write('feel-generated.json', JSON.stringify(data));
    assert.match(feelCheck().out, /! texts of the design not shown yet \(1\): storefront\/cart \(lines: resultCount\)/);
    assert.match(feelCheck('--complete', 'storefront').out, /\[spec-texts\] storefront\/cart: section "lines" does not show "resultCount"/);
  } finally {
    write('feel-generated.json', manifest);
  }
});

test('las vistas sembradas pasan feel:check con cualquier navegación (semillas sin colores ni clases construidas)', async () => {
  const tabsWs = fixtureWorkspace();
  const spec = path.join(tabsWs, 'specs', 'store', 'app.feel.yaml');
  const data = YAML.parse(fs.readFileSync(spec, 'utf8'));
  data.mobile = { navigation: 'tabs' };
  fs.writeFileSync(spec, YAML.stringify(data));
  const model = buildAppModel({ root: tabsWs, appDir: path.join(tabsWs, 'specs', 'store') });
  const files = await scaffoldApp(model, { stack: { appId: 'com.example.store' } });
  const out = fs.mkdtempSync(path.join(tabsWs, 'out-'));
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(out, file.path)), { recursive: true });
    fs.writeFileSync(path.join(out, file.path), file.content);
  }
  const result = run(out, 'scripts/feel-check.mjs');
  assert.equal(result.status, 0, result.out);
});

test('--refresh tras un cambio del diseño: EVOLUTION.md con las pantallas de Expo', () => {
  const page = path.join(ws, 'specs', 'store', 'modules', 'catalog', 'pages', 'product-list.page.feel.yaml');
  const data = YAML.parse(fs.readFileSync(page, 'utf8'));
  data.title = `${data.title} (new)`;
  fs.writeFileSync(page, YAML.stringify(data));
  const refresh = run(ws, CLI, 'build', 'specs/store', '--refresh', '--defaults');
  assert.equal(refresh.status, 0, refresh.out);
  assert.match(refresh.out, /EVOLUTION\.md: .*\/feel-generate-expo/);
  const evolution = read('EVOLUTION.md');
  assert.match(evolution, /^# Evolution of store\n\nWhat changed in `specs\/store` since each `feel-expo build --refresh`/);
  assert.match(evolution, /## Refresh \d{4}-\d{2}-\d{2} — feel-expo /);
  assert.match(evolution, /- `catalog\/product-list` → `src\/modules\/catalog\/pages\/product-list\/product-list-screen\.tsx`/);
  assert.match(feelCheck().out, /\[evolution\]/);
});
