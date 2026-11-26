# Data

## The API layer is generated

`src/api/<service>/` comes from the contract (`contracts/<service>/openapi.yaml` in the design workspace):

| File | What |
|---|---|
| `schema.gen.d.ts` | Types of the whole contract (openapi-typescript). |
| `client.gen.ts` | `openapi-fetch` client over `src/common/lib/http.ts` (auth header, timeout, `ApiError`, 401: token refresh or sign-out). |
| `types.gen.ts` · `keys.gen.ts` | Params/body types and query keys of each operation the design uses. |
| `queries.gen.ts` · `mutations.gen.ts` | `queryOptions` / `mutationOptions` per operation. |
| `mocks.gen.ts` | MSW handlers from the contract examples (or derived from its schema). |

Only the operations the design uses are emitted. If a page needs another operation, the design must cite it
(the designer adds it to the spec, then `feel-react build --refresh`). Never call `fetch` directly and never
write a request by hand: the contract types would not protect it.

## Reading

- Section hooks read with `useSuspenseQuery(<operation>Query(params))` inside an `AsyncBoundary`, so one
  slow or failing section does not block the page. The route loader prefetches the same `queryOptions`.
- The query function passes Query's `signal`: leaving a page or changing the key aborts the request.
- Display values with `FormattedValue` / `src/common/lib/format.ts` (currency, date, number…) and read
  record fields with `src/common/lib/record.ts`; do not reshape server data into local state.

## Writing

- Mutations run through the generated hook; outcomes from the spec are already wired: `reload` invalidates
  the queries of the page, then toast, alert, close, navigate. Errors without `on.error` show the generic
  toast.
- After a mutation, invalidate; never patch a list by hand. Optimistic updates, polling, freshness and server
  events come from the spec (`optimistic`, `refresh`, `cache`, `realtime`) and are generated in the section hook
  (`common/lib/optimistic.ts`, `common/lib/realtime.ts`).

## Mocks

- `VITE_API_MOCKS=true` (the default in `.env.example`) serves `src/app/mocks.gen.ts` from MSW in the browser.
  Tests use the same handlers with `msw/node`.
- Mocks are stateless: a created record does not appear in the list. To test a flow that needs state,
  override the handler in the test (`server.use(...)`), never edit `mocks.gen.ts`.
- Errors and empty states: test them with `server.use(http.get(..., () => HttpResponse.json([], ...)))`.
