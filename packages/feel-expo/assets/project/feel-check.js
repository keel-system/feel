#!/usr/bin/env node
// feel:check — the architecture rules ESLint cannot see. Exit code 1 on any error.
//
//   npm run feel:check                 check everything
//   npm run feel:check -- --complete [module]   also fail on what is still to be drawn, in the project or in a module
//   npm run feel:catalog               rewrite the variants of catalog.json from the *.variants.ts files
//
// Rules:
//   modules        a module never imports another module; common and api never import app (the routes) or modules
//   promotion      a component that two modules define is promoted to src/common; a module never
//                  redefines a common component (add a variant instead)
//   theme          colors and radii live only in src/theme/tokens.ts: no hex/rgb/hsl/oklch elsewhere in src/, no
//                  arbitrary NativeWind values but fractions (w-[48%] passes, w-[13px] and bg-[#fff] do not), and
//                  an inline style only for values computed at runtime (safe-area insets, a progress width)
//   classes        NativeWind only ships the classes it reads: never build one (`bg-${tone}`)
//   catalog        src/common/components/catalog.json lists every component and its real variants
//   generated      files with the @generated header are not edited by hand (feel-generated.json)
//   evolution      EVOLUTION.md is resolved and deleted (`--evolving`: only a warning, while a run resolves it)
//   custom         a custom section is drawn, not the seeded stub: a warning, because a project starts with its stubs;
//                  an error with --complete, the gate of a finished module and of the finished app
//   texts          (a warning) no literal text in JSX: texts come from the catalogs (messages), so they can be
//                  translated and the spec stays their only source

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const writeCatalog = process.argv.includes('--write-catalog');
const completeAt = process.argv.indexOf('--complete');
const complete = completeAt > 0;
const completeModule = (complete && process.argv[completeAt + 1]) || null;
const errors = [];
const fail = (rule, file, message) => errors.push({ rule, file, message });

const posix = (file) => file.split(path.sep).join('/');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

function walk(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(file) : [file];
  });
}

const sources = walk('src').filter((f) => /\.(tsx?|jsx?)$/.test(f));
const moduleOf = (file) => /^src\/modules\/([^/]+)\//.exec(file)?.[1] ?? null;
const layerOf = (file) => (moduleOf(file) ? 'module' : /^src\/([^/]+)\//.exec(file)?.[1] ?? null);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** Removes comments and keeps strings, so a rule never fires on documentation. */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/.*$/gm, (match, prefix = '') => prefix + match.slice(prefix.length).replace(/[^\n]/g, ' '));
}

// ── modules ─────────────────────────────────────────────────────────────────────────────────
for (const file of sources) {
  const text = stripComments(read(file));
  for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]));
    const from = layerOf(file);
    const to = layerOf(target);
    const where = `${file}:${lineOf(text, match.index)}`;
    if (from === 'module' && to === 'module' && moduleOf(target) !== moduleOf(file)) {
      fail('modules', where, `imports module "${moduleOf(target)}": navigate with <Link href> (src/common/navigation/router), or move the shared code to src/common.`);
    }
    if ((from === 'common' || from === 'api') && (to === 'module' || to === 'app')) {
      fail('modules', where, `src/${from} imports src/${to === 'module' ? `modules/${moduleOf(target)}` : 'app'}: shared code never depends on the app.`);
    }
  }
}

