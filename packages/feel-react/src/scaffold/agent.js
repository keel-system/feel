// El conocimiento del agente, sembrado EN el proyecto (nunca en el workspace de diseño): la skill
// orquestadora `/feel-generate-react` (sintetizada por app: lleva las unidades — el shell y cada módulo —
// en el orden en que se componen), el constructor `feel-react-builder` y los jueces independientes
// `feel-react-code-reviewer` y `feel-react-design-reviewer`, el archivo de contexto y las docs.
//
// Igual que en los generadores de keel, dos destinos:
//   · lo que el harness CARGA (skill, agentes, contexto) se PROYECTA a cada harness desde una fuente
//     neutral (`emitHarnessFiles` de feel-core);
//   · lo que solo se lee por ruta (architecture, conventions) va UNA vez a `docs/feel/` y no puede
//     citar rutas de harness.
//
// Además, una skill por cada pieza de la pila (feel-ui, datos, routing, formularios, estado): el harness
// las carga solas cuando la tarea encaja, también fuera de `/feel-generate-react`. Llevan las decisiones
// del proyecto y las versiones instaladas, no la documentación de cada librería; el detalle sigue en
// `docs/feel/`, que es neutral y lo lee cualquier agente.
//
// Todo es del generador: `--refresh` lo mantiene al día con la versión de feel-react.

import fs from 'node:fs';
import path from 'node:path';
import { HARNESSES, applyTokens, emitHarnessFiles } from '@feel-system/feel-core';
import { workUnits, MAX_PAGES_PER_UNIT } from '@feel-system/feel-core/gen/code';
import { SKILL, assetsDir } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES } from '../lib/stack-catalog.js';
import { locateUi } from '../lib/ui-source.js';
import { uiClassesDoc } from './ui-classes.js';
import { multiLocale } from './i18n.js';
import { HEADER, generated, layoutFile, pageFile, provisionalNote } from './render.js';
import { pageHookFile } from './pages.js';

export { MAX_PAGES_PER_UNIT, workUnits };
export const DOCS_DIR = 'docs/feel';
export const CONVENTIONS = ['components.md', 'styling.md', 'state.md', 'data.md', 'forms.md'];
export const AGENTS = ['feel-react-builder.md', 'feel-react-code-reviewer.md', 'feel-react-design-reviewer.md'];

/** Skills de la pila: cada una se siembra solo si el proyecto eligió esa opción en feel-stack.json. */
export const STACK_SKILLS = [
  { name: 'feel-ui' },
  { name: 'feel-react-data', when: ['serverState', 'tanstack-query'] },
  { name: 'feel-react-routing', when: ['router', 'tanstack-router'] },
  { name: 'feel-react-forms', when: ['forms', 'react-hook-form-zod'] },
  { name: 'feel-react-state', when: ['clientState', 'zustand'] }
];

export const stackSkills = (stack) => STACK_SKILLS.filter(({ when }) => !when || !stack || stack[when[0]] === when[1]).map((s) => s.name);

/** `{{feel:v_<paquete>}}`: la versión que instala el proyecto (`@tanstack/react-query` → `v_tanstack_react_query`). */
function versionTokens(dependencies) {
  const tokens = {};
  for (const [name, { version }] of Object.entries(dependencies)) {
    tokens[`v_${name.replace(/^@/, '').replace(/[^a-z0-9]+/gi, '_')}`] = version;
  }
  // La de @feel-system/ui es un rango en el catálogo: vale la de la librería que se empaqueta.
  tokens.v_feel_system_ui = locateUi().version;
  return tokens;
}

const CONTEXT_FILES = new RegExp(`\\b(${HARNESSES.map((h) => h.contextFile.replace('.', '\\.')).join('|')})\\b`, 'g');

/** Un texto de assets/, tal cual. */
export const assetText = (relative) => fs.readFileSync(path.join(assetsDir, relative), 'utf8').replace(/\r\n/g, '\n');

/** Una doc compartida: solo resuelve {{feel:docs}}; un token de harness o un archivo de contexto es un error de la fuente. */
function docContent(relative, text) {
  const resolved = applyTokens(text, { docs: DOCS_DIR });
  const leftover = resolved.match(/\{\{feel:\w+\}\}/g);
  if (leftover) throw new Error(`docs/${relative} cita rutas de harness (${[...new Set(leftover)].join(', ')}), pero vive en ${DOCS_DIR}/ y la leen todos.`);
  if (resolved.match(CONTEXT_FILES)) throw new Error(`docs/${relative} nombra un archivo de contexto, que en otro harness se llama de otra forma.`);
  return resolved;
}

