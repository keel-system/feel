# Data

## The API layer is generated

`src/api/<service>/` comes from the contract (`contracts/<service>/openapi.yaml` in the design workspace):

| File | What |
|---|---|
| `schema.gen.d.ts` | Types of the whole contract (openapi-typescript). |
| `client.gen.ts` | `openapi-fetch` client over `src/common/lib/http.ts` (timeout, `ApiError`, expired session). |
| `types.gen.ts` · `keys.gen.ts` | Params/body types and query keys of each operation the design uses. |
| `queries.gen.ts` · `mutations.gen.ts` | `queryOptions` / `mutationOptions` per operation. |

Only the operations the design uses are emitted. If a page needs another operation, the design must cite it
(the designer adds it to the spec, then `feel-astro build --refresh`). Never call `fetch` directly and never
write a request by hand: the contract types would not protect it.

## How it reaches the page

1. The file of the address (`src/pages/…`) calls `read<Page>(Astro.url)` (`read-<page>.gen.ts`): the server asks the backend for
   everything the page shows, with the credentials of the visitor.
2. The blocks render on the server with those answers. The page arrives with its content.
3. The answers travel **once** in the document; every island of the page starts from them and shares one cache. A block never asks
   again for what the server already read.

A read that fails does not stop the page: its block shows the error with *Retry*. That is why a block that is only
HTML has two forms in the seeded frame, `{failed ? <XBlock client:load /> : <XBlock />}`: with the error it needs the browser.
Keep both.

## Reading

- Section hooks read with `useSuspenseQuery(<operation>Query(params))` inside an `AsyncBoundary`, so one slow or failing section
  does not block the page.
- Data belongs in a block. The frame (`-page.astro`) and the layouts cannot call a hook.
- Display values with `FormattedValue` / `src/common/lib/format.ts` (currency, date, number…) and read
  record fields with `src/common/lib/record.ts`; do not reshape server data into local state.

## Writing

- Mutations run through the generated hook; outcomes from the spec are already wired: `reload` invalidates
  the queries of the page, then toast, alert, close, navigate. Errors without `on.error` show the generic toast.
- After a mutation, invalidate; never patch a list by hand. Optimistic updates, polling, freshness and server
  events come from the spec (`optimistic`, `refresh`, `cache`, `realtime`) and are generated in the section hook.
- A block that is only HTML does not change after a mutation. The generator leaves no block as HTML in a page that writes:
  do not remove a `client:load` there.

## Mocks

- `npm run mocks` starts the API of the contracts at http://localhost:4318 (`accept/mock-server.mjs`), the default of `API_URL`. It
  keeps state: a created record appears in the list until it restarts. The acceptance uses it if it is running, else starts one.
- Never edit `accept/mocks.gen.json`: the examples come from the contract.