// ── promotion ───────────────────────────────────────────────────────────────────────────────
const commonComponents = new Set(
  exists('src/common/components')
    ? fs.readdirSync(path.join(root, 'src/common/components'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    : []
);
const moduleComponents = new Map(); // component → modules that define it
for (const file of sources) {
  const match = /^src\/modules\/([^/]+)\/components\/([^/]+)\//.exec(file);
  if (!match) continue;
  const [, module, component] = match;
  if (!moduleComponents.has(component)) moduleComponents.set(component, new Set());
  moduleComponents.get(component).add(module);
}
for (const [component, modules] of moduleComponents) {
  if (commonComponents.has(component)) {
    fail('promotion', `src/modules/${[...modules][0]}/components/${component}`, `redefines the common component "${component}": add a variant to src/common/components/${component} instead.`);
  }
  if (modules.size > 1) {
    fail('promotion', `src/modules/*/components/${component}`, `defined by ${[...modules].join(', ')}: promote it to src/common/components/${component}.`);
  }
}

// ── theme and classes ───────────────────────────────────────────────────────────────────────
const THEME_DIR = 'src/theme/';
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;
// A fraction (w-[48%], max-h-[85%]) is layout, not design: the scale has no 48%. Anything else is a design value.
const ARBITRARY = /(?:^|[\s'"`])(?:[a-z0-9]+:)*!?-?[a-z][a-z0-9-]*-\[(?![\d.]+%\])[^\]\s]+\]/g;
// A static value inside an inline style object: a number or a string literal (`padding: 8`, `color: 'red'`).
// Values computed at runtime (`paddingTop: top + 8`, `width: \`${progress}%\``) pass.
const STATIC_STYLE = /(?:^|[{,])\s*[A-Za-z]+\s*:\s*(?:-?\d|['"])/;
// A utility prefix followed by an interpolation (`bg-${tone}`, `text-${size}`), or a template literal as
// className. Ids and keys (`field-${name}`) are not classes and pass.
const UTILITY = 'bg|text|border|ring|fill|stroke|from|via|to|shadow|rounded|outline|divide|decoration|opacity|p[xytblrse]?|m[xytblrse]?|w|h|min-[wh]|max-[wh]|size|gap(?:-[xy])?|basis|flex|grow|shrink|items|justify|self|inset|top|right|bottom|left|z|leading|tracking|font|aspect';
const BUILT_CLASS = new RegExp(`(?:[\\s'"\`:]|^)(?:${UTILITY})-\\$\\{|className=\\{\\s*\``, 'gm');
for (const file of sources) {
  const text = stripComments(read(file));
  // A generated file writes data of the spec (the default of a `type: color` field), not styles; the
  // `generated` rule keeps it untouched.
  const generatedFile = read(file).split('\n', 3).some((line) => line.includes('@generated by feel-'));
  if (!file.startsWith(THEME_DIR) && !generatedFile) {
    for (const match of text.matchAll(RAW_COLOR)) {
      fail('theme', `${file}:${lineOf(text, match.index)}`, `raw color "${match[0]}": use a theme class (bg-primary, text-base-content…) and define the value in src/theme/tokens.ts; a prop that needs a color takes useThemeColor().`);
    }
  }
  for (const match of text.matchAll(ARBITRARY)) {
    fail('theme', `${file}:${lineOf(text, match.index)}`, `arbitrary value "${match[0].trim()}": use a theme token or a value of the scale (fractions like w-[48%] are fine).`);
  }
  for (const match of text.matchAll(/\bstyle=\{\{/g)) {
    const object = text.slice(match.index + 'style={'.length, closing(text, match.index + 'style={'.length));
    if (STATIC_STYLE.test(object.slice(1, -1))) {
      fail('theme', `${file}:${lineOf(text, match.index)}`, 'inline style with a fixed value: use classes and theme tokens; style is only for values computed at runtime (insets, progress).');
    }
  }
  for (const match of text.matchAll(BUILT_CLASS)) {
    fail('classes', `${file}:${lineOf(text, match.index)}`, 'class built at runtime: Tailwind will not ship it. Map each case to a literal class (a cva variant).');
  }
}

// ── catalog ─────────────────────────────────────────────────────────────────────────────────

/** Index just after the brace/bracket/paren (or string) that closes the one at `start`, skipping strings and comments. */
function closing(text, start) {
  const quote = text[start];
  if (quote === '"' || quote === "'" || quote === '`') {
    let i = start + 1;
    for (; i < text.length && text[i] !== quote; i++) if (text[i] === '\\') i++;
    return i + 1;
  }
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
    } else if (c === '/' && text[i + 1] === '/') {
      i = text.indexOf('\n', i);
      if (i < 0) return text.length;
    } else if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i) + 1;
    } else if ('{[('.includes(c)) depth++;
    else if ('}])'.includes(c) && --depth === 0) return i + 1;
  }
  return text.length;
}

/** Top-level keys of the object literal starting at `start` → index where each value starts. */
function objectKeys(text, start) {
  const end = closing(text, start);
  const keys = new Map();
  let i = start + 1;
  while (i < end - 1) {
    const rest = text.slice(i, end - 1);
    // A doc comment above a key is not the end of the object.
    const key = /^(?:\s|,|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*(?:'([^']*)'|"([^"]*)"|([A-Za-z_$][\w$]*))\s*:\s*/.exec(rest);
    if (!key) break;
    const valueStart = i + key[0].length;
    keys.set(key[1] ?? key[2] ?? key[3], valueStart);
    let j = valueStart;
    while (j < end - 1 && text[j] !== ',') {
      const comment = /^(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(text.slice(j, j + 2) === '//' || text.slice(j, j + 2) === '/*' ? text.slice(j, end - 1) : '');
      j = comment ? j + comment[0].length : '{[('.includes(text[j]) || '\'"`'.includes(text[j]) ? closing(text, j) : j + 1;
    }
    i = j + 1;
  }
  return keys;
}

/** `export const xVariants = cva(base, { variants: { axis: { value: … } } })` → { xVariants: { axis: [values] } }. */
function cvaExports(text) {
  const out = {};
  for (const match of text.matchAll(/export const (\w+)\s*=\s*cva\(/g)) {
    const open = match.index + match[0].length - 1;
    const call = text.slice(open, closing(text, open));
    const configAt = call.search(/,\s*\{/);
    if (configAt < 0) {
      out[match[1]] = {};
      continue;
    }
    const config = open + call.indexOf('{', configAt);
    const variantsAt = objectKeys(text, config).get('variants');
    const axes = {};
    if (variantsAt !== undefined && text[variantsAt] === '{') {
      for (const [axis, at] of objectKeys(text, variantsAt)) {
        // Its values, here or in a constant of the same file (`look: looks`).
        const constant = /^[A-Za-z_$][\w$]*/.exec(text.slice(at))?.[0];
        const declared = constant && new RegExp(`const ${constant.replaceAll('$', '\\$')}\\b[^=]*=\\s*(?=\\{)`).exec(text);
        const open = text[at] === '{' ? at : declared ? declared.index + declared[0].length : -1;
        axes[axis] = open < 0 ? [] : [...objectKeys(text, open).keys()];
      }
    }
    out[match[1]] = axes;
  }
  return out;
}

const camel = (kebab) => kebab.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

/**
 * Variants of one component as the catalog writes them. A component is several parts (its box and its text: in
 * React Native a text does not inherit the color of its view), each with its cva (`buttonVariants`,
 * `buttonTextVariants`): the catalog lists the axes of all its parts together. A file of several controls
 * (`inputVariants`, `selectVariants`…) lists one entry per control.
 */
function realVariants(name) {
  const file = `src/common/components/${name}/${name}.variants.ts`;
  if (!exists(file)) return null;
  const exportsOf = cvaExports(read(file));
  const own = camel(name);
  const names = Object.keys(exportsOf);
  if (names.length > 0 && names.every((n) => n.startsWith(own))) {
    const axes = {};
    for (const n of names) {
      for (const [axis, values] of Object.entries(exportsOf[n])) axes[axis] = [...new Set([...(axes[axis] ?? []), ...values])];
    }
    return axes;
  }
  return Object.fromEntries(names.map((n) => [n.replace(/Variants$/, ''), exportsOf[n]]));
}

/** The `defaultVariants` of its cvas, as the catalog writes them: one object for all the parts of the component. */
function realDefaults(name) {
  const text = read(`src/common/components/${name}/${name}.variants.ts`);
  const out = {};
  for (const match of text.matchAll(/\bdefaultVariants\s*:\s*(?=\{)/g)) {
    const at = match.index + match[0].length;
    for (const [axis, value] of objectKeys(text, at)) {
      const literal = /^(?:'([^']*)'|"([^"]*)"|(true|false)|(\d+))/.exec(text.slice(value, closing(text, at)));
      if (literal && !(axis in out)) out[axis] = literal[1] ?? literal[2] ?? (literal[3] ? literal[3] === 'true' : Number(literal[4]));
    }
  }
  return out;
}

const sorted = (record) => JSON.stringify(Object.entries(record ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));

const CATALOG = 'src/common/components/catalog.json';
if (exists(CATALOG)) {
  const catalog = JSON.parse(read(CATALOG));
  const listed = new Set(catalog.components.map((c) => c.name));
  let changed = false;
  for (const entry of catalog.components) {
    const real = realVariants(entry.name);
    if (!real) {
      fail('catalog', CATALOG, `"${entry.name}" is listed but src/common/components/${entry.name}/${entry.name}.variants.ts does not exist.`);
      continue;
    }
    if (JSON.stringify(real) !== JSON.stringify(entry.variants)) {
      if (writeCatalog) {
        entry.variants = real;
        changed = true;
      } else {
        fail('catalog', CATALOG, `variants of "${entry.name}" differ from ${entry.name}.variants.ts: run npm run feel:catalog.`);
      }
    }
  }
  for (const entry of catalog.components) {
    if (!exists(`src/common/components/${entry.name}/${entry.name}.variants.ts`)) continue;
    const defaults = realDefaults(entry.name);
    if (sorted(defaults) === sorted(entry.defaults)) continue;
    if (writeCatalog) {
      entry.defaults = defaults;
      changed = true;
    } else fail('catalog', CATALOG, `defaults of "${entry.name}" differ from the defaultVariants of ${entry.name}.variants.ts: run npm run feel:catalog.`);
  }
  for (const name of commonComponents) {
    if (listed.has(name) || !exists(`src/common/components/${name}/${name}.variants.ts`)) continue;
    if (writeCatalog) {
      catalog.components.push({ name, import: `src/common/components/${name}/${name}`, description: 'TODO: what it is for.', aliases: [], variants: realVariants(name), defaults: realDefaults(name) });
      changed = true;
    } else {
      fail('catalog', CATALOG, `"${name}" is not listed: run npm run feel:catalog and describe it.`);
    }
  }
  if (changed) fs.writeFileSync(path.join(root, CATALOG), `${JSON.stringify(catalog, null, 2)}\n`);
}

// ── generated ───────────────────────────────────────────────────────────────────────────────
if (exists('feel-generated.json')) {
  const { files = {} } = JSON.parse(read('feel-generated.json'));
  for (const [file, entry] of Object.entries(files)) {
    if (entry.owner !== 'generator' || !exists(file)) continue;
    // Only files that say so: package.json and the configs have no header and `npm install <pkg>` edits them.
    const text = read(file);
    if (!text.split('\n', 3).some((line) => line.includes('@generated by feel-expo'))) continue;
    const hash = crypto.createHash('sha256').update(text).digest('hex');
    if (hash !== entry.sha256) fail('generated', file, 'generated file edited by hand: move the change to a file of yours (the generator rewrites this one).');
  }
}

// ── evolution ───────────────────────────────────────────────────────────────────────────────
// While a run is resolving it (`--evolving`) the file is expected: it fails only the check that closes the work.
if (exists('EVOLUTION.md')) {
  if (process.argv.includes('--evolving')) console.warn('! EVOLUTION.md: pending design changes — delete it once every entry is resolved; the plain feel:check fails while it exists.');
  else fail('evolution', 'EVOLUTION.md', 'pending design changes: resolve every entry, then delete the file.');
}

// ── custom (a warning; an error with --complete) ────────────────────────────────────────────
if (completeModule && !sources.some((file) => moduleOf(file) === completeModule)) fail('custom', `src/modules/${completeModule}`, 'there is no such module: --complete takes the name of a module, or nothing.');
if (exists('feel-generated.json')) {
  const { files = {} } = JSON.parse(read('feel-generated.json'));
  // The only components the generator seeds in a module are its custom sections.
  const undrawn = Object.keys(files).filter((file) => {
    if (!/^src\/modules\/[^/]+\/components\/.+\.tsx$/.test(file) || files[file].owner !== 'agent' || !exists(file)) return false;
    const text = read(file);
    const code = stripComments(text);
    // Its TODO is still there, or it went away and the component draws nothing.
    return /TODO\(feel\): build it from common components/.test(text) || (/\breturn null;/.test(code) && !/<[A-Za-z>]/.test(code));
  });
  const due = undrawn.filter((file) => complete && (!completeModule || moduleOf(file) === completeModule));
  for (const file of due) fail('custom', file, 'custom section not drawn yet: build it from its description, notes and design, then remove its TODO(feel). If the design does not say how it looks, report it as a design gap.');
  const pending = undrawn.filter((file) => !due.includes(file));
  if (pending.length) console.warn(`! custom sections not drawn yet (${pending.length}): ${pending.join(', ')} — \`npm run feel:check -- --complete\` fails while they are.`);
}

// ── todos (a warning, never a failure) ──────────────────────────────────────────────────────
// What the generator left to the views: an action whose description says what it does and still does nothing.
const todos = sources
  .filter((file) => !/\.gen\.[a-z]+$/.test(file))
  .flatMap((file) => read(file).split('\n').flatMap((line, index) => (/TODO\(feel\)(?!: build it from common components)/.test(line) ? [`${file}:${index + 1}`] : [])));
if (todos.length) console.warn(`! TODO(feel) left (${todos.length}): ${todos.join(', ')} — write what the spec describes; what it does not say is a design gap.`);

// ── spec-texts (a warning; an error with --complete) ────────────────────────────────────────
// The texts a section declares (`texts` of the spec) are what the design shows: a module that reads none of them forgot one.
if (exists('feel-generated.json')) {
  const { snapshot } = JSON.parse(read('feel-generated.json'));
  const later = [];
  for (const [id, page] of Object.entries(snapshot?.pages ?? {})) {
    const module = id.split('/')[0];
    const code = sources.filter((file) => moduleOf(file) === module && !/\.gen\.tsx?$/.test(file)).map((file) => stripComments(read(file))).join('\n');
    for (const section of Object.values(page.sections ?? {})) {
      const keys = (section.texts ?? []).filter((key) => !new RegExp(`\\b${key}\\b`).test(code) && !/\b(?:keys|values|entries)\([^)]*\btexts\b/.test(code));
      if (!keys.length) continue;
      if (complete && (!completeModule || completeModule === module)) fail('spec-texts', id, `section "${section.id}" does not show ${keys.map((key) => `"${key}"`).join(', ')}, declared in its texts: take it from its messages. If the data it needs is not in its logic, report it as a gap.`);
      else later.push(`${id} (${section.id}: ${keys.join(', ')})`);
    }
  }
  if (later.length) console.warn(`! texts of the design not shown yet (${later.length}): ${later.join('; ')} — \`npm run feel:check -- --complete\` fails while they are.`);
}

// ── texts (a warning, never a failure) ──────────────────────────────────────────────────────
// Text written between a tag and its closing tag (<h2>Orders</h2>). Attributes and symbols (·, —) pass.
const literals = sources
  .filter((file) => file.endsWith('.tsx') && !file.startsWith('src/test/'))
  .flatMap((file) => {
    const text = stripComments(read(file));
    return [...text.matchAll(/>\s*(\p{L}[^<>{}]*?)\s*<\//gu)].map((match) => `${file}:${lineOf(text, match.index)} "${match[1]}"`);
  });
if (literals.length) {
  console.warn(`! literal text in JSX (${literals.length}): take it from the messages of the module or src/common/messages.ts — ${literals.slice(0, 5).join(', ')}${literals.length > 5 ? ', …' : ''}`);
}

// ── provisional contracts (a warning, never a failure) ──────────────────────────────────────
if (exists('feel-generated.json')) {
  const { snapshot } = JSON.parse(read('feel-generated.json'));
  const provisional = Object.entries(snapshot?.contracts ?? {}).filter(([, c]) => c.provisional).map(([service]) => service);
  if (provisional.length) {
    console.warn(`! provisional contract${provisional.length > 1 ? 's' : ''}: ${provisional.join(', ')} — the app runs against a proposal (feel contract fake), not the backend. Replace it with /feel-sync-contract in the design workspace.`);
  }
}

if (errors.length === 0) {
  console.log(`feel:check ✔ ${sources.length} files${writeCatalog ? ' (catalog.json in sync)' : ''}`);
} else {
  for (const { rule, file, message } of errors) console.error(`✖ [${rule}] ${posix(file)}: ${message}`);
  console.error(`\nfeel:check: ${errors.length} problem${errors.length === 1 ? '' : 's'}. Rules: docs/feel/conventions/.`);
  process.exitCode = 1;
}
