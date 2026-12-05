# Data

## The API layer is generated

`src/api/<service>/` comes from the contract (`contracts/<service>/openapi.yaml` in the design workspace), the
same files as the web app:

| File | What |
|---|---|
| `schema.gen.d.ts` | Types of the whole contract (openapi-typescript). |
| `client.gen.ts` | `openapi-fetch` client over `src/common/lib/http.ts` (auth header, timeout, `ApiError`, 401: token refresh or sign-out). |
| `types.gen.ts` · `keys.gen.ts` | Params/body types and query keys of each operation the design uses. |
| `queries.gen.ts` · `mutations.gen.ts` | `queryOptions` / `mutationOptions` per operation. |
| `mocks.gen.ts` | MSW handlers from the contract examples, for the Jest tests. |

Only the operations the design uses are emitted. If a page needs another operation, the design must cite it (the
designer adds it to the spec, then `feel-expo build --refresh`). Never call `fetch` directly and never write a
request by hand.

## Where the app gets its data

`src/common/lib/env.ts` (generated) decides the base URL: `EXPO_PUBLIC_API_BASE_URL` if set (per EAS environment
for the builds, `.env` on your computer), else the mock server (`npm run mocks`, port 4318) on the computer that
serves Metro, so a phone on the same network reaches it. `EXPO_PUBLIC_*` values end up inside the app: never put a
secret there.

## Reading

- Section hooks read with `useSuspenseQuery(<operation>Query(params))` inside an `AsyncBoundary`, so one slow or
  failing section does not block the screen.
- The query function passes Query's `signal`: leaving a screen or changing the key aborts the request.
- Refetch on focus is the app coming back to the foreground (`focusManager` on `AppState`); offline is NetInfo
  (`onlineManager`), generated when the spec asks for it (`errors.offline`).
- Display values with `FormattedValue` / `src/common/lib/format.ts` and read record fields with
  `src/common/lib/record.ts`; do not reshape server data into local state.

## Writing

- Mutations run through the generated hook; outcomes from the spec are already wired: `reload` invalidates the
  queries of the page, then toast, alert, close, navigate. Errors without `on.error` show the generic toast.
- After a mutation, invalidate; never patch a list by hand. Optimistic updates, polling, freshness and server
  events (`expo/fetch` streaming) come from the spec and are generated in the section hook.
- Files are picked with `expo-document-picker` / `expo-image-picker` and uploaded with `src/common/lib/upload.ts`;
  downloads are saved with `expo-file-system` and shared with `expo-sharing` (`src/common/lib/download.ts`).

## Mocks

- `npm run mocks` is a **stateful** mock server derived from the contract: what a test or you create shows up in
  the lists. The acceptance and Maestro use it too, with its scenarios (`/__feel/*`).
- Jest tests use the MSW handlers of `mocks.gen.ts`; override one in a test with `server.use(...)`, never edit it.
