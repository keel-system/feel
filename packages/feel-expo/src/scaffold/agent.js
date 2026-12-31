// El conocimiento del agente, sembrado EN el proyecto (como en feel-react): la skill orquestadora `/feel-generate-expo`
// (sintetizada por app: las unidades — el shell y cada módulo — en el orden en que se componen), el constructor
// `feel-expo-builder` y los jueces independientes `feel-expo-code-reviewer` y `feel-expo-design-reviewer`, el archivo
// de contexto, las convenciones en `docs/feel/` y `scripts/feel-check.mjs`.
//
// Dos familias de skills, que el harness carga solas cuando la tarea encaja:
//   · de la pila (`feel-expo-ui`, `-data`, `-routing`, `-forms`, `-state`): las decisiones del proyecto y las
//     versiones instaladas;
//   · de servicio (`feel-expo-eas-build`, `-submit`, `-update`, `-workflows`, `-push`, `-release`): lo que feel-expo
//     ya cableó de EAS, el orden de `docs/expo/` y dónde se para a pedir la cuenta del usuario.
//
// Las skills oficiales de Expo (plugin `expo` de Claude Code o `npx skills add expo/skills`) y su servidor MCP
// (`https://mcp.expo.dev/mcp`: logs de builds y workflows, Observe, TestFlight, reseñas) no se copian: se declaran
// (`.mcp.json`, `enabledPlugins` en `.claude/settings.json`) y el contexto dice cuándo usarlas y que, si discrepan,
// mandan las del proyecto. Solo en Claude Code: el formato del MCP de opencode cambia entre versiones, así que su
// contexto da la URL y el comando.
//
// Todo es del generador salvo `.mcp.json` y `.claude/settings.json`, que son semillas: el equipo añade allí lo suyo.

import fs from 'node:fs';
import path from 'node:path';
import { HARNESSES, applyTokens, emitHarnessFiles } from '@feel-system/feel-core';
import { MAX_PAGES_PER_UNIT, pageHookFile, workUnits } from '@feel-system/feel-react/shared';
import { SKILL, assetsDir } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES, SDK } from '../lib/stack-catalog.js';
import { pushOf } from './push.js';
import { NAVIGATION_MENU_FILE } from './navigation.js';
import { HEADER, ROUTES_DIR, generated, layoutGroup, screenFile, seed } from './render.js';

export const DOCS_DIR = 'docs/feel';
export const CONVENTIONS = ['components.md', 'styling.md', 'state.md', 'data.md', 'forms.md'];
export const AGENTS = ['feel-expo-builder.md', 'feel-expo-code-reviewer.md', 'feel-expo-design-reviewer.md'];
export const STACK_SKILLS = ['feel-expo-ui', 'feel-expo-data', 'feel-expo-routing', 'feel-expo-forms', 'feel-expo-state'];
/** Skills de servicio; la de push solo con `mobile.push` en el diseño. */
export const SERVICE_SKILLS = ['feel-expo-eas-build', 'feel-expo-eas-submit', 'feel-expo-eas-update', 'feel-expo-eas-workflows', 'feel-expo-eas-push', 'feel-expo-eas-release'];

/** El servidor MCP de Expo (remoto, OAuth con la cuenta de Expo) y el plugin oficial con sus skills. */
export const EXPO_MCP_URL = 'https://mcp.expo.dev/mcp';
export const EXPO_PLUGIN = 'expo@claude-plugins-official';

export const skillsOf = (model) => [...STACK_SKILLS, ...SERVICE_SKILLS.filter((name) => name !== 'feel-expo-eas-push' || pushOf(model))];

/** `{{feel:v_<paquete>}}`: la versión que instala el proyecto, sin el rango de `expo install` (`~58.1.1` → 58.1.1). */
function versionTokens() {
  const tokens = {};
  for (const [name, { version }] of Object.entries({ ...DEPENDENCIES, ...DEV_DEPENDENCIES })) {
    tokens[`v_${name.replace(/^@/, '').replace(/[^a-z0-9]+/gi, '_')}`] = version.replace(/^[~^]/, '');
  }
  return tokens;
}

const CONTEXT_FILES = new RegExp(`\\b(${HARNESSES.map((h) => h.contextFile.replace('.', '\\.')).join('|')})\\b`, 'g');

