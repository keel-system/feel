---
name: feel-astro-state
description: Where each piece of state lives in this project - TanStack Query for server data, search params for state in the address, React Hook Form for forms, the request for user, language and flags, small Zustand stores for client state shared between islands. Use before adding any state, a store, a context or a useEffect that syncs values, when two blocks must share something, or when you touch src/common/stores or a module store.
---

# State

`zustand` {{feel:v_zustand}}, React {{feel:v_react}} without the React Compiler. For API detail read the types under `node_modules/zustand` or the
docs of exactly that version.

## One owner per piece of state

| State | Owner |
|---|---|
| server data | TanStack Query (section hooks) |
| filters, page, sort, tab, selected id | search params |
| form values and errors | React Hook Form |
| user, language, flags | the request: `useSessionStore`, `currentLocale()`, `isOn()` |
| toasts, confirmations, theme, visible columns | Zustand, `src/common/stores/*.store.ts` |
| client state of the design (`state`: a cart, favourites) | its generated Zustand store |
| a hover, an open popover | `useState` in the component |

Never copy state from one owner to another.

## Two sides

- **Each block is its own React tree.** A context or a `useState` does not reach another block: share through the query cache, the
  address or a store.
- **One server process answers every visitor.** No `let` at the top of a module, no `set` or `update` while rendering, no user,
  language, flag or text kept in a module constant.
- **The first render of the browser is the one of the server.** `localStorage`, `window`, the date and a random number belong in an
  effect or an event. What a persisted store holds appears after the page is taken over: give it an empty state that does not jump.

## The session

`src/common/stores/session.store.ts` gives the user the server rendered the page for (`id`, `name`, `roles`, `permissions`): read it
with a selector (`useSessionStore((s) => s.user)`); in an `.astro` file, `requestContext()?.user`. The token is in an `httpOnly` cookie and
no code of the browser sees it. Never set the user from a view, never keep a second copy, and sign out with `useSignOut()`.

## Client state of the design

Each `state` of the spec has a generated store: `src/common/stores/<id>.store.ts` (declared in the app) or
`src/modules/<module>/stores/<id>.store.ts` (declared in a module), with its types, its empty values, `update` and
`reset`, persisted where the spec says. The section hooks already wire what the spec declares: the `set`, `add`
and `remove` actions (`run`), the `badge` counts, the `source` rows and the conditions that read `state.*`. A block
only renders them (a badge goes inside its button or link, after the label). Never add a store for something the
spec declares, never copy server data into one, and change one by hand only through its `update`.

## Rules

- Zustand 5: create typed stores with `create<State>()((set) => ({ … }))`; select single values
  (`useToastStore((s) => s.show)`) and wrap object selectors in `useShallow`, or the component re-renders in a
  loop. Outside React: `useXStore.getState().action()`.
- Stores are small, one concern each, actions inside. A module store (`src/modules/<module>/stores/`) only when the module truly needs
  client state.
- Derive during render instead of `useEffect` + `setState`.
- `useMemo`, `useCallback` and `memo` only for a cost you measured.

Full rules: `{{feel:docs}}/conventions/state.md`.
