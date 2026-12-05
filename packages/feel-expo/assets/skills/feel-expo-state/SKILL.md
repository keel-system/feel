---
name: feel-expo-state
description: Where each piece of state lives in this Expo app - TanStack Query for server data, search params for URL state, React Hook Form for forms, small Zustand stores persisted with MMKV (the token with SecureStore), useState for local view state. Use before adding any state, a store, a useEffect that syncs values, persistence, or when you touch src/common/stores, storage.ts or a module store.
---

# State

`zustand` {{feel:v_zustand}}, `react-native-mmkv` {{feel:v_react_native_mmkv}}, React with the React Compiler. For
API detail read the types under `node_modules/<package>` or the docs of exactly that version.

## One owner per piece of state

| State | Owner |
|---|---|
| server data | TanStack Query (section hooks) |
| filters, page, sort, tab, selected id | route search params |
| form values and errors | React Hook Form |
| session, toasts, confirmations, columns | Zustand, `src/common/stores/*.store.ts` |
| client state of the design (`state`: a cart, favourites) | its generated Zustand store |
| an open sheet, a pressed item | `useState` in the component |

Never copy state from one owner to another.

## Persistence on a phone

There is no `localStorage`. `src/common/lib/storage.ts` (generated): `persist: local` → MMKV, `session` → memory
until the app closes, the token → SecureStore. In the web export they are the browser's storages. The session is
hydrated before the first screen: never read the token before that.

## Rules

- The session is written only by `src/common/lib/auth.gen.ts`; read it with a selector
  (`useSessionStore((s) => s.user)`) and sign out with `useSignOut()`.
- Each `state` of the spec has a generated store with `update` and `reset`; the hooks already wire its actions,
  badges and conditions. Never add a store for something the spec declares.
- Zustand 5: select single values, `useShallow` for objects; outside React `useXStore.getState().action()`.
- Derive during render instead of `useEffect` + `setState`. No `useMemo`/`useCallback`/`memo`.

Full rules: `{{feel:docs}}/conventions/state.md`.
