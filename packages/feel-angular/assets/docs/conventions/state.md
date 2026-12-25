# State

Every piece of state has exactly one owner. Never copy state from one owner to another.

| State | Owner | Where |
|---|---|---|
| Server data (lists, records, results of mutations) | TanStack Query | `src/api/<service>/queries.gen.ts`, read in the logic of each section |
| URL state: filters, page, tab, sort, selected id | Route search params (Zod) | `src/common/search.gen.ts`, read with `injectPageRoute(…).search()` |
| Form state: values, errors, dirty, submitting | Signal Forms | the logic of the section (`injectForm`) |
| Client/UI state: session, toasts, confirmations, theme, sidebar | NgRx SignalStore | `src/common/stores/*.store.ts` |
| Client state declared in the spec (`state`: a cart, favourites) | NgRx SignalStore, generated | `src/common/stores/<id>.store.ts` or `src/modules/<module>/stores/<id>.store.ts` |
| Purely local view state: a hover, an open popover | `signal` in the component | the view |

## Rules

- **Never put server data in a store**: read it with the query; to change it, run a mutation and invalidate.
- **Shareable state goes in the URL.** If reloading or sharing the link should keep it, it is a search
  param. Update it with `navigateSearch({ search: (previous) => ({ ...previous, q }) })`.
- **Stores are small.** One concern per store: `signalStore({ providedIn: 'root' }, withState(…), withComputed(…),
  withMethods(…))`. Its state is protected: change it only through its methods (`patchState` inside them). Read single
  signals: `inject(ToastStore).toasts()`.
- What a store keeps between visits uses `withStorage` (`src/common/lib/storage.ts`): only the session, the theme and the
  client state the spec persists.
- A module store only if the module truly needs client state; it lives inside the module's chunk. There is no global store.
- Derive, do not sync: `computed` (or `linkedSignal`, when a local choice restarts with its source), never an `effect()` that
  writes a signal.
- RxJS only where Angular gives an observable (`Router.events`, `HttpClient`); always with `takeUntilDestroyed`.
