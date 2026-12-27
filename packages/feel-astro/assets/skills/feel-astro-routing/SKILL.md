---
name: feel-astro-routing
description: How addresses work in this project - one generated file of src/pages per address, guards in the middleware, links that are plain documents, and search params, tabs and modals that change the address in place through src/common/navigation/router.tsx. Use when you add a link or a navigation, read route params or search params (filters, page, sort, tab), keep state in the address, or look at src/pages, guards.ts or routes.gen.ts.
---

# Addresses

There is no router library. `src/pages/` has one generated file per address and `src/common/navigation/router.tsx` (generated) gives
the blocks `Link`, `useNavigate`, `getRouteApi`, `useMatch` and `useBlocker`. The addresses and their params are in
`src/common/navigation/routes.gen.ts`, written as Astro does: `/catalog/[id]`.

## Owners

- **`src/pages/**` is generated from the spec.** A missing address or search param is a design gap: never add a file there (`feel:check`
  fails) and never edit one.
- **Access is decided before the page renders** (`src/middleware.ts`, `src/server/guards.ts`, generated): anonymous visitors go to the login
  page with `?redirect`, who lacks a role or a permission goes to the forbidden page or gets a not-found. Never check access to a page in a
  view; to hide something by role or permission, use `canAccess(user, { roles, permissions })` from `session.store.ts`, as the hooks do for
  actions (`action.visible`).

## Rules

- In an `.astro` file, a link is `<a href="/catalog">`. In a block, `<Link to="/catalog/[id]" params={{ id }}>`: the types know the addresses and
  their params. A link that looks like a button is `<Link className={buttonVariants({ variant: 'primary' })}>`, never a button
  that navigates. Section hooks already give ready-made link props (`action.link(row)`): spread them.
- **Another page is another document**: local state is lost, and that is fine. Do not add Astro's `ClientRouter` nor a router library.
- Shareable state (filters, page, sort, tab, selected id) lives in the search params: `getRouteApi('<address>')`, `useSearch()` and
  `useNavigate()({ search: (prev) => ({ ...prev, q }) })`. They change the address without a new document.
- Navigation after a submit is an outcome of the spec, wired in the hook: do not add your own.
- A modal or a tab with its own address belongs to its page: open it with the link of its action, close it with `use<Modal>Modal().close`
  (Back closes it too). Never keep that state in `useState`. `Drawer` and `Modal` are native dialogs; pick the one of the modal's `kind`.
- The title of the document and the breadcrumbs are written by the server. When the page is named after its record, a generated hook keeps
  them up to date: never set `document.title`, and keep `aria-current="page"` in the last breadcrumb of the layout.
- The login form returns to `?redirect` by itself; signing out is `SignOutIsland` or `useSignOut()`
  (`src/common/hooks/use-sign-out.ts`): it closes the session on the server and leaves the page.

Full rules: `{{feel:docs}}/architecture.md` and `{{feel:docs}}/conventions/state.md`.
