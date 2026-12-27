// El conocimiento del agente, sembrado EN el proyecto: `/feel-generate-astro`, su constructor, sus jueces, las skills de la pila y las
// docs. El ciclo de la orquestación es el de feel-react (`agentPayload`). De los textos hay dos clases:
//   · lo que en Astro es distinto (arquitectura, islas, datos, direcciones, estado) está escrito en assets/;
//   · lo que solo cambia en detalles (agentes, feel-ui, formularios, idiomas, estilos) sale de los textos de feel-react con
//     `patch`, que falla al generar si feel-react cambia el trozo que toca: una mejora de sus agentes llega también aquí.

import fs from 'node:fs';
import path from 'node:path';
import { agentPayload, assetText as reactText, multiLocale, provisionalNote } from '@feel-system/feel-react/shared';
import { GENERATOR, SKILL, assetsDir } from '../lib/assets.js';
import { DEPENDENCIES, DEV_DEPENDENCIES } from '../lib/stack-catalog.js';
import { blocksFile } from './blocks.js';
import { layoutFile, pageFile, patch } from './render.js';

export const AGENTS = ['feel-astro-builder', 'feel-astro-code-reviewer', 'feel-astro-design-reviewer'];
export const STACK_SKILLS = ['feel-ui', 'feel-astro-islands', 'feel-astro-data', 'feel-astro-routing', 'feel-astro-forms', 'feel-astro-state'];
export const I18N_SKILL = 'feel-astro-i18n';

const own = (file) => fs.readFileSync(path.join(assetsDir, file), 'utf8').replace(/\r\n/g, '\n');
/** El nombre en feel-react de un agente o una skill de aquí. */
const inReact = (name) => name.replace('feel-astro-', 'feel-react-');
const RENAME = [/feel-(generate-)?react/g, (_, skill = '') => `feel-${skill}astro`];
const adapted = (file, changes) => patch(reactText(file), changes, file);

const AGENT_CHANGES = {
  'feel-astro-builder': [
    RENAME,
    ['generated React app', 'generated Astro app'],
    ['skills of the stack in `{{feel:skills}}` (`feel-ui`, `feel-astro-data`', 'skills of the stack in `{{feel:skills}}` (`feel-ui`, `feel-astro-islands`, `feel-astro-data`'],
    ['load the one that fits before writing that\nkind of code.', 'load the one that fits before writing that\nkind of code, and `feel-astro-islands` always: it says what goes in an `.astro` file, what in a block and what a server shared\nby every visitor forbids.'],
    ["| the module's page views, `src/modules/<name>/components/**`", "| the module's pages (`<page>-page.astro`, the frame, and `<page>-blocks.tsx`, its sections), `src/modules/<name>/components/**`"],
    ['its own tests under `src/test/pages/<name>/`', 'its own tests under `src/test/<name>/`'],
    ['and its entries of `accept/design-fidelity.exceptions.json` |', 'and its entries of `accept/design-fidelity.exceptions.json` and `accept/javascript-budget.exceptions.json` |'],
    ['into `src/assets/design/` and import it:', 'into `src/assets/design/` and import it (an imported image is an\n   object: `src={logo.src}`):'],
    ['   `<Link>`; no logic', '   `<Link>` in a block and `<a href>` in an `.astro` file; no logic'],
    ['Shell first:\n   tokens', 'What does not answer goes in the frame or in\n   a block without `client:load`; a block you make answer needs `client:load` in the frame. Shell first:\n   tokens'],
    [
      /Your own\n {3}tests in `src\/test\/pages\/<module>\/<page>\.test\.tsx` \(`renderAt\(path, \{ user \}\)` from\n {3}`src\/test\/render-route\.tsx`\) are optional: write them for logic of your own that the acceptance cannot see\./,
      'Your own\n   tests in `src/test/<module>/<name>.test.tsx` (Vitest with Testing Library: one component of yours by itself, since a whole page only\n   exists on the server) are optional: write them for logic of your own that the acceptance cannot see.'
    ],
    ['   your module, its fidelity gate and your own tests if any.', '   your module, its fidelity gate, `npm run js:budget -- -g "<module>/"` and your own tests if any.'],
    ['Never edit `*.gen.*`, `router.gen.tsx`, `src/api/**`, `accept/**` (but the exceptions of your module)', 'Never edit `*.gen.*`, `src/pages/**`, `src/middleware.ts`, `src/server/**`, `src/api/**`, `accept/**` (but the exceptions of your module)'],
    [
      '- No `useMemo`/`useCallback`/`memo` (React Compiler). Accessible markup',
      '- **One server process answers every visitor**: no `let` at the top of a module, and `messages`, the user, the language and the flags are\n  read inside the component, never kept in a module constant.\n- No `useMemo`/`useCallback`/`memo` in advance: only for a cost you measured. Accessible markup'
    ],
    ['implement that trigger in\n  the view,', 'implement that trigger in\n  its block,'],
    ['files: [src/modules/catalog/pages/product-list/product-list-page.tsx, …]', 'files: [src/modules/catalog/pages/product-list/product-list-page.astro, src/modules/catalog/pages/product-list/product-list-blocks.tsx, …]'],
    ['fidelity: ok | no frame, test: ok | none }', 'fidelity: ok | no frame, budget: ok, test: ok | none }']
  ],
  'feel-astro-code-reviewer': [
    RENAME,
    ['composed React app', 'composed Astro app'],
    ['then review the unit the orchestrator', 'and the skill\n`{{feel:skills}}/feel-astro-islands/SKILL.md`, then review the unit the orchestrator'],
    ['on their\n   own: they call the section hooks.', 'on their\n   own: the blocks call the section hooks, and a frame or a layout reads no data.'],
    [
      '6. **Texts.** No user-visible literal in JSX; everything from `messages`.',
      `6. **Texts.** No user-visible literal in the markup; everything from \`messages\`.
   **Islands and server.** \`blocking\`: something of a request (user, language, flag, a text of \`messages\`) kept in a module constant of a
   \`.ts\` or \`.tsx\` file; a store changed while rendering; a control in a block without \`client:load\`; \`window\`, \`localStorage\`, the date or a
   random number read while rendering; an imported image used without \`.src\`; the form with *Retry* of an HTML block removed from the frame.
   \`minor\`: a \`client:load\` on a block that only shows, in a page that does not write.`
    ],
    ['product-list-page.tsx', 'product-list-blocks.tsx'],
    ['| texts | a11y |', '| texts | islands | a11y |']
  ],
  'feel-astro-design-reviewer': [RENAME, ['built React app', 'built Astro app']]
};

