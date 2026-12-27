// El payload del agente: una fuente para cada harness, que no arrastre nada de una SPA y que lo que cite exista en el proyecto.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, feelAstroAsync, fixtureWorkspace, tree } from './helpers.js';
import { AGENTS, I18N_SKILL, STACK_SKILLS } from '../src/scaffold/agent.js';
import { DEPENDENCIES } from '../src/lib/stack-catalog.js';

const APPS = ['store', 'forms-edge'];
let ws;
let app;
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');
before(async () => {
  ws = fixtureWorkspace();
  app = appDir(ws, 'store');
  const results = await Promise.all(APPS.map((name) => feelAstroAsync(ws, 'build', name, '--defaults')));
  results.forEach(({ status, out }, i) => assert.equal(status, 0, `${APPS[i]}: ${out}`));
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const payload = () => tree(app).filter((f) => /^(\.claude|\.opencode|docs)\/|^(CLAUDE|AGENTS|README)\.md$/.test(f));

test('skill de la app, agentes, skills de la pila y contexto en cada harness; las docs, una vez', () => {
  const { files } = JSON.parse(read('feel-generated.json'));
  const skills = ['feel-generate-astro', I18N_SKILL, ...STACK_SKILLS];
  const expected = [
    ...['.claude', '.opencode'].flatMap((h) => skills.map((s) => `${h}/skills/${s}/SKILL.md`)),
    ...AGENTS.flatMap((a) => [`.claude/agents/${a}.md`, `.opencode/agent/${a}.md`]),
    ...['components', 'styling', 'state', 'data', 'forms'].map((c) => `docs/feel/conventions/${c}.md`),
    'CLAUDE.md', 'AGENTS.md', 'docs/feel/architecture.md', 'docs/feel/ui-classes.md'
  ];
  for (const file of expected) assert.equal(files[file]?.owner, 'generator', file);
  for (const name of skills) assert.match(read(`.claude/skills/${name}/SKILL.md`), new RegExp(`^---\\nname: ${name}\\ndescription: .{80,}\\n---\\n`), name);
  // Con un solo idioma no hay skill de idiomas.
  assert.equal(fs.existsSync(path.join(appDir(ws, 'forms-edge'), `.claude/skills/${I18N_SKILL}`)), false);
});

test('la orquestación: cada página con su marco y sus bloques, y el límite de JavaScript entre las puertas', () => {
  const skill = read('.claude/skills/feel-generate-astro/SKILL.md');
  assert.match(skill, /`page catalog\/product-list` .*product-list-page\.astro`, `[^`]*product-list-blocks\.tsx` \| `[^`]*use-product-list\.gen\.ts`/);
  // El spec de una página también está en los fragmentos que usa (F26).
  assert.match(skill, /product-list\.page\.feel\.yaml`, `[^`]*fragments\/product-fields\.fragment\.feel\.yaml`/);
  assert.match(skill, /in this order: `shell` → /);
  assert.equal(skill.match(/npm run js:budget/g).length, 2, 'en cada unidad y al final');
  assert.match(skill, /A page over its JavaScript budget \| the unit/);
  const agent = (name) => read(`.claude/agents/${name}.md`);
  assert.doesNotMatch(agent('feel-astro-builder'), /^tools:/m, 'lee Figma por MCP');
  assert.match(agent('feel-astro-builder'), /Launched by the feel-generate-astro skill/);
  assert.match(agent('feel-astro-builder'), /`src=\{logo\.src\}`/);
  assert.match(agent('feel-astro-code-reviewer'), /^tools: Read, Grep, Glob, Bash$/m);
  assert.match(agent('feel-astro-code-reviewer'), /\*\*Islands and server\.\*\*/);
  assert.match(read('.claude/skills/feel-astro-islands/SKILL.md'), new RegExp(`\`astro\` ${DEPENDENCIES.astro.version.replace(/\./g, '\\.')}`));
});

test('nada del payload habla de la SPA ni deja tokens sin resolver', () => {
  for (const file of payload()) {
    const text = read(file);
    assert.doesNotMatch(text, /\{\{feel:/, file);
    assert.doesNotMatch(text, /feel-react|feel-generate-react|TanStack Router|router\.gen|lazyRoute|\bMSW\b|VITE_|validateSearch|renderAt|\bloaders?\b|\bLOCALE\b|main\.tsx|\bSPA\b|single-page|per load|-page\.tsx|use-theme-sync/, file);
    // El React Compiler solo se nombra para decir que no está.
    assert.doesNotMatch(text.replace(/without the React Compiler|There is no React Compiler here/g, ''), /React Compiler/, file);
  }
});

test('los archivos, las órdenes y las piezas que cita la documentación existen', () => {
  const sources = tree(path.join(app, 'src')).filter((f) => /\.(tsx?|astro)$/.test(f)).map((f) => read(`src/${f}`)).join('\n');
  const { scripts } = JSON.parse(read('package.json'));
  // De ejemplo, o de la aplicación que lo use.
  const examples = new Set(['src/common/lib/upload.ts', 'src/modules/catalog/components/coverage-select/coverage-select.tsx']);
  let cites = 0;
  for (const file of payload()) {
    const text = read(file);
    for (const [, cited] of text.matchAll(/`((?:src|scripts|accept)\/[\w./-]+\.(?:tsx?|astro|js|json|css|mjs))`/g)) {
      if (examples.has(cited) || cited.includes('/report.json')) continue;
      assert.ok(fs.existsSync(path.join(app, cited)), `${file} cita ${cited}`);
      cites++;
    }
    for (const [, script] of text.matchAll(/npm run ([\w:]+)/g)) assert.ok(scripts[script], `${file} cita npm run ${script}`);
    for (const [, name] of text.matchAll(/`(?:<)?([A-Z]\w+Island|requestContext|currentLocale|isOn|canAccess|navigationFor|useSignOut|getRouteApi|setLocale|localized)\b/g)) {
      assert.match(sources, new RegExp(`export (?:async )?(?:function|const) ${name}\\b`), `${file} cita ${name}`);
    }
  }
  assert.ok(cites > 40, `${cites} citas comprobadas`);
});

test('EVOLUTION.md dice dónde están las secciones de una página', async () => {
  const spec = path.join(ws, 'specs/forms-edge/modules/people/pages');
  const file = path.join(spec, fs.readdirSync(spec).find((f) => f.startsWith('directory.')));
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\nparams:/, '\n  - id: closing\n    type: content\n    content: Gracias por venir.\nparams:'));
  const view = path.join(appDir(ws, 'forms-edge'), 'src/modules/people/pages/directory/directory-page.astro');
  fs.appendFileSync(view, '<!-- mía -->\n');
  const { status, out } = await feelAstroAsync(ws, 'build', 'forms-edge', '--refresh', '--defaults');
  assert.equal(status, 0, out);
  const evolution = fs.readFileSync(path.join(appDir(ws, 'forms-edge'), 'EVOLUTION.md'), 'utf8');
  assert.match(evolution, /`people\/directory` → `[^`]*directory-page\.astro` \(its sections, in `[^`]*directory-blocks\.tsx`\)/);
  assert.match(evolution, /New section `closing`/);
});