/** Ruta del spec de un archivo del modelo, vista desde la raíz del proyecto (apps/<app>-<generador>/). */
const specPath = (model, file) => `../../${model.relative(file)}`;
const code = (text) => `\`${text}\``;
const figmaOf = (reference) => reference?.figma ?? (reference?.image ? `image: ${reference.image}` : '—');


function unitsTable(model, kit) {
  const rows = [];
  for (const unit of workUnits(model)) {
    if (unit.id === 'shell') rows.push(`| ${code('shell')} | theme | ${code(specPath(model, path.join(model.dir, 'app.feel.yaml')))} | ${code('src/app/theme/theme.css')} | — | ${model.design.figma ?? '—'} |`);
    for (const layout of unit.layouts) {
      rows.push(`| ${code(unit.id)} | ${code(`layout ${layout.scope}/${layout.name}`)} | ${code(specPath(model, layout.file))} | ${code(kit.layoutFile(layout))} | — | ${figmaOf(layout.reference)} |`);
    }
    for (const page of unit.pages) {
      const customs = page.sections.filter((s) => s.type === 'custom').map((s) => `custom ${code(s.id)}`);
      rows.push(
        `| ${code(unit.id)} | ${code(`page ${page.id}`)} | ${[page.file, ...page.fragments].map((file) => code(specPath(model, file))).join(', ')} | ${kit.pageViews(page).map(code).join(', ')} | ${code(pageHookFile(page))}${customs.length ? `, ${customs.join(', ')}` : ''} | ${figmaOf(page.spec.reference)} |`
      );
    }
  }
  return `| Unit | Piece | Spec | View (yours) | Logic (generated) | Design |
|---|---|---|---|---|---|
${rows.join('\n')}`;
}