/** Una doc compartida: solo resuelve {{feel:docs}}; un token de harness o un archivo de contexto es un error de la fuente. */
function docContent(relative) {
  const resolved = applyTokens(fs.readFileSync(path.join(assetsDir, 'docs', 'feel', relative), 'utf8'), { docs: DOCS_DIR });
  const leftover = resolved.match(/\{\{feel:\w+\}\}/g);
  if (leftover) throw new Error(`docs/feel/${relative} cita rutas de harness (${[...new Set(leftover)].join(', ')}), pero vive en ${DOCS_DIR}/ y la leen todos.`);
  if (resolved.match(CONTEXT_FILES)) throw new Error(`docs/feel/${relative} nombra un archivo de contexto, que en otro harness se llama de otra forma.`);
  return resolved;
}

/** Ruta del spec de un archivo del modelo, vista desde la raíz del proyecto (apps/<app>-expo/). */
const specPath = (model, file) => `../../${model.relative(file)}`;
const code = (text) => `\`${text}\``;
const figmaOf = (reference) => reference?.figma ?? (reference?.image ? `image: ${reference.image}` : '—');

/** El navegador de un layout (generado) y la vista del agente que lo viste: el menú, si es un drawer. */
const layoutNavigator = (layout) => `${ROUTES_DIR}/(${layoutGroup(layout)})/_layout.tsx`;
const layoutView = (layout) => (layout.mobile?.kind === 'drawer' ? code(NAVIGATION_MENU_FILE) : '— (generated navigator: theme only)');

function unitsTable(model) {
  const rows = [];
  for (const unit of workUnits(model)) {
    if (unit.id === 'shell') {
      rows.push(`| ${code('shell')} | theme + common | ${code(specPath(model, path.join(model.dir, 'app.feel.yaml')))} | ${code('src/theme/tokens.ts')}, ${code('src/common/components/')} | — | ${model.design.figma ?? '—'} |`);
    }
    for (const layout of unit.layouts) {
      const kind = layout.mobile?.kind ?? 'stack';
      rows.push(`| ${code(unit.id)} | ${code(`layout ${layout.scope}/${layout.name}`)} (${kind}) | ${code(specPath(model, layout.file))} | ${layoutView(layout)} | ${code(layoutNavigator(layout))} | ${figmaOf(layout.reference)} |`);
    }
    for (const page of unit.pages) {
      const customs = page.sections.filter((s) => s.type === 'custom').map((s) => `custom ${code(s.id)}`);
      rows.push(
        `| ${code(unit.id)} | ${code(`page ${page.id}`)} | ${[page.file, ...page.fragments].map((file) => code(specPath(model, file))).join(', ')} | ${code(screenFile(page))} | ${code(pageHookFile(page))}${customs.length ? `, ${customs.join(', ')}` : ''} | ${figmaOf(page.spec.reference)} |`
      );
    }
  }
  return `| Unit | Piece | Spec | View (yours) | Logic (generated) | Design |
|---|---|---|---|---|---|
${rows.join('\n')}`;
}

