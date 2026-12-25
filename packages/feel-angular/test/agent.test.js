// El payload del agente: una fuente para cada harness, y que lo que cita exista en el proyecto.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { feelAngular, appDir, fixtureWorkspace, tree } from './helpers.js';
import { AGENTS, CONVENTIONS, stackSkills } from '../src/scaffold/agent.js';

const ws = fixtureWorkspace();
const built = feelAngular(ws, 'build', 'store', '--defaults');
const app = appDir(ws, 'store');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const payload = () => tree(app).filter((f) => /^(\.claude|\.opencode|docs)\/|^(CLAUDE|AGENTS)\.md$/.test(f));

test('skill de la app, agentes, skills de la pila y contexto en cada harness; las docs, una vez', () => {
  assert.equal(built.status, 0, built.out);
  const { files } = JSON.parse(read('feel-generated.json'));
  const expected = [
    ...['.claude', '.opencode'].flatMap((h) => ['feel-generate-angular', 'feel-angular-i18n', ...stackSkills()].map((s) => `${h}/skills/${s}/SKILL.md`)),
    ...AGENTS.map((a) => `.claude/agents/${a}`),
    ...CONVENTIONS.map((c) => `docs/feel/conventions/${c}`),
    'CLAUDE.md', 'AGENTS.md', 'docs/feel/architecture.md', 'docs/feel/ui-classes.md', 'scripts/feel-check.js'
  ];
  for (const file of expected) assert.equal(files[file]?.owner, 'generator', file);
  assert.match(read('.claude/skills/feel-generate-angular/SKILL.md'), /`page catalog\/product-list` .*product-list-page\.ts.*product-list\.logic\.gen\.ts/);
});

test('nada del payload habla de otro framework ni deja tokens sin resolver', () => {
  for (const file of payload().filter((f) => f !== 'docs/feel/ui-classes.md')) {
    const text = read(file);
    assert.doesNotMatch(text, /\{\{feel:/, file);
    assert.doesNotMatch(text, /\bReact\b|feel-react|\bJSX\b|\.tsx\b|className|Zustand|TanStack Router|\buse[A-Z]\w+Query/, file);
  }
});

test('los archivos y las piezas que cita la documentación existen', () => {
  const sources = tree(path.join(app, 'src')).filter((f) => f.endsWith('.ts')).map((f) => read(`src/${f}`)).join('\n');
  for (const file of payload()) {
    const text = read(file);
    for (const [, cited] of text.matchAll(/`((?:src|scripts|accept)\/[\w./-]+\.(?:ts|js|json|css|mjs))`/g)) {
      // El reporte de fidelidad y sus excepciones los escribe la puerta.
      if (/design-fidelity\/|screens\//.test(cited)) continue;
      assert.ok(fs.existsSync(path.join(app, cited)), `${file} cita ${cited}`);
    }
    for (const [, name] of text.matchAll(/`(inject[A-Z]\w+)\(/g)) {
      if (['injectQuery', 'injectMutation'].includes(name)) continue;
      assert.match(sources, new RegExp(`function ${name}\\b`), `${file} cita ${name}`);
    }
  }
});