function skillMd(model, kit) {
  const order = workUnits(model).map((u) => code(u.id)).join(' → ');
  return `---
name: ${kit.skill}
description: Completes the ${kit.framework} app generated by ${kit.generator} from specs/${model.name} - one builder agent per module, in sequence, composes its views faithfully to Figma; independent agents review the code and verify the screens against Figma; the acceptance derived from the spec and the quality gates decide. Also resolves EVOLUTION.md after a refresh. Use inside this project, without arguments.
---

# /${kit.skill} — complete ${model.app.title}

\`${kit.generator} build\` generated this project from \`specs/${model.name}\` (the design workspace is two folders up:
\`../../specs/${model.name}/\`). Routing, data, state, forms, texts and the section hooks are **done and
generated**. What is left is the part that needs eyes: the views, faithful to Figma, built from the common
components, their variants and the theme. Run it **without arguments, with the cwd at this root**.

You are the **orchestrator**. You never compose: one agent builds each unit and two other agents judge it:

| Agent | Role | Edits |
|---|---|---|
| \`${kit.generator}-builder\` | **builder**: builds ONE unit (the shell or a module): every view of it, faithful to Figma | its unit and \`src/common\` |
| \`${kit.generator}-code-reviewer\` | **code review**: the unit's code against the conventions | nothing |
| \`${kit.generator}-design-reviewer\` | **design review**: the unit's screens against its Figma frames | nothing |

The three agents live in \`{{feel:agents}}\`. Nobody judges their own work: the builder's opinion of its unit is
not the verdict. Read
\`{{feel:docs}}/architecture.md\` first.

## Units

One agent per unit, **in sequence**, in this order: ${order}. A module with more than ${MAX_PAGES_PER_UNIT} pages is split
into consecutive batches. Each unit inherits the variants the previous ones created.

${unitsTable(model, kit)}

## Process

0. **Preconditions.** \`node_modules\` exists (else \`npm install\`; the first \`npm run accept\` or
   \`design:screens\` downloads the browser by itself); \`../../specs/${model.name}/\` exists (else stop:
   without the spec there is nothing to be faithful to). You never edit the spec, \`*.gen.*\` files, \`accept/**\`
   or \`feel-generated.json\`: a wrong behavior or a missing field is a **design gap** for the designer, who fixes
   \`specs/\` and runs \`${kit.generator} build --refresh\`. Check the Figma MCP server answers (\`whoami\` or a
   \`get_metadata\` on one frame); if it does not, the builders export what they need with
   \`${kit.generator} figma export\` (\`FIGMA_TOKEN\` of the design workspace's \`.env\`); with neither, warn the user once:
   units will be composed from images or from the spec only, and the design review will report them as
   \`unverifiable\`. Pages whose frame is in \`accept/design-frames/\` are measured by the **fidelity gate**
   (\`npm run design:fidelity\`): if \`accept/design-fidelity.gen.json\` has pages with \`"frame": null\`, tell the
   user once that the designer can fill them (\`FIGMA_TOKEN\` or \`feel preview --figma\`, then
   \`${kit.generator} build --refresh\`).

   **Evolution mode.** If \`EVOLUTION.md\` exists, the project was already composed and the design changed:
   read it whole. The units are only those its entries belong to (the module of a page or a module layout;
   the shell for app layouts, reseeded common files or a changed app manifest); give each builder its entries
   verbatim. Something it says "looks renamed" is not deleted: first
   confirm it is the same one, move the finished work to its new files yourself, and only then delete the old
   ones. Deleted pages or layouts: delete the files it lists yourself. Then the same cycle, scoped.
   While it exists \`feel:check\` fails on it: until the end,
   every \`feel:check\` of the run (yours, the builders', the reviewers') takes \`--evolving\`
   (\`npm run feel:check -- --evolving\`), which reports it as a warning: say so in each prompt. When the other
   final gates are green, delete \`EVOLUTION.md\` and run the plain \`feel:check\` once.

1. **For each unit, in order, run this cycle** and finish it before starting the next unit:

   **Waiting.** An agent you relaunch with a message works on its own, and the call returns at once. End your turn there, with one line
   that says what you wait for: you are woken as soon as it reports. Never \`sleep\` nor check in a loop: a guessed wait wastes minutes, or
   starts the review before the fix is done.

   a. **Build.** One \`${kit.generator}-builder\`. Prompt: «Unit \`<unit>\`. Pieces: <its rows of the table>. Your
      scope and your report are those of your agent file.» It composes every piece and passes its own gates.
   b. **Code review.** One \`${kit.generator}-code-reviewer\` with the unit and the files the builder reported (including what it
      changed in \`src/common\`) and its \`newComponents\`, verbatim. Each \`blocking\` finding → relaunch the unit's builder with the findings. At
      most **2 review cycles**; what remains goes to the report.
   c. **Unit gates** (you, without agents):

      \`\`\`bash
      npm run lint && npm run feel:check -- --complete <module> && npm run accept -- -g "<module>/"${kit.unitGates.map((gate) => `\n      ${gate}`).join('')}
      \`\`\`

      (the shell has no pages: lint and plain \`feel:check\` only; a module split into batches takes \`--complete\` in its
      last one). \`--complete\` fails while a \`custom\` section of the module is still its stub, and lists the \`TODO(feel)\` left
      in the views: an action whose \`description\` in the spec says what it does goes back to its builder.
      Never run a gate while an agent works: they share the ports and the mock data.
      The acceptance is the oracle of the functionality:
      it is generated from the spec, never written by the builder. Arbitrate each failure:

      | Evidence | Owner | Action |
      |---|---|---|
      | A view, a layout, a variant or another file of the unit (a missing element, a wrong role or label, an action that does nothing) | the unit | relaunch its builder with the failing test, its output and the trace |
      | A \`*.gen.*\` file, ${kit.generatedFiles}, \`accept/**\` or the mock server | the generator | do not relaunch: report it as a ${kit.generator} bug, with the test and the output |${kit.arbitration.map((row) => `\n      ${row}`).join('')}
      | The spec contradicts Figma, or the spec does not say what the test needs | the design | a design gap for the designer |

      At most **3 cycles**; what is still red goes to the report as \`blocked\`, with its evidence. Never edit a
      test or a generated file to make it pass.
   d. **Fidelity gate** (you, without agents; pages with a frame in \`accept/design-fidelity.gen.json\`):

      \`\`\`bash
      npm run design:fidelity -- -g "<module>/"
      \`\`\`

      It measures every section and layout region against its Figma node (and each modal and tab section that
      has one): presence and order, geometry, images (broken or missing), similarity and typography; the
      thresholds are the designer's (\`fidelity\` in \`app.feel.yaml\`); \`accept/design-fidelity/<page>/\` keeps \`report.json\` and a
      frame | app crop per anchor. Each failing metric → relaunch the unit's builder with the failing lines,
      the report and the crops, then step c again. At most **3 cycles**. An exception
      (\`accept/design-fidelity.exceptions.json\`) is valid only when the app cannot match the frame (data the
      contract does not have, a font without a license): the design review validates each one. The shell is
      measured through the pages of the first module built after it.
   e. **Design review** (only with Figma or reference images). One \`${kit.generator}-design-reviewer\` with the unit: it
      checks every screen of the unit (\`accept/design-screens.gen.json\`, entries with this \`module\`; \`null\` is the
      shell) against its frame, starting from the fidelity report. \`blocking\` findings → relaunch the builder
      with the findings and both images, then steps c and d again (a design fix must not break the acceptance or
      the gate), then review the design again. At most **2 design cycles**. \`minor\` findings, \`designGaps\` and
      \`unverifiable\` go to the report.
   f. **Nothing closes unreviewed.** If the builder changed files after the last code review (the fixes of the last
      design cycle, an exception you asked it to restore, anything later), send exactly those files to one
      \`${kit.generator}-code-reviewer\` and run steps c and d again before closing the unit. Its \`blocking\` findings get one
      builder round; after it, what remains goes to the report. A change in shared files (\`src/common\`, the theme)
      is always re-reviewed: every later unit builds on it.

2. **Final gates** (you, without agents), once every unit is done:

   \`\`\`bash
   npm run typecheck && npm run lint && npm run feel:check -- --complete && npm test && npm run build && npm run accept
   npm run design:fidelity   # every page with a Figma frame${kit.finalGates.map((gate) => `\n   ${gate}`).join('')}
   \`\`\`

   A unit may have changed \`src/common\` under the units built before it: the full acceptance is the safety
   net. A failure in a page of an earlier module belongs to the unit that changed the shared file (see the
   diff since that module was done): relaunch that unit's builder with the evidence, then these gates again
   (at most 2 cycles).

## Report

A table: unit → status, design verdict (\`matches\` / \`differs\` / \`unverifiable\`, from \`${kit.generator}-design-reviewer\`),
acceptance (passed / failed tests), fidelity gate (passed / failing metrics / exceptions, or no frame), files,
open findings. Then, under **unverified**, whatever changed after
the last review of its kind (code or design) and what no reviewer looked at (a tab, a width, a state): say it
plainly, never as verified. Then the **new components** of all units (each builder's \`newComponents\`: file, role and
why it is not a variant of a common one), so the user can see what the design made the project add. Then the **design gaps** of all units grouped by page
(for the designer: they are fixed in \`specs/\`, never here), the generator bugs, what remains open and the
gates' result. The work is done only when the final gates are green and \`EVOLUTION.md\` does not exist.
`;
}

