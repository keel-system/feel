---
name: feel-astro-data
description: How server data works in this project - the server reads what a page shows, the document carries it once and every island shares it through TanStack Query, over the generated openapi-fetch client of src/api and the proxy /api. Use when a view needs data, a mutation, loading or error states, when you look at src/api, queryOptions, mutationOptions or read-<page>.gen.ts, or when a collection sorts, searches or links its rows.
---

# Server data

Versions installed: `@tanstack/react-query` {{feel:v_tanstack_react_query}}, `openapi-fetch` {{feel:v_openapi_fetch}}. They are newer than
most of what you remember: for API detail, read the types under `node_modules/<package>` or the docs of exactly that version, and
take the generated files of `src/api/` as the reference shape. Do not write code from memory of an older major.

## Owners

- **Everything under `src/api/` is generated from the contract** and only covers the operations the design
  uses. A page that needs another operation is a design gap: the designer cites it in the spec, then
  `feel-astro build --refresh`. Never call `fetch` and never write a request by hand.
- **The server reads first** (`read-<page>.gen.ts`, called by the file of `src/pages/`) with the same queries as the section hooks. Never
  add a read to a frame or a layout: data belongs in a block, through its hook.
- **Section hooks** (`use-<page>.gen.ts`) already read with `useSuspenseQuery(<op>Query(params))` and run the
  mutations with the outcomes of the spec. A block calls the hook; it never fetches, invalidates or toasts on its own.
- Every data section stays inside an `AsyncBoundary`: one slow or failing section does not block the page.
- **Collections** keep their sort (`<section>Sort`, as `-price`), search and page in the address: the hook returns
  `sort`/`setSort`, `searchBox`, `rowLink`, `pagination`, `selection`, `bulkActions`, `columnToggle` and, for
  `pagination: infinite`, `more`. Pass them to the section (`sort`, `onSortChange`, `search`, `rowLink`, `pagination`, `more`,
  `selection`, `bulkActions`, `columnToggle`); never sort, filter or debounce in the view unless a `TODO(feel)` says the
  contract cannot.

## Rules

- Never copy server data into Zustand or `useState`; derive during render.
- After a mutation, invalidate. **Live data is generated**: `refresh` and `cache` of the spec are options of the section's query,
  `realtime` is `useRealtime` in the hook, and an `optimistic` row action changes the cached rows itself. Never poll, open an
  `EventSource` or patch the cache from a view; if the design wants it, it goes in the spec.
- TanStack Query v5: object signatures only, `isPending` for the first load, `gcTime`. Never create a `QueryClient`: `island()` gives
  each block the one of the page.
- The browser asks `/api/…` of this app, which adds the session. No token, no `API_URL` and nothing of `src/server` in a block.
- `npm run mocks` serves the API with example data and keeps state until it restarts.

Full rules: `{{feel:docs}}/conventions/data.md` and `{{feel:docs}}/architecture.md`.
