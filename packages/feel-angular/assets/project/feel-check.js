#!/usr/bin/env node
// feel:check — the architecture rules ESLint cannot see. Exit code 1 on any error.
//
//   npm run feel:check                 check everything
//   npm run feel:check -- --complete [module]   also fail on what is still to be drawn, in the project or in a module
//   npm run feel:catalog               rewrite the variants of catalog.json from the *.variants.ts files
//
// Rules:
//   modules        a module never imports another module; common and api never import app or modules
//   promotion      a component that two modules define is promoted to src/common; a module never
//                  redefines a common component (add a variant instead)
//   theme          colors, radii and sizes live only in src/app/theme/theme.css: no hex/rgb/hsl/oklch,
//                  no arbitrary Tailwind values (bg-[#fff], w-[13px]) and no style="…", [style] or ngStyle in src/
//                  ([style.width.%]="value" passes: it draws data, not design)
//   classes        Tailwind only ships the classes it reads: never build one (`btn-${tone}`, class="btn-{{ tone }}")
//   motion         only opacity and transform move, briefly: no transition-all, no animate-*, nothing over 500 ms and no
//                  @keyframes of your own; what the app animates is in the design (motion) and in motion.gen.css
//   catalog        src/common/components/catalog.json lists every component and its real variants
//   generated      files with the @generated header are not edited by hand (feel-generated.json)
//   evolution      EVOLUTION.md is resolved and deleted (`--evolving`: only a warning, while a run resolves it)
//   custom         a custom section is drawn, not the seeded stub: a warning, because a project starts with its stubs;
//                  an error with --complete, the gate of a finished module and of the finished app
//   spec-texts     every text a section declares in the spec (`texts`) is read by its view: a warning, because a project
//                  starts with its seeds; an error with --complete
//   links          a modal with an address that no action opens is linked from its page: a warning; an error with --complete
//   hidden-text    no element is hidden from everyone (sr-only and aria-hidden at once): text nobody sees or
//                  hears only serves to pass a test; a spec text the design does not show is a design gap
//   structure      the project is built as the plan the developer saw (accept/structure.gen.json): every view, layout
//                  and custom component is where it says; each layout, region and section carries its anchor
//                  (data-feel-layout / data-feel-region / data-feel-section) and uses its logic; no module, page or
//                  layout out of the plan. Order and nesting are checked in the browser (npm run accept)
//   fidelity       every section and layout region the design fidelity gate measures carries its anchor
//                  (data-feel-section / data-feel-region) in src/, and every exception of the gate gives its reason
//   assets         (a warning) images of public/ over 400 KB: an export heavier than what it shows
//   texts          (a warning) no literal text in the templates: texts come from the catalogs (messages), so they can be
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

const sources = walk('src').filter((f) => /\.(ts|html)$/.test(f));
const moduleOf = (file) => /^src\/modules\/([^/]+)\//.exec(file)?.[1] ?? null;
const layerOf = (file) => (moduleOf(file) ? 'module' : /^src\/([^/]+)\//.exec(file)?.[1] ?? null);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

const blank = (text) => text.replace(/[^\n]/g, ' ');

/** Removes comments and keeps strings, so a rule never fires on documentation. Lines keep their numbers. */
function stripComments(source, html = false) {
  const text = source.replace(/<!--[\s\S]*?-->/g, blank);
  if (html) return text;
  return text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/.*$/gm, (match, prefix = '') => prefix + blank(match.slice(prefix.length)));
}
const codeText = (file) => stripComments(read(file), file.endsWith('.html'));

