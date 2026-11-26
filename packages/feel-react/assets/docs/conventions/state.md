# State

Every piece of state has exactly one owner. Never copy state from one owner to another.

| State | Owner | Where |
|---|---|---|
| Server data (lists, records, results of mutations) | TanStack Query | `src/api/<service>/queries.gen.ts`, read in the section hooks |
| URL state: filters, page, tab, sort, selected id | Route search params (Zod) | `validateSearch` in `router.gen.tsx`, read with `getRouteApi(...).useSearch()` |
| Form state: values, errors, dirty, submitting | React Hook Form | the section hook (`useForm` + `zodResolver`) |
| Client/UI state: session, toasts, confirmations, theme, sidebar | Zustand | `src/common/stores/*.store.ts` |
| Client state declared in the spec (`state`: a cart, favourites) | Zustand, generated | `src/common/stores/<id>.store.ts` or `src/modules/<module>/stores/<id>.store.ts` |
| Purely local view state: a hover, an open popover | `useState` in the component | the view |

## Rules

- **Never put server data in Zustand** (no `setProducts(data)`): read it with the query; to change it, run a
  mutation and invalidate.
- **Shareable state goes in the URL.** If reloading or sharing the link should keep it, it is a search
  param. Update it with `navigate({ search: (prev) => ({ ...prev, q }) })`.
- **Stores are small and atomic.** One concern per store, actions inside the store, select single values
  (`useToastStore((s) => s.show)`) and use `useShallow` when selecting an object. Call actions outside
  React with `useXStore.getState().action()`.
- `persist` only for session, theme and the client state the spec persists (its generated store does it).
- A module store (`src/modules/<module>/stores/<name>.store.ts`) only if the module truly needs client
  state; it is created inside the module chunk. There is no global combined store.
- The React Compiler memoizes: do not add `useMemo`/`useCallback`/`memo` by hand.
- Derive, do not sync: compute values from the owners during render instead of mirroring them with
  `useEffect` + `setState`.