function contextMd(model, skills) {
  return `# ${model.app.title} — React

SPA generated by \`feel-react\` from \`specs/${model.name}\` (the design workspace: \`../../specs/${model.name}/\`).
React 19 + React Compiler, TanStack Router and Query, Zustand, React Hook Form + Zod, Tailwind CSS 4 and
\`@feel-system/ui\`. Runs against MSW mocks (\`VITE_API_MOCKS=true\`).
${provisionalNote(model)}
- **Architecture**: \`{{feel:docs}}/architecture.md\`. Layers \`app → modules → common → api\`; a module never
  imports another module.
- **Ownership**: files with the \`@generated\` header are rewritten by \`feel-react build --refresh\`: never edit
  them (\`npm run feel:check\` fails). Views, variants, \`theme.css\` and anything you create are yours.
- **Conventions** (\`{{feel:docs}}/conventions/\`): variant before component (\`src/common/components/catalog.json\`),
  promotion to \`src/common\` when two modules share something, colors and sizes only in
  \`src/app/theme/theme.css\`, one owner per piece of state, no hand-written requests.
- **Skills of the stack** (\`{{feel:skills}}\`): ${skills.map((name) => `\`${name}\``).join(', ')}. They load on their own
  when a task matches; read the one that fits before writing UI, data, routing, form or state code. The
  classes of \`@feel-system/ui\` (not on npm: nowhere else to look them up) are in \`{{feel:docs}}/ui-classes.md\`.
- **Design changes** come from the designer through \`specs/\` and \`feel-react build --refresh\`, which appends to
  \`EVOLUTION.md\` what to update.

## Complete the app

\`/${SKILL}\`, without arguments: one builder per module, in sequence, composes the views from Figma; independent
agents review the code and verify the screens; the acceptance and the gates decide.

## Gates

\`\`\`bash
npm run typecheck && npm run lint && npm run feel:check && npm test && npm run build
npm run feel:check -- --complete   # the finished app: no custom section is still its stub
npm run accept     # acceptance derived from the spec (the first run downloads Chromium)
npm run design:fidelity   # each page against its Figma frame, section by section (accept/design-fidelity/)
\`\`\`
`;
}