const SKILL_CHANGES = {
  'feel-ui': [['   | Structure | Classes |', '   In an `.astro` file the attribute is `class`; in a `.tsx`, `className`.\n\n   | Structure | Classes |']],
  'feel-astro-forms': [
    RENAME,
    ['## Owners\n', '## Owners\n\nA form is always an island: its block has `client:load` in the frame of the page.\n'],
    [' (the React Compiler memoizes it)', ': it only renders again what changed']
  ],
  'feel-astro-i18n': [
    RENAME,
    ['one language per load (localized)', 'one language per request (localized)'],
    ['## One language per load', '## One language per request'],
    [
      /`src\/common\/lib\/i18n\.ts` \(generated\) fixes `LOCALE`[\s\S]*?without subscribing to anything\./,
      `The server speaks every language at once: each request has its own (\`src/common/lib/i18n.ts\`, generated): the one the user chose,
in a cookie, else the first the browser asks for that the app offers, else the default. Catalogs pick their texts with
\`localized({ es: …, en: … })\` **when they are read**. \`setLocale(locale)\` stores the choice and loads the page again: texts, formats,
validation messages and \`<html lang>\` all come out in the new language without subscribing to anything.`
    ],
    ['## Rules\n', '## Rules\n\n- **Read a text where it is used**, inside the component or in the frontmatter of an `.astro` file. A text kept in a constant at the top of a\n  `.ts` or `.tsx` module stays in the language of the first visitor, for everyone.'],
    ['**No literal text in JSX.**', '**No literal text in the markup.**'],
    ['`<LocaleSelect />` (`src/common/components/locale-select/`) goes in the header of', '`<LocaleSelectIsland client:idle />` (`src/common/islands/shell-islands.tsx`) goes in the header of'],
    ['Do not keep the language in a store or in React state: read `LOCALE` from `i18n.ts`.', 'Do not keep the language in a store, in React state or in a module constant: call `currentLocale()` of `i18n.ts`.']
  ]
};

const DOC_CHANGES = {
  'conventions/components.md': [
    ['  `dropdown`…) → write its literal classes in the view:', '  `dropdown`…) → write its literal classes in the view (`class` in `.astro`, `className` in `.tsx`):'],
    ['button with `onClick={navigate}`.', 'button with `onClick={navigate}`. In an `.astro` file, `<a class={buttonVariants({ variant: \'primary\' })}>`.'],
    ['Page views compose sections;', 'The blocks of a page (`<page>-blocks.tsx`) compose sections;'],
    ['When it reads an `operation`', 'Its block has `client:load`: if what you draw does not answer, remove the directive. When it reads an `operation`']
  ],
  'conventions/styling.md': [
    RENAME,
    ['No inline `style`,', 'No inline `style` (nor a `<style>` block with colors or animations in an `.astro` file),'],
    ['(see `src/common/stores/ui.store.ts` and `use-theme-sync.ts`)', '(`setTheme` of `src/common/stores/ui.store.ts`; the document applies the choice before the first paint)']
  ],
  'conventions/forms.md': [
    ['falls\n  back to empty. The route loader prefetches it.', 'falls\n  back to empty. The server already read it for the page.'],
    [' (not `form.formState` directly: the React Compiler memoizes it)', ', not `form.formState`: only what shows an error renders again']
  ]
};

