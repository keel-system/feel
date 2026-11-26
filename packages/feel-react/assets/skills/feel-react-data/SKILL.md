---
name: feel-react-data
description: How server data works in this project - TanStack Query over the generated openapi-fetch client of src/api, section hooks, invalidation and MSW mocks. Use when a view needs data, a mutation, loading or error states, when you look at src/api, queryOptions, mutationOptions or mocks.gen.ts, when a collection sorts, searches or links its rows, or when you write a test that overrides a mock.
---

# Server data

Versions installed: `@tanstack/react-query` {{feel:v_tanstack_react_query}}, `openapi-fetch` {{feel:v_openapi_fetch}},
`msw` {{feel:v_msw}}. They are newer than most of what you remember: for API detail, read the types under
`node_modules/<package>` or the docs of exactly that version, and take the generated files of `src/api/` as the
reference shape. Do not write code from memory of an older major.

## Owners

- **Everything under `src/api/` is generated from the contract** and only covers the operations the design
  uses. A page that needs another operation is a design gap: the designer cites it in the spec, then
  `feel-react build --refresh`. Never call `fetch` and never write a request by hand.
- **Section hooks** (`use-<page>.gen.ts`) already read with `useSuspenseQuery(<op>Query(params))` and run the
  mutations with the outcomes of the spec. A view calls the hook; it never fetches, invalidates or toasts on
  its own.
- Every data section stays inside an `AsyncBoundary`: one slow or failing section does not block the page.
- **Collections** keep their sort (`<section>Sort`, as `-price`), search and page in the URL: the hook returns
  `sort`/`setSort`, `searchBox`, `rowLink`, `pagination`, `selection`, `bulkActions`, `columnToggle` and, for
  `pagination: infinite`, `more` (its read is
  `useSuspenseInfiniteQuery` over `<op>InfiniteQuery`). Pass them to the section (`sort`, `onSortChange`,
  `search`, `rowLink`, `pagination`, `more`, `selection`, `bulkActions`, `columnToggle`); never sort, filter or debounce in the view unless a
  `TODO(feel)` says the contract cannot.

## Rules

- Never copy server data into Zustand or `useState`; derive during render.
- After a mutation, invalidate. **Live data is generated**: `refresh` and `cache` of the spec are options of the
  section's query (`refetchInterval`, `refetchOnWindowFocus`, `staleTime`), `realtime` is `useRealtime` in the
  hook, and an `optimistic` row action changes the cached rows itself (`changeRows`, undone if it fails). Never
  poll, open an `EventSource` or patch the cache from a view; if the design wants it, it goes in the spec.
- TanStack Query v5: object signatures only, `isPending` for the first load, `gcTime`, `queryOptions` /
  `mutationOptions` shared between loader and hook so the cache key matches.
- Mocks are stateless; never edit `mocks.gen.ts`. In a test, override a handler with `server.use(...)`.

Full rules: `{{feel:docs}}/conventions/data.md` and `{{feel:docs}}/architecture.md`.