function skillMd(model) {
  const order = workUnits(model).map((u) => code(u.id)).join(' → ');
  return `---
name: ${SKILL}
description: Completes the Expo app generated by feel-expo from specs/${model.name} - one builder agent per module, in sequence, composes its screens faithfully to Figma; independent agents review the code and verify the screens against Figma; the acceptance derived from the spec and the quality gates decide. Also resolves EVOLUTION.md after a refresh. Use inside this project, without arguments.
---

# /${SKILL} — complete ${model.app.title}

\`feel-expo build\` generated this project from \`specs/${model.name}\` (the design workspace is two folders up:
\`../../specs/${model.name}/\`). Routes, navigators, data, state, forms, texts and the section hooks are **done and
generated**. What is left is the part that needs eyes: the screens, faithful to Figma, built from the common
components, their variants and the theme. Run it **without arguments, with the cwd at this root**.

You are the **orchestrator**. You never compose: one agent builds each unit and two other agents judge it:

| Agent | Role | Edits |
|---|---|---|
| \`feel-expo-builder\` | **builder**: builds ONE unit (the shell or a module): every screen of it, faithful to Figma | its unit and \`src/common\` |
| \`feel-expo-code-reviewer\` | **code review**: the unit's code against the conventions, and that it runs on a phone | nothing |
| \`feel-expo-design-reviewer\` | **design review**: the unit's screens against its Figma frames | nothing |

The three agents live in \`{{feel:agents}}\`. Nobody judges their own work: the builder's opinion of its unit is not
the verdict. Read \`{{feel:docs}}/architecture.md\` first.

## Units

One agent per unit, **in sequence**, in this order: ${order}. A module with more than ${MAX_PAGES_PER_UNIT} pages is split
into consecutive batches. Each unit inherits the variants the previous ones created.

${unitsTable(model)}

## Process

0. **Preconditions.** \`node_modules\` exists (else \`npm install\`; the first \`npm run accept\` or
   \`design:screens\` downloads the browser by itself); \`../../specs/${model.name}/\` exists (else stop: without the
   spec there is nothing to be faithful to). You never edit the spec, \`src/app/**\`, \`*.gen.*\` files,
   \`accept/**\`, \`.maestro/**\` or \`feel-generated.json\`: a wrong behavior or a missing field is a **design gap**
   for the designer, who fixes \`specs/\` and runs \`feel-expo build --refresh\`. Check the Figma MCP server answers
   (\`whoami\` or a \`get_metadata\` on one frame); if it does not, warn the user once: units will be composed from
   images or from the spec only, and the design review will report them as \`unverifiable\`. Nothing here needs the
   user's Expo account: the gates run on this computer, on the web export. If Expo's official skills are not
   available (no \`expo\` skills in your list), tell the user once how to install them (the context file says how; in
   Claude Code, \`npm run agent:setup\`) and go on without them: they are optional.

   **Evolution mode.** If \`EVOLUTION.md\` exists, the project was already composed and the design changed: read it
   whole. The units are only those its entries belong to (the module of a page; the shell for layouts, reseeded
   common files or a changed app manifest); give each builder its entries verbatim. Something it says "looks
   renamed" is not deleted: first confirm it is the same one, move the finished work to its new files yourself, and
   only then delete the old ones. Deleted pages: delete the
   files it lists yourself. Then the same cycle, scoped.
   While it exists \`feel:check\` fails on it: until the end,
   every \`feel:check\` of the run (yours, the builders', the reviewers') takes \`--evolving\`
   (\`npm run feel:check -- --evolving\`), which reports it as a warning: say so in each prompt. When the other
   final gates are green, delete \`EVOLUTION.md\` and run the plain \`feel:check\` once.

1. **For each unit, in order, run this cycle** and finish it before starting the next unit:

   **Waiting.** An agent you relaunch with a message works on its own, and the call returns at once. End your turn there, with one line
   that says what you wait for: you are woken as soon as it reports. Never \`sleep\` nor check in a loop: a guessed wait wastes minutes, or
   starts the review before the fix is done.

   a. **Build.** One \`feel-expo-builder\`. Prompt: «Unit \`<unit>\`. Pieces: <its rows of the table>. Your scope and
      your report are those of your agent file.» It composes every piece and passes its own gates.
   b. **Code review.** One \`feel-expo-code-reviewer\` with the unit and the files the builder reported (including
      what it changed in \`src/common\`) and its \`newComponents\`, verbatim. Each \`blocking\` finding → relaunch the unit's builder with the findings. At
      most **2 review cycles**; what remains goes to the report.
   c. **Unit gates** (you, without agents):

      \`\`\`bash
      npm run lint && npm run feel:check -- --complete <module> && npm run accept -- accept/<module>/
      \`\`\`

      (the shell has no pages: lint and plain \`feel:check\` only; a module split into batches takes \`--complete\` in its
      last one). \`--complete\` fails while a \`custom\` section of the module is still its stub, and lists the \`TODO(feel)\` left
      in the views: an action whose \`description\` in the spec says what it does goes back to its builder.
      Never run a gate while an agent works: they share the ports and the mock data.
      The acceptance is the oracle of the functionality: it is
      generated from the spec, never written by the builder, and runs on the web export in a phone-sized Chromium.
      Arbitrate each failure:

      | Evidence | Owner | Action |
      |---|---|---|
      | A screen, a variant or another file of the unit (a missing element, a wrong role or label, an action that does nothing) | the unit | relaunch its builder with the failing test, its output and the trace |
      | A \`*.gen.*\` file, \`src/app/**\`, \`router.ts\`, \`accept/**\` or the mock server | the generator | do not relaunch: report it as a feel-expo bug, with the test and the output |
      | The spec contradicts Figma, or the spec does not say what the test needs | the design | a design gap for the designer |

      At most **3 cycles**; what is still red goes to the report as \`blocked\`, with its evidence. Never edit a test
      or a generated file to make it pass.
   d. **Design review** (only with Figma or reference images). One \`feel-expo-design-reviewer\` with the unit: it
      checks every screen of the unit (\`accept/design-screens.gen.json\`, entries with this \`module\`; \`null\` is the
      shell) against its frame. \`blocking\` findings → relaunch the builder with the findings and both images, then
      step c again (a design fix must not break the acceptance), then review the design again. At most **2 design
      cycles**: it is a judgment, not a measurement. \`minor\` findings, \`designGaps\` and \`unverifiable\` go to the
      report.
   e. **Nothing closes unreviewed.** If the builder changed files after the last code review (the fixes of the last
      design cycle, an exception you asked it to restore, anything later), send exactly those files to one
      \`feel-expo-code-reviewer\` and run step c again before closing the unit. Its \`blocking\` findings get one
      builder round; after it, what remains goes to the report. A change in shared files (\`src/common\`, the theme)
      is always re-reviewed: every later unit builds on it.

2. **Final gates** (you, without agents), once every unit is done:

   \`\`\`bash
   npm run check && npm run feel:check -- --complete && npm run accept && npm run doctor
   \`\`\`

   (\`check\` is typecheck, lint, feel:check, the Jest tests and the web export.) A unit may have changed
   \`src/common\` under the units built before it: the full acceptance is the safety net. A failure in a screen of an
   earlier module belongs to the unit that changed the shared file (see the diff since that module was done):
   relaunch that unit's builder with the evidence, then these gates again (at most 2 cycles).

## Report

A table: unit → status, design verdict (\`matches\` / \`differs\` / \`unverifiable\`, from \`feel-expo-design-reviewer\`),
acceptance (passed / failed tests), files, open findings. Then, under **unverified**, whatever changed after
the last review of its kind (code or design) and what no reviewer looked at (a tab, a width, a state): say it
plainly, never as verified. Then the **new components** of all units (each builder's \`newComponents\`: file, role and
why it is not a variant of a common one), so the user can see what the design made the project add. Then the **design gaps** of all units grouped by page (for
the designer: they are fixed in \`specs/\`, never here), the generator bugs, what remains open and the gates' result.
The work is done only when the final gates are green and \`EVOLUTION.md\` does not exist.

Last, tell the user how to see it on a phone: \`npm run mocks\` and \`npm start\` with a development build installed
(\`docs/expo/02-development-build.md\`, skill \`feel-expo-eas-build\`), or \`npm run update:preview\` if testers already
have a preview build (\`feel-expo-eas-update\`). The web export is the gate, not the product: say so if nobody has
looked at the app on a phone yet.
`;
}

