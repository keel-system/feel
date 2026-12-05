# State

Every piece of state has exactly one owner. Never copy state from one owner to another.

| State | Owner | Where |
|---|---|---|
| Server data (lists, records, results of mutations) | TanStack Query | `src/api/<service>/queries.gen.ts`, read in the section hooks |
| URL state: filters, page, tab, sort, selected id | Route search params | `src/common/navigation/routes.gen.ts` (schemas), read through the section hooks |
| Form state: values, errors, dirty, submitting | React Hook Form | the section hook (`useForm` + `zodResolver`) |
| Session, toasts, confirmations, columns | Zustand | `src/common/stores/*.store.ts` |
| Client state declared in the spec (`state`: a cart, favourites) | Zustand, generated | `src/common/stores/<id>.store.ts` or `src/modules/<module>/stores/<id>.store.ts` |
| Purely local view state: an open sheet, a pressed item | `useState` in the component | the view |

## Where it persists

There is no `localStorage` on a phone. `src/common/lib/storage.ts` (generated) gives the stores their storage:

| Spec | Phone | Web export |
|---|---|---|
| `persist: local` | MMKV | `localStorage` |
| `persist: session` | memory, until the app closes | `sessionStorage` |
| the session token (`auth.token.storage: local`) | SecureStore (encrypted) | the browser storage |

The session is hydrated before the first screen (the splash stays up): never read the token before that.

## Rules

- **Never put server data in Zustand** (no `setProducts(data)`): read it with the query; to change it, run a
  mutation and invalidate.
- **Shareable state goes in the URL**: a deep link or a reload must keep it.
- **Stores are small and atomic.** One concern per store, actions inside, select single values
  (`useToastStore((s) => s.show)`) and use `useShallow` when selecting an object. Outside React:
  `useXStore.getState().action()`.
- `persist` only for the session and the client state the spec persists (its generated store does it).
- The session is written only by `src/common/lib/auth.gen.ts`; sign out with `useSignOut()`
  (`src/common/hooks/use-sign-out.ts`), which also clears the cache (and, with push, unregisters the phone first).
- The React Compiler memoizes: do not add `useMemo`/`useCallback`/`memo` by hand.
- Derive, do not sync: compute values from the owners during render instead of mirroring them with
  `useEffect` + `setState`.
