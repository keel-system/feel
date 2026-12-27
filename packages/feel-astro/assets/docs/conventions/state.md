# State

Every piece of state has exactly one owner. Never copy state from one owner to another.

| State | Owner | Where |
|---|---|---|
| Server data (lists, records, results of mutations) | TanStack Query | `src/api/<service>/queries.gen.ts`, read in the section hooks |
| State in the address: filters, page, tab, sort, selected id | Search params | read with `getRouteApi('<address>').useSearch()` of `src/common/navigation/router.tsx` |
| Form state: values, errors, dirty, submitting | React Hook Form | the section hook (`useForm` + `zodResolver`) |
| User, language, flags | The request | `useSessionStore`, `currentLocale()`, `isOn()`: read them, never keep them |
| Toasts, confirmations, theme, visible columns | Zustand | `src/common/stores/*.store.ts` |
| Client state declared in the spec (`state`: a cart, favourites) | Zustand, generated | `src/common/stores/<id>.store.ts` or `src/modules/<module>/stores/<id>.store.ts` |
| Purely local view state: a hover, an open popover | `useState` in the component | the block |

## Between islands

Each block is its own React tree: **a React context, a prop or a `useState` does not cross from one island to another.** What two
blocks share goes through the query cache, the address or a store, which every island of the page sees. A modal opened by local state
belongs to the block whose action opens it.

## Rules

- **Never put server data in Zustand** (no `setProducts(data)`): read it with the query; to change it, run a
  mutation and invalidate.
- **Shareable state goes in the address.** If reloading or sharing the link should keep it, it is a search
  param. Update it with `navigate({ search: (prev) => ({ ...prev, q }) })` (`route.useNavigate()`).
- **Stores are small and atomic.** One concern per store, actions inside the store, select single values
  (`useToastStore((s) => s.show)`) and use `useShallow` when selecting an object. Call actions outside
  React with `useXStore.getState().action()`.
- **A store is empty on the server.** What a store persists is only in the browser: the server renders the empty state. Never call
  `update` or `set` while rendering: on the server it would change what the next visitor sees.
- The first render in the browser must match the HTML of the server: no `window`, `localStorage`, `Date.now()` or
  `Math.random()` while rendering. Read them in an effect or in an event.
- There is no React Compiler here. Do not add `useMemo`/`useCallback`/`memo` in advance: only for a cost you measured.
- Derive, do not sync: compute values from the owners during render instead of mirroring them with
  `useEffect` + `setState`.