/** Cómo llega cada harness a las skills y al MCP oficiales de Expo. */
const EXPO_OFFICIAL = {
  claude: `Install it once per clone with \`npm run agent:setup\` (\`claude plugin install ${EXPO_PLUGIN} --scope project\`;
  \`.claude/settings.json\` only enables it). Its MCP server is declared in \`.mcp.json\`: approve it and sign in with \`/mcp\`.`,
  opencode: `Install the skills with \`npx skills add expo/skills\`, and add the remote MCP server \`${EXPO_MCP_URL}\` to
  \`opencode.json\` (\`/mcps\` signs in).`
};

function contextMd(model, skills, harness) {
  const stack = skills.filter((s) => STACK_SKILLS.includes(s));
  const services = skills.filter((s) => !STACK_SKILLS.includes(s));
  return `# ${model.app.title} — Expo

Android and iOS app generated by \`feel-expo\` from \`specs/${model.name}\` (the design workspace:
\`../../specs/${model.name}/\`). Expo SDK ${SDK.expo} (React Native ${SDK.reactNative}), Expo Router, TanStack Query,
Zustand, React Hook Form + Zod and NativeWind with the tokens of \`@feel-system/ui\`. Runs against a mock server
(\`npm run mocks\`), on a phone and in the browser.

- **Architecture**: \`{{feel:docs}}/architecture.md\`. Layers \`app (routes) → modules → common → api\`; a module never
  imports another module.
- **Ownership**: files with the \`@generated\` header are rewritten by \`feel-expo build --refresh\`: never edit them
  (\`npm run feel:check\` fails). Screens, common components, variants, \`src/theme/tokens.ts\` and anything you
  create are yours; \`eas.json\`, the workflows, the store listing and the icons are the team's.
- **Conventions** (\`{{feel:docs}}/conventions/\`): variant before component (\`src/common/components/catalog.json\`),
  one class per property, colors only in \`src/theme/tokens.ts\`, one owner per piece of state, no hand-written
  requests. It must run on a phone, not only in the web export the tests use.
- **Native builds always run in the cloud** (EAS Build): never Android Studio or Xcode, never commit \`android/\` or
  \`ios/\`. The path to the stores, step by step: \`docs/expo/\`.
- **Skills of the stack** (\`{{feel:skills}}\`): ${stack.map((name) => `\`${name}\``).join(', ')}. Read the one that fits
  before writing UI, data, routing, form or state code.
