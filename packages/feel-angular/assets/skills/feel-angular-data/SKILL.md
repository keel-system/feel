---
name: feel-angular-data
description: How server data works in this project - TanStack Query over the generated HttpClient services of src/api, the logic of each section, invalidation and MSW mocks. Use when a view needs data, a mutation, loading or error states, when you look at src/api, injectQuery, injectMutation or mocks.gen.ts, when a collection sorts, searches or links its rows, or when you write a test that overrides a mock.
---

# Server data

Versions installed: `@tanstack/angular-query` {{feel:v_tanstack_angular_query}}, `@angular/common` {{feel:v_angular_common}},
`msw` {{feel:v_msw}}. They are newer than most of what you remember: for API detail, read the types under
`node_modules/<package>` or the docs of exactly that version, and take the generated files of `src/api/` as the
reference shape. The package is `@tanstack/angular-query`, not `@tanstack/angular-query-experimental`.

## Owners

- **Everything under `src/api/` is generated from the contract** and only covers the operations the design
  uses. A page that needs another operation is a design gap: the designer cites it in the spec, then
  `feel-angular build --refresh`. Never inject `HttpClient`, call `fetch` or use `httpResource` in a view.
- **The logic of a section** (`inject<Section>Section()` in `<page>.logic.gen.ts`) already reads and runs the mutations with
  the outcomes of the spec. A view calls it once, in a field initializer, and draws `logic.view()`; it never fetches,
  invalidates or toasts on its own.
- Every data section keeps `@if (logic.view(); as section) { … } @else { <app-async-boundary [load]="logic.load" /> }`: one
  slow or failing section does not block the page.
- **Collections** keep their sort (`<section>Sort`, as `-price`), search and page in the URL. The view gives what the
  section component takes (`sort`, `searchBox`, `rowLink`, `pagination`, `more`, `selection`, `columnToggle`…): pass it on;
  never sort, filter or debounce in the view unless a `TODO(feel)` says the contract cannot.

## Rules

- Never copy server data into a store or a signal; derive with `computed`.
- The options of `injectQuery` are a function: read signals inside it, not before.
- After a mutation, invalidate. **Live data is generated**: `refresh` and `cache` of the spec are options of the
  section's query, `realtime` is `listenRealtime`, and an `optimistic` row action changes the cached rows itself (undone if
  it fails). Never poll, open an `EventSource` or patch the cache from a view; if the design wants it, it goes in the spec.
- Mocks are stateless; never edit `mocks.gen.ts`. In a test, override a handler with `server.use(...)`.

Full rules: `{{feel:docs}}/conventions/data.md` and `{{feel:docs}}/architecture.md`.
