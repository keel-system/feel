// Idiomas (D7) en el código emitido. La fixture store cubre dos idiomas (es, en); aquí, uno solo y un idioma cuyos
// textos comunes no conoce el generador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { feelReact, projectDir, read, readyWorkspace } from './helpers.js';

const manifestOf = (ws) => path.join(ws, 'specs', 'shop', 'app.feel.yaml');
function withI18n(i18n, ...flags) {
  const ws = readyWorkspace();
  const manifest = YAML.parse(fs.readFileSync(manifestOf(ws), 'utf8'));
  manifest.i18n = i18n;
  fs.writeFileSync(manifestOf(ws), YAML.stringify(manifest));
  return { ws, built: feelReact(ws, 'build', 'shop', '--defaults', ...flags) };
}

test('un solo idioma: textos y formatos en él, sin selector ni catálogos por idioma', () => {
  const { ws, built } = withI18n({ default: 'es', currency: 'EUR' });
  assert.equal(built.status, 0, built.out);
  assert.match(read(ws, 'src/common/messages.ts'), /in the language of the app \(es\)[\s\S]*loading: 'Cargando…',/);
  assert.doesNotMatch(read(ws, 'src/common/messages.ts'), /language:/);
  assert.match(read(ws, 'src/common/lib/i18n.ts'), /export const CURRENCY = 'EUR';\n.*\nexport const TIME_ZONE: string \| undefined = undefined;/);
  assert.match(read(ws, 'src/common/lib/format.ts'), /import \{ CURRENCY, LOCALE, TIME_ZONE \} from '\.\/i18n';/);
  assert.match(read(ws, 'src/modules/catalog/messages.gen.ts'), /export const messages = \{[\s\S]*\} as const;/);
  assert.ok(!fs.existsSync(path.join(projectDir(ws), 'src/common/lib/locale.ts')), 'locale.ts no se siembra con i18n');
  assert.ok(!fs.existsSync(path.join(projectDir(ws), 'src/common/components/locale-select/locale-select.tsx')));
  assert.ok(!fs.existsSync(path.join(projectDir(ws), '.claude/skills/feel-react-i18n/SKILL.md')));
});

test('un idioma cuyos textos comunes no se conocen: en inglés y con un TODO(feel); catálogos con lo traducido', () => {
  const { ws, built } = withI18n({ default: 'en', locales: ['en', 'nl'], currency: 'EUR' }, '--accept-unready');
  assert.equal(built.status, 0, built.out);
  const common = read(ws, 'src/common/messages.ts');
  assert.match(common, /TODO\(feel\): translate the texts of "nl"/);
  assert.match(common, /export const messages = localized\(\{\n {2}en: \{[\s\S]*\n {2}nl: \{\n {4}loading: 'Loading…',/);
  // Sin traducción, el catálogo de nl lleva los textos del idioma por defecto.
  const catalog = read(ws, 'src/modules/catalog/messages.gen.ts');
  assert.match(catalog, /import \{ localized \} from '\.\.\/\.\.\/common\/lib\/i18n';/);
  const [en, nl] = catalog.split(/\n {2}nl: /);
  assert.equal(nl.replace(/\s+/g, ''), en.split(/\n {2}en: /)[1].replace(/\s+/g, '').replace(/\}\);$/, '') + '});');
  assert.match(read(ws, 'src/common/components/locale-select/locale-select.tsx'), /setLocale\(/);
  assert.ok(fs.existsSync(path.join(projectDir(ws), '.claude/skills/feel-react-i18n/SKILL.md')));
  assert.match(read(ws, 'vite.config.ts'), /setupFiles: \['\.\/src\/test\/locale\.ts', '\.\/src\/test\/setup\.ts'\]/);
});
