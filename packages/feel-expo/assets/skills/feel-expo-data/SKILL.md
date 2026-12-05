---
name: feel-expo-data
description: How server data works in this Expo app - TanStack Query over the generated openapi-fetch client of src/api, section hooks, invalidation, the base URL per environment and the stateful mock server. Use when a screen needs data, a mutation, loading or error states, when you look at src/api, env.ts, queryOptions or mocks, when a collection sorts, searches or links its cards, or when the app cannot reach its backend.
---

# Server data

Versions installed: `@tanstack/react-query` {{feel:v_tanstack_react_query}}, `openapi-fetch` {{feel:v_openapi_fetch}}.
For API detail read the types under `node_modules/<package>` or the docs of exactly that version, and take the
generated files of `src/api/` as the reference shape.

## Owners

- **Everything under `src/api/` is generated from the contract** and only covers the operations the design uses.
  A screen that needs another operation is a design gap: the designer cites it in the spec, then
  `feel-expo build --refresh`. Never call `fetch` and never write a request by hand.
- **Section hooks** (`use-<page>.gen.ts`) already read with `useSuspenseQuery` and run the mutations with the
  outcomes of the spec. A screen calls the hook; it never fetches, invalidates or toasts on its own.
- Every data section stays inside an `AsyncBoundary`.
- **Collections** keep their sort, search and page in the URL: the hook returns `sort`/`setSort`, `searchBox`,
  `rowLink`, `pagination`, `selection`, `bulkActions`, `columnToggle` and `more`. Pass them to the section; never
  sort, filter or debounce in the screen.

## Where the data comes from

`src/common/lib/env.ts`: `EXPO_PUBLIC_API_BASE_URL` if set, else the mock server (`npm run mocks`, port 4318) on
the computer that serves Metro. The builds take it from their EAS environment (`docs/expo/03-environments.md`); a
production build refuses to build without an `https://` URL. When a phone shows network errors: is
`npm run mocks` running, is the phone on the same network, is the build an old one without the variable?

## Rules

- Never copy server data into Zustand or `useState`; derive during render.
- After a mutation, invalidate. Polling, freshness, server events and optimistic rows come from the spec and are
  generated; never add them from a screen.
- TanStack Query v5: object signatures only, `isPending` for the first load, `gcTime`.
- Coming back to the app refetches (`focusManager` on `AppState`); offline is `onlineManager` with NetInfo.

Full rules: `{{feel:docs}}/conventions/data.md` and `{{feel:docs}}/architecture.md`.
