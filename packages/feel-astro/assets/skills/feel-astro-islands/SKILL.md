---
name: feel-astro-islands
description: How a page is split in this project between Astro HTML and React islands - the frame (.astro), the blocks (.tsx), client:load, what crosses to the browser, images, links and what one server process shared by every visitor forbids. Use before you write or move markup in a -page.astro, a -blocks.tsx or a layout, add an interactive piece, import an image, or when a control does not answer, the page downloads too much JavaScript or a hydration warning appears.
---

# Islands

`astro` {{feel:v_astro}}, `@astrojs/react` {{feel:v_astrojs_react}}, React {{feel:v_react}}. Astro 7 is newer than most of what you
remember: for API detail read the types under `node_modules/astro` or the docs of that version.

## Where each thing goes

| What | Where |
|---|---|
| Title, arrangement of the page, static images, ornaments | `<page>-page.astro` |
| A section of the spec: its data, its actions, its modals | its block in `<page>-blocks.tsx` |
| Header, footer, menu | the layout, `<name>-layout.astro` |
| What the regions of a layout declare (`actions`) | `<name>-layout-actions.tsx`, with the hooks of `use-<name>-layout.gen.ts`; the layout puts `client:load` on the ones that answer |
| Something else of a layout that answers (language, sign out, a cart count) | an island: those of `src/common/islands/shell-islands.tsx`, or a file of yours in `src/common/islands/` |

HTML in an `.astro` file costs the visitor nothing. Prefer it for everything that does not answer.

## Blocks

- Every block is exported as `island(View)` (`src/common/navigation/island.tsx`): it gives the block the address and the data of the page.
  Without it, hooks and `Link` do not work. Keep the seeded names: the frame imports them.
- **A block with `client:load` answers; one without it is only HTML.** If you give an HTML block an `onClick`, a state or a
  control, add `client:load` in the frame. If you see a control that does nothing, look there first.
- Never `client:visible`, `client:media` or `client:only` (`feel:check` fails): a section that starts hidden would never answer.
  `client:idle` is for the secondary pieces of a layout.
- `{failed ? <XBlock client:load /> : <XBlock />}`: keep both forms, the first one offers *Retry*.
- Props that go from `.astro` to an island must be plain data: no functions, no components.
- Two blocks share the query cache, the address and the stores, never a React context (`{{feel:docs}}/conventions/state.md`).
- `astro-island` is `display: contents`: a grid or a flex of the frame places what the block renders, not a wrapper.
- To put two sections side by side, arrange their blocks in the frame with grid classes. Do not merge two blocks into one.

## Writing `.astro`

- The attribute is `class`, not `className`; conditional classes, `class:list={[…]}`; no `key` in a list; comments are HTML.
- Links are `<a href="/catalog">`. Those of the menu come from `navigationFor(user, Astro.url.pathname)`.
- The looks of a component are its variants: `<a class={buttonVariants({ variant: 'primary' })} href="/">`. A common component
  that does not answer (`Badge`, `Card`) can be used as it is, and sends only HTML.
- What the frontmatter computes is of this request: `requestContext()`, `messages` and `currentLocale()` are fine there.

## Images

An imported image is an **object**, in `.astro` and in `.tsx`: `{ src, width, height, format }`.

```tsx
import logo from '../../../../assets/design/logo.svg';

<img src={logo.src} width={logo.width} height={logo.height} alt={messages.logo} />
```

`src={logo}` paints a broken image. Give `width` and `height`, so nothing jumps while it loads. Images of the design live in
`src/assets/design/`, not in `public/`.

## JavaScript budget

`npm run js:budget` measures what each page downloads. When one goes over: a block that could be HTML, a heavy library that a common
component already replaces, or a piece that can load when it is asked for (`lazy(() => import('…'))` inside its block). An
exception in `accept/javascript-budget.exceptions.json` (`{ "page", "kb", "reason" }`) is for what the design itself needs.

Full rules: `{{feel:docs}}/architecture.md`.