/** Only the template of a view, at the lines it is written: a .html file, or the inline `template` of its component. */
function templateOf(file) {
  const text = codeText(file);
  if (file.endsWith('.html')) return text;
  let out = '';
  let last = 0;
  for (const match of text.matchAll(/\btemplate:\s*`((?:\\.|[^`\\])*)`/g)) {
    const start = match.index + match[0].length - 1 - match[1].length;
    out += blank(text.slice(last, start)) + match[1];
    last = start + match[1].length;
  }
  return out + blank(text.slice(last));
}
const views = sources.filter((file) => file !== 'src/index.html' && !file.startsWith('src/test/') && !file.endsWith('.spec.ts'));

// ── modules ─────────────────────────────────────────────────────────────────────────────────
for (const file of sources) {
  const text = codeText(file);
  for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]));
    const from = layerOf(file);
    const to = layerOf(target);
    const where = `${file}:${lineOf(text, match.index)}`;
    if (from === 'module' && to === 'module' && moduleOf(target) !== moduleOf(file)) {
      fail('modules', where, `imports module "${moduleOf(target)}": navigate with a typed link (injectLink), or move the shared code to src/common.`);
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
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;
const ARBITRARY = /(?:^|[\s'"`])(?:[a-z0-9]+:)*!?-?[a-z][a-z0-9-]*-\[[^\]\s]+\]/g;
// A utility or @feel-system/ui prefix followed by an interpolation (`btn-${tone}`, `bg-${color}`), or an
// interpolation in a class attribute. Ids and keys (`field-${name}`) are not classes and pass.
const UTILITY = 'btn|badge|alert|input|select|textarea|checkbox|toggle|radio|range|rating|card|menu|tabs?|table|progress|loading|link|stat|status|steps?|toast|modal|drawer|navbar|join|avatar|dropdown|tooltip|bg|text|border|ring|fill|stroke|from|via|to|shadow|rounded|outline|divide|decoration|p[xytblr]?|m[xytblr]?|w|h|size|gap|grid-cols|col-span|row-span|space-[xy]';
const BUILT_CLASS = new RegExp(`(?:[\\s'"\`:]|^)(?:${UTILITY})-(?:\\$\\{|\\{\\{)|\\bclass="[^"]*\\{\\{`, 'gm');
for (const file of sources) {
  const text = codeText(file);
  // A generated file writes data of the spec (the default of a `type: color` field), not styles; the
  // `generated` rule keeps it untouched.
  const generatedFile = read(file).split('\n', 3).some((line) => line.includes('@generated by feel-angular'));
  for (const match of generatedFile ? [] : text.matchAll(RAW_COLOR)) {
    fail('theme', `${file}:${lineOf(text, match.index)}`, `raw color "${match[0]}": use a theme token (bg-primary, text-base-content…) and define the value in src/app/theme/theme.css.`);
  }
  for (const match of text.matchAll(ARBITRARY)) {
    fail('theme', `${file}:${lineOf(text, match.index)}`, `arbitrary value "${match[0].trim()}": use a theme token or a Tailwind scale value.`);
  }
  for (const match of text.matchAll(/(?<![\w.-])(?:style=["']|\[style\]=|\[?ngStyle\]?=)/g)) {
    fail('theme', `${file}:${lineOf(text, match.index)}`, 'inline style: style with classes and theme tokens.');
  }
  for (const match of text.matchAll(BUILT_CLASS)) {
    fail('classes', `${file}:${lineOf(text, match.index)}`, 'class built at runtime: Tailwind will not ship it. Map each case to a literal class (a cva variant).');
  }
}

// ── motion ──────────────────────────────────────────────────────────────────────────────────
const MOTION_CLASS = /(?:^|[\s'"`])(?:[\w-]+:)*(transition-all|animate-(?!none\b)[a-z][\w-]*|(?:duration|delay)-(\d+))(?=[\s'"`]|$)/gm;
for (const file of sources.filter((f) => !f.startsWith('src/test/'))) {
  const text = codeText(file);
  for (const match of text.matchAll(MOTION_CLASS)) {
    if (match[2] !== undefined && Number(match[2]) <= 500) continue;
    const why = match[1] === 'transition-all' ? 'it also animates sizes, which lays the page out on every frame: name what moves (transition-colors, transition-opacity, transition-transform)' : match[2] ? 'over 500 ms a transition is a wait' : 'the components bring their own, and the rest is decided in the design (motion)';
    fail('motion', `${file}:${lineOf(text, match.index)}`, `"${match[1]}": ${why}.`);
  }
}
for (const file of walk('src').filter((f) => f.endsWith('.css') && !f.endsWith('.gen.css'))) {
  const text = read(file).replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const match of text.matchAll(/@keyframes\s+[\w-]+|\btransition(?:-property)?:\s*all\b/g)) {
    fail('motion', `${file}:${lineOf(text, match.index)}`, `"${match[0]}": what the app animates is declared in the design (motion) and drawn by src/app/theme/motion.gen.css.`);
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

/** Variants of one component as the catalog writes them: its axes, or one entry per exported cva. */
function realVariants(name) {
  const file = `src/common/components/${name}/${name}.variants.ts`;
  if (!exists(file)) return null;
  const exportsOf = cvaExports(read(file));
  const own = `${camel(name)}Variants`;
  const names = Object.keys(exportsOf);
  if (names.length === 1 && names[0] === own) return exportsOf[own];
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
    if (!text.split('\n', 3).some((line) => line.includes('@generated by feel-angular'))) continue;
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

// ── hidden-text ─────────────────────────────────────────────────────────────────────────────
for (const file of views) {
  const text = templateOf(file);
  for (const match of text.matchAll(/<[A-Za-z][\w.]*\s[^<>]*?>/g)) {
    const tag = match[0];
    if (/\bsr-only\b/.test(tag) && /aria-hidden(\]?=["']true["']|[\s/>])/.test(tag)) {
      fail('hidden-text', `${file}:${lineOf(text, match.index)}`, 'sr-only and aria-hidden on the same element: nobody sees or hears it. If the acceptance asks for a text the design does not show, report it as a design gap (the spec puts it in description or notes).');
    }
  }
}

// ── structure ───────────────────────────────────────────────────────────────────────────────
const STRUCTURE = 'accept/structure.gen.json';
const unshown = [];
if (exists(STRUCTURE)) {
  const plan = JSON.parse(read(STRUCTURE));
  const known = new Set(sources);
  const texts = new Map(sources.map((file) => [file, codeText(file)]));
  const resolve = (from, spec) => {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    return [base, `${base}.ts`, `${base}/index.ts`].find((file) => known.has(file));
  };
  /** The code of a view: its file, its template and what it imports, without the generated files (they define the hooks). */
  const codeOf = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const match of texts.get(file).matchAll(/(?:from|import|templateUrl:)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const target = resolve(file, match[1]);
      if (target && !/\.gen\.ts$/.test(target)) codeOf(target, seen);
    }
    return seen;
  };
  const inPlan = (file, id, what) => {
    if (known.has(file)) return [...codeOf(file)].map((f) => texts.get(f)).join('\n');
    fail('structure', id, `${what} is missing: the plan puts it in ${file}.`);
    return null;
  };
  const unreadIn = (code, keys) => keys.filter((key) => !new RegExp(`\\b${key}\\b`).test(code) && !/\b(?:keys|values|entries)\([^)]*\btexts\b/.test(code));
  const anchored = (code, kind, value) => code.includes(`data-feel-${kind}="${value}"`);
  for (const layout of plan.layouts) {
    const code = inPlan(layout.file, `layout ${layout.id}`, 'its view');
    if (code === null) continue;
    if (!anchored(code, 'layout', layout.id)) fail('structure', layout.file, `the root element does not carry data-feel-layout="${layout.id}".`);
    for (const id of layout.regions) {
      if (!anchored(code, 'region', id)) fail('structure', layout.file, `region "${id}" of the plan has no element with data-feel-region="${id}".`);
    }
    for (const [id, keys] of Object.entries(layout.texts ?? {})) {
      const unread = unreadIn(code, keys);
      if (unread.length) unshown.push({ file: layout.file, section: id, keys: unread });
    }
  }
  for (const page of plan.pages) {
    const code = inPlan(page.view, `page ${page.id}`, 'its view');
    if (code === null) continue;
    for (const section of page.sections) {
      if (!anchored(code, 'section', section.id)) fail('structure', page.view, `section "${section.id}" of the plan (${section.where}) has no element with data-feel-section="${section.id}".`);
      if (section.hook && !new RegExp(`\\b${section.hook}\\b`).test(code)) fail('structure', page.view, `section "${section.id}" does not use its logic ${section.hook}: its data and actions are generated there.`);
      const unread = unreadIn(code, section.texts ?? []);
      if (unread.length) unshown.push({ file: page.view, section: section.id, keys: unread });
      if (section.file && !known.has(section.file)) fail('structure', `page ${page.id}`, `the component of section "${section.id}" is missing: the plan puts it in ${section.file}.`);
    }
  }
  const outside = new Set();
  for (const file of sources) {
    const module = moduleOf(file);
    const dir = /^src\/modules\/[^/]+\/pages\/[^/]+/.exec(file)?.[0];
    if (module && !plan.modules.includes(module)) outside.add(`src/modules/${module}`);
    else if (dir && !plan.pages.some((page) => page.dir === dir)) outside.add(dir);
    else if (/\/layouts\/[^/]+-layout\.ts$/.test(file) && !plan.layouts.some((layout) => layout.file === file)) outside.add(file);
  }
  for (const file of outside) fail('structure', file, 'not in the plan: delete it if the design dropped it, or add it to the design (specs/) and refresh.');
}

// ── fidelity ────────────────────────────────────────────────────────────────────────────────
if (exists('accept/design-fidelity.gen.json')) {
  const plan = JSON.parse(read('accept/design-fidelity.gen.json'));
  const code = views.map(codeText).join(' ');
  for (const entry of plan.pages ?? []) {
    for (const anchor of [...(entry.anchors ?? []), ...(entry.states ?? []).flatMap((state) => state.anchors ?? [])]) {
      // A state of a section (reference.states) is measured on the section's own anchor or, when it is what its
      // steps open, on a mark the gate sets itself: it needs no anchor of its own.
      const own = `data-feel-${anchor.kind}="${anchor.id}"`;
      const needed = anchor.selector ? (/^\[(data-feel-(?:section|region)="[^"]+")\]$/.exec(anchor.selector)?.[1] ?? null) : own;
      if (needed && !code.includes(needed)) {
        fail('fidelity', entry.id, `${anchor.kind} "${anchor.id}" has a Figma node but no element carries ${needed}: the fidelity gate cannot measure it.`);
      }
    }
  }
  const metrics = plan.metrics ?? [];
  const file = 'accept/design-fidelity.exceptions.json';
  const listed = exists(file) ? (JSON.parse(read(file)).exceptions ?? []) : [];
  for (const [i, e] of listed.entries()) {
    if (!e?.page || !metrics.includes(e.metric) || !String(e.reason ?? '').trim()) {
      fail('fidelity', `${file} #${i + 1}`, `an exception needs page, metric (${metrics.join(', ')}) and the reason the app cannot match the frame.`);
    }
  }
}

// ── asset weight (a warning, never a failure) ───────────────────────────────────────────────
// Exports of the design that weigh more than they show: a photo as png, a 2× render of a full-width band.
const heavy = walk('public')
  .filter((file) => /\.(png|jpe?g|webp|gif|svg)$/i.test(file))
  .map((file) => ({ file, size: fs.statSync(path.join(root, file)).size }))
  .filter(({ size }) => size > 400 * 1024);
if (heavy.length) {
  console.warn(`! heavy images (${heavy.length}): ${heavy.map(({ file, size }) => `${file} ${Math.round(size / 1024)} KB`).join(', ')} — photos as jpg, vectors as svg, exported at the size they are drawn (feel-angular figma export picks the format by itself without --format).`);
}

// ── custom (a warning; an error with --complete) ────────────────────────────────────────────
if (completeModule && !sources.some((file) => moduleOf(file) === completeModule)) fail('custom', `src/modules/${completeModule}`, 'there is no such module: --complete takes the name of a module, or nothing.');
if (exists('feel-generated.json')) {
  const { files = {} } = JSON.parse(read('feel-generated.json'));
  // The only components the generator seeds in a module are its custom sections.
  const undrawn = Object.keys(files).filter((file) => {
    if (!/^src\/modules\/[^/]+\/components\/.+\.ts$/.test(file) || files[file].owner !== 'agent' || !exists(file)) return false;
    const text = read(file);
    // Its TODO is still there, or it went away and the component draws nothing.
    return /TODO\(feel\): build it from common components/.test(text) || !/<[A-Za-z]/.test(templateOf(file));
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
// The texts a section declares (`texts` of the spec) are what the design shows: a view that reads none of them forgot one.
const missing = unshown.filter(({ file }) => complete && (!completeModule || moduleOf(file) === completeModule));
for (const { file, section, keys } of missing) fail('spec-texts', file, `section "${section}" does not show ${keys.map((key) => `"${key}"`).join(', ')}, declared in its texts: take it from its messages. If the data it needs is not in its logic, report it as a gap.`);
const later = unshown.filter((entry) => !missing.includes(entry));
if (later.length) console.warn(`! texts of the design not shown yet (${later.length}): ${later.map(({ file, section, keys }) => `${file} (${section}: ${keys.join(', ')})`).join('; ')} — \`npm run feel:check -- --complete\` fails while they are.`);

// ── links (a warning; an error with --complete) ─────────────────────────────────────────────
// A modal with an address that no action of the design opens is reached by a link of its page: without it, nobody gets there.
const unlinked = (exists('accept/structure.gen.json') ? JSON.parse(read('accept/structure.gen.json')).pages : []).flatMap(({ dir, links = [] }) => {
  const module = moduleOf(`${dir}/x`);
  const code = sources.filter((file) => (moduleOf(file) === module || layerOf(file) === 'common') && !/\.gen\.[a-z]+$/.test(file)).map((file) => ({ raw: read(file), text: stripComments(read(file)) }));
  return links
    .filter(({ id, path: address }) => {
      const route = new RegExp(`['"\`]${address.split('/').map((part) => (/^[:$]/.test(part) ? "[^/'\"`]+" : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/')}(?:[?#][^'"\`]*)?['"\`]`);
      return !code.some(({ raw, text }) => route.test(text) || raw.includes(`feel-unlinked: ${id}`));
    })
    .map((link) => ({ ...link, dir, module }));
});
const deaf = unlinked.filter(({ module }) => complete && (!completeModule || module === completeModule));
for (const { id, path: address, dir } of deaf) fail('links', dir, `nothing links to the modal "${id}" (${address}) and no action of the design opens it: link it where its notes say. If nothing of the app should open it, say why in a comment of the view: "feel-unlinked: ${id} — reason".`);
if (unlinked.length > deaf.length) console.warn(`! modals that nothing links to yet (${unlinked.length - deaf.length}): ${unlinked.filter((one) => !deaf.includes(one)).map(({ id, path: address }) => `${id} (${address})`).join(', ')} — \`npm run feel:check -- --complete\` fails while they are.`);

// ── texts (a warning, never a failure) ──────────────────────────────────────────────────────
// Text written between a tag and its closing tag (<h2>Orders</h2>). Attributes and symbols (·, —) pass.
const literals = views
  .flatMap((file) => {
    const text = templateOf(file);
    return [...text.matchAll(/>\s*(\p{L}[^<>{}@]*?)\s*<\//gu)].map((match) => `${file}:${lineOf(text, match.index)} "${match[1]}"`);
  });
if (literals.length) {
  console.warn(`! literal text in templates (${literals.length}): take it from the messages of the module or src/common/messages.ts — ${literals.slice(0, 5).join(', ')}${literals.length > 5 ? ', …' : ''}`);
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