function harnessArtifacts(model, harness, kit) {
  const extraTokens = { docs: DOCS_DIR, ...versionTokens(kit.dependencies) };
  const tokens = { ...harness.tokens, ...extraTokens };
  const files = [
    { path: harness.contextFile, content: kit.context(model, kit.skills.map((s) => s.name)) },
    { path: harness.skillPath(kit.skill, 'SKILL.md'), content: skillMd(model, kit) },
    ...emitHarnessFiles({
      harnesses: [harness],
      skills: kit.skills,
      agents: kit.agents,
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

/** `feel:check`, sin la cabecera @generated (quien la ponga: un checkout CRLF, autocrlf en Windows, no debe perderla). */
export const feelCheckSource = () => fs.readFileSync(path.join(assetsDir, 'project', 'feel-check.js'), 'utf8');

/**
 * Todo el payload de un generador, menos `feel:check`. El ciclo de la orquestación, sus puertas y su informe son los mismos
 * para todos; `kit` pone lo que cambia:
 *   generator, skill, framework   los nombres
 *   pageViews (page), layoutFile (layout)   los archivos del agente de cada pieza
 *   generatedFiles                lo generado que un fallo puede señalar, además de *.gen.*
 *   unitGates, finalGates         puertas propias, tras las comunes; arbitration, de quién es cada fallo suyo (filas de la tabla)
 *   context (model, skills)       el archivo de contexto
 *   docs                          { 'architecture.md': texto, 'conventions/…': texto }
 *   skills, agents                [{ name, content }]
 *   dependencies                  las versiones que instala el proyecto
 */
export function agentPayload(model, kit) {
  return [
    ...Object.entries(kit.docs).map(([name, text]) => generated(`${DOCS_DIR}/${name}`, docContent(name, text))),
    generated(`${DOCS_DIR}/ui-classes.md`, uiClassesDoc(kit.generator)),
    ...HARNESSES.flatMap((harness) => harnessArtifacts(model, harness, kit))
  ];
}

export function agentFiles(model, stack) {
  // feel-react-i18n solo si la app ofrece varios idiomas (D7): toca cada vista y no cabe en otra skill.
  const skills = [...stackSkills(stack), ...(multiLocale(model) ? ['feel-react-i18n'] : [])];
  const files = agentPayload(model, {
    generator: 'feel-react',
    skill: SKILL,
    framework: 'React',
    pageViews: (page) => [pageFile(page)],
    layoutFile,
    generatedFiles: '`router.gen.tsx`',
    arbitration: [],
    unitGates: [],
    finalGates: [],
    context: contextMd,
    docs: Object.fromEntries(['architecture.md', ...CONVENTIONS.map((name) => `conventions/${name}`)].map((name) => [name, assetText(`docs/${name}`)])),
    skills: skills.map((name) => ({ name, content: assetText(`skills/${name}/SKILL.md`) })),
    agents: AGENTS.map((file) => ({ name: file.replace(/\.md$/, ''), content: assetText(`agents/${file}`) })),
    dependencies: { ...DEPENDENCIES, ...DEV_DEPENDENCIES }
  });
  files.push(generated('scripts/feel-check.js', feelCheckSource().replace(/^(#!.*\r?\n)/, `$1${HEADER(model.name)}`)));
  return files;
}
