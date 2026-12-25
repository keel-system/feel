# Data

## The API layer is generated

`src/api/<service>/` comes from the contract (`contracts/<service>/openapi.yaml` in the design workspace):

| File | What |
|---|---|
| `schema.gen.d.ts` | Types of the whole contract (openapi-typescript). |
| `client.gen.ts` | `<Service>Api`, a typed service over `src/common/lib/http.ts` (`HttpClient`, timeout, `ApiError`). |
| `types.gen.ts` · `keys.gen.ts` | Params/body types and query keys of each operation the design uses. |
| `queries.gen.ts` · `mutations.gen.ts` | `<Service>Queries` / `<Service>Mutations`: options of each operation, for `injectQuery` and `injectMutation`. |
| `mocks.gen.ts` | MSW handlers from the contract examples (or derived from its schema). |

`src/common/lib/session.interceptor.ts` signs every request to the API and decides what a 401 does (renew the token once,
or end the session). Only the operations the design uses are emitted. If a page needs another one, the design must cite it
(the designer adds it to the spec, then `feel-angular build --refresh`). Never inject `HttpClient` in a view, never call
`fetch` and never write a request by hand: the contract types would not protect it.

## Reading

- The logic of a section reads with `injectQuery(() => queries.<operation>(params))`. The options are a function: the
  signals read inside (`route.params()`, `route.search()`) make a new key and a new read when they change.
- `view()` is `undefined` until the data is there; the component shows `<app-async-boundary [load]="logic.load" />`
  meanwhile (loading, or the error with its retry). One slow or failing section does not block the page.
- The query function passes Query's `signal`: leaving a page or changing the key aborts the request.
- Display values with `<app-formatted-value>` / `src/common/lib/format.ts` (currency, date, number…) and read
  record fields with `src/common/lib/record.ts`; do not copy server data into a signal of your own.

## Writing

- Mutations run through the generated logic; outcomes from the spec are already wired: `reload` invalidates
  the queries of the page, then toast, alert, close, navigate. Errors without `on.error` follow the policy of the app
  (`src/common/lib/errors.gen.ts`).
- After a mutation, invalidate; never patch a list by hand. Optimistic updates, polling, freshness and server
  events come from the spec (`optimistic`, `refresh`, `cache`, `realtime`) and are generated in the logic of the section
  (`common/lib/optimistic.ts`, `common/lib/realtime.ts`).

## Mocks

- `npm run dev` uses `src/environments/environment.development.ts`, whose `startMocks` serves `src/app/mocks.gen.ts` from MSW
  in the browser. To develop against a real backend, set it to `null` there and point `apiBaseUrl` to it. A production
  build does not contain the mocks. Tests use the same handlers with `msw/node`.
- Mocks are stateless: a created record does not appear in the list. To test a flow that needs state,
  override the handler in the test (`server.use(...)`), never edit `mocks.gen.ts`.
- Errors and empty states: test them with `server.use(http.get(..., () => HttpResponse.json([], ...)))`.