- **Skills of the Expo services**: ${services.map((name) => `\`${name}\``).join(', ')}. They know what is already wired
  and follow \`docs/expo/\`. Builds, submits, updates, workflow runs and anything that reaches the stores spend the
  user's quota or reach their customers: ask first. Accounts (Expo, Apple, Google, Firebase, Sentry) are the
  user's: say which step needs them and wait. EAS CLI is installed globally and called as \`eas\` (never
  \`npx eas-cli\`); if \`eas\` is missing (\`npm run doctor\` fails on \`eas --version\`), ask the user to run
  \`npm install -g eas-cli\`.
- **Expo's official skills and MCP server** (optional): the \`expo\` skills answer generic Expo and EAS questions;
  \`eas-cli\` already reads workflow logs, validates workflows and queries Observe; the MCP server adds what it
  cannot: full build logs, Sentry issues, TestFlight crashes and feedback, and store reviews. ${EXPO_OFFICIAL[harness.id]}
  Where they and this project's docs disagree, **this project's docs and skills win** (they know the design, the
  generated code and its owners).
- **Design changes** come from the designer through \`specs/\` and \`feel-expo build --refresh\`, which appends to
  \`EVOLUTION.md\` what to update.

## Complete the app

\`/${SKILL}\`, without arguments: one builder per module, in sequence, composes the screens from Figma; independent
agents review the code and verify the screens; the acceptance and the gates decide.

## Gates

\`\`\`bash
npm run check      # typecheck, lint, feel:check, tests and the web export
npm run feel:check -- --complete   # the finished app: no custom section is still its stub
npm run accept     # the acceptance derived from the spec, on a phone-sized Chromium (the first run downloads it)
npm run doctor     # EAS CLI installed, then expo-doctor
\`\`\`
`;
}

function harnessArtifacts(model, harness, skills) {
  const extraTokens = { docs: DOCS_DIR, ...versionTokens() };
  const tokens = { ...harness.tokens, ...extraTokens };
  const files = [
    { path: harness.contextFile, content: contextMd(model, skills, harness) },
    { path: harness.skillPath(SKILL, 'SKILL.md'), content: skillMd(model) },
    ...emitHarnessFiles({
      harnesses: [harness],
      skills: skills.map((name) => path.join(assetsDir, 'skills', name)),
      agents: AGENTS.map((name) => path.join(assetsDir, 'agents', name)),
      extraTokens
    })
  ];
  return files.map((file) => {
    const content = applyTokens(file.content, tokens);
    const leftover = content.match(/\{\{feel:\w+\}\}/g);
    if (leftover) throw new Error(`${file.path}: tokens sin resolver (${[...new Set(leftover)].join(', ')}).`);
    return generated(file.path, content);
  });
}

/** El servidor MCP de Expo y el plugin oficial, declarados para Claude Code (semillas: el equipo añade lo suyo). */
function expoOfficialFiles() {
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  return [
    seed('.mcp.json', json({ mcpServers: { expo: { type: 'http', url: EXPO_MCP_URL } } })),
    seed('.claude/settings.json', json({ enabledPlugins: { [EXPO_PLUGIN]: true } }))
  ];
}

export function agentFiles(model) {
  const skills = skillsOf(model);
  const files = [generated(`${DOCS_DIR}/architecture.md`, docContent('architecture.md'))];
  for (const name of CONVENTIONS) files.push(generated(`${DOCS_DIR}/conventions/${name}`, docContent(`conventions/${name}`)));
  for (const harness of HARNESSES) files.push(...harnessArtifacts(model, harness, skills));
  files.push(...expoOfficialFiles());
  const check = fs.readFileSync(path.join(assetsDir, 'project', 'feel-check.js'), 'utf8');
  // \r?: con un checkout CRLF (autocrlf en Windows) la cabecera @generated no debe perderse.
  files.push(generated('scripts/feel-check.mjs', check.replace(/^(#!.*\r?\n)/, `$1${HEADER(model.name)}`)));
  return files;
}