/** Las docs que se leen por ruta (docs/feel/), sin la lista de clases de la librería, que sale de ella. */
const docs = () => ({
  'architecture.md': own('docs/architecture.md'),
  'conventions/components.md': adapted('docs/conventions/components.md', DOC_CHANGES['conventions/components.md']),
  'conventions/styling.md': adapted('docs/conventions/styling.md', DOC_CHANGES['conventions/styling.md']),
  'conventions/state.md': own('docs/conventions/state.md'),
  'conventions/data.md': own('docs/conventions/data.md'),
  'conventions/forms.md': adapted('docs/conventions/forms.md', DOC_CHANGES['conventions/forms.md'])
});

const skillText = (name) => (SKILL_CHANGES[name] ? adapted(`skills/${inReact(name)}/SKILL.md`, SKILL_CHANGES[name]) : own(`skills/${name}/SKILL.md`));

function context(model, skills) {
  return `# ${model.app.title} — Astro

App generated by \`${GENERATOR}\` from \`specs/${model.name}\` (the design workspace: \`../../specs/${model.name}/\`).
Astro 7 rendering each page on the server, React 19 islands, TanStack Query, Zustand, React Hook Form + Zod, Tailwind CSS 4 and
\`@feel-system/ui\`. \`npm run mocks\` serves the API with example data and \`npm run dev\` runs against it.
${provisionalNote(model, GENERATOR)}
- **Architecture**: \`{{feel:docs}}/architecture.md\`. Layers \`pages → modules → common → api\`; a module never
  imports another module.
- **One server process answers every visitor**: nothing of a request (user, language, flags, texts) in a module variable or constant.
- **A page** is \`<page>-page.astro\` (its frame, only HTML) and \`<page>-blocks.tsx\` (one block per section). A block with \`client:load\`
  answers; one without it is only HTML.
- **Ownership**: files with the \`@generated\` header are rewritten by \`${GENERATOR} build --refresh\`: never edit
  them (\`npm run feel:check\` fails). Pages, layouts, variants, \`theme.css\` and anything you create are yours.
- **Conventions** (\`{{feel:docs}}/conventions/\`): variant before component (\`src/common/components/catalog.json\`),
  promotion to \`src/common\` when two modules share something, colors and sizes only in
  \`src/app/theme/theme.css\`, one owner per piece of state, no hand-written requests.
- **Skills of the stack** (\`{{feel:skills}}\`): ${skills.map((name) => `\`${name}\``).join(', ')}. They load on their own
  when a task matches; read the one that fits before writing UI, islands, data, links, forms or state. The
  classes of \`@feel-system/ui\` (not on npm: nowhere else to look them up) are in \`{{feel:docs}}/ui-classes.md\`.
- **Design changes** come from the designer through \`specs/\` and \`${GENERATOR} build --refresh\`, which appends to
  \`EVOLUTION.md\` what to update.

## Complete the app

\`/${SKILL}\`, without arguments: one builder per module, in sequence, composes the views from Figma; independent
agents review the code and verify the screens; the acceptance and the gates decide.

## Gates

\`\`\`bash
npm run typecheck && npm run lint && npm run feel:check && npm test && npm run build
npm run feel:check -- --complete   # the finished app: no custom section is still its stub
npm run accept     # acceptance derived from the spec (the first run downloads Chromium)
npm run js:budget  # the JavaScript each page downloads
npm run design:fidelity   # each page against its Figma frame, section by section (accept/design-fidelity/)
\`\`\`
`;
}

export function agentFiles(model) {
  const skills = [...STACK_SKILLS, ...(multiLocale(model) ? [I18N_SKILL] : [])];
  return agentPayload(model, {
    generator: GENERATOR,
    skill: SKILL,
    framework: 'Astro',
    pageViews: (page) => [pageFile(page), blocksFile(page)],
    layoutFile,
    generatedFiles: '`src/pages/**`, `src/middleware.ts`, `src/server/**`',
    arbitration: ['| A page over its JavaScript budget | the unit | relaunch its builder: a block that can be HTML, a heavy library; an exception only with its reason |'],
    unitGates: ['npm run js:budget -- -g "<module>/"'],
    finalGates: ['npm run js:budget'],
    context,
    docs: docs(),
    skills: skills.map((name) => ({ name, content: skillText(name) })),
    agents: AGENTS.map((name) => ({ name, content: adapted(`agents/${inReact(name)}.md`, AGENT_CHANGES[name]) })),
    dependencies: { ...DEPENDENCIES, ...DEV_DEPENDENCIES }
  });
}
