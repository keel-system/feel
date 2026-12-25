---
name: feel-angular-state
description: Where each piece of state lives in this project - TanStack Query for server data, search params for URL state, Signal Forms for forms, small NgRx SignalStores for client state, signals for local view state. Use before adding any state, a store, an effect that syncs values, or when you touch src/common/stores or a module store.
---

# State

`@ngrx/signals` {{feel:v_ngrx_signals}}, Angular {{feel:v_angular_core}} without zone.js. For API detail read the types under
`node_modules/@ngrx/signals` or the docs of exactly that version.

## One owner per piece of state

| State | Owner |
|---|---|
| server data | TanStack Query (logic of each section) |
| filters, page, sort, tab, selected id | route search params |
| form values and errors | Signal Forms |
| session, toasts, confirmations, theme, sidebar | SignalStore, `src/common/stores/*.store.ts` |
| client state of the design (`state`: a cart, favourites) | its generated SignalStore |
| a hover, an open popover | `signal` in the component |

Never copy state from one owner to another.

## The session

`src/common/stores/session.store.ts` holds the user (`id`, `name`, `roles`, `permissions`) and the token; where it
persists comes from `auth.token.storage` in the spec. It is written only by `AuthService` (`src/common/lib/auth.gen.ts`,
generated: sign-in, `me` at start-up, token renewal on a 401, sign-out) and read with `inject(SessionStore).user()`. Never
set it from a view, never keep a second copy of the user, and sign out with `injectSignOut()` (it also clears the cache).

## Client state of the design

Each `state` of the spec has a generated store, with its types, its empty values, `update` and `reset`, persisted where the
spec says. The logic of the sections already wires what the spec declares: the `set`, `add` and `remove` actions (`run`), the
`badge` counts, the `source` rows and the conditions that read `state.*`. A view only renders them. Never add a store for
something the spec declares and never copy server data into one.

## Rules

- `signalStore(withState, withComputed, withMethods)`, one concern each; `patchState` only inside its methods. No classic
  NgRx (actions, reducers, effects) and no `BehaviorSubject` services.
- Zoneless: only a signal renders. A plain field that changes later shows nothing.
- `computed` to derive, `linkedSignal` for a choice that restarts with its source; never an `effect()` that writes a signal.

Full rules: `{{feel:docs}}/conventions/state.md`.
