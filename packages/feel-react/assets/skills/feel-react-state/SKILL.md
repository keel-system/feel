---
name: feel-react-state
description: Where each piece of state lives in this project - TanStack Query for server data, search params for URL state, React Hook Form for forms, small Zustand stores for client state, useState for local view state. Use before adding any state, a store, a useEffect that syncs values, or when you touch src/common/stores or a module store.
---

# State

`zustand` {{feel:v_zustand}}, React {{feel:v_react}} with the React Compiler. For API detail read the types under
`node_modules/zustand` or the docs of exactly that version.

## One owner per piece of state

| State | Owner |
|---|---|
| server data | TanStack Query (section hooks) |
| filters, page, sort, tab, selected id | route search params |
| form values and errors | React Hook Form |
| session, toasts, confirmations, theme, sidebar | Zustand, `src/common/stores/*.store.ts` |
| client state of the design (`state`: a cart, favourites) | its generated Zustand store |
| a hover, an open popover | `useState` in the component |

Never copy state from one owner to another.

## The session

`src/common/stores/session.store.ts` holds the user (`id`, `name`, `roles`, `permissions`) and the token; where it
persists (session or local storage) comes from `auth.token.storage` in the spec. It is written only by
`src/common/lib/auth.gen.ts` (generated: sign-in, `me` at start-up, token refresh on a 401, sign-out) and read
with a selector (`useSessionStore((s) => s.user)`). Never set it from a view, never keep a second copy of the
user in another store or in Query, and sign out with `useSignOut()` (it also clears the Query cache).

## Client state of the design

Each `state` of the spec has a generated store: `src/common/stores/<id>.store.ts` (declared in the app) or
`src/modules/<module>/stores/<id>.store.ts` (declared in a module), with its types, its empty values, `update` and
`reset`, persisted where the spec says. The section hooks already wire what the spec declares: the `set`, `add`
and `remove` actions (`run`), the `badge` counts, the `source` rows and the conditions that read `state.*`. A view
only renders them (a badge goes inside its button or link, after the label). Never add a store for something the
spec declares, never copy server data into one, and change one by hand only through its `update`.

## Rules

- Zustand 5: create typed stores with `create<State>()((set) => ({ … }))`; select single values
  (`useToastStore((s) => s.show)`) and wrap object selectors in `useShallow`, or the component re-renders in a
  loop. Outside React: `useXStore.getState().action()`.
- Stores are small, one concern each, actions inside. `persist` only for session, theme and the client state the spec persists. A module store
  (`src/modules/<module>/stores/`) only when the module truly needs client state.
- Derive during render instead of `useEffect` + `setState`.
- No `useMemo`, `useCallback` or `memo` by hand: the React Compiler memoizes.

Full rules: `{{feel:docs}}/conventions/state.md`.
