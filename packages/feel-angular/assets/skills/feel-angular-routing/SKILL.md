---
name: feel-angular-routing
description: How routing works in this project - Angular Router with a generated route tree, typed links, search params validated with Zod, functional guards, prefetch resolvers and one lazy chunk per page. Use when you add a link or a navigation, read route params or search params (filters, page, sort, tab), keep state in the URL, or look at app.routes.gen.ts, navigation.ts or guards.ts.
---

# Routing

`@angular/router` {{feel:v_angular_router}}. For API detail read the types under `node_modules/@angular/router` or the docs
of exactly this version, and follow the shape of `src/app/app.routes.gen.ts`.

## Owners

- **`src/app/app.routes.gen.ts` is generated from the spec**: paths, guards, resolvers that prefetch the same options as the
  sections, and `loadComponent` for each page. A missing route or search param is a design gap, never a hand edit.
- Inside a page, read the address with `injectPageRoute(<schema>)` (`src/common/lib/navigation.ts`): `params()`, `search()`,
  `child()` and `navigateSearch`. Never inject `ActivatedRoute`, and never import a page statically from `app/` or `common/`.

## Rules

- Shareable state (filters, page, sort, tab, selected id) lives in the search params, not in a `signal` or a store. Update
  it with `navigateSearch({ search: (previous) => ({ ...previous, q }) })`.
- Links are `<a [routerLink]="link">` with a typed `UrlTree` from `injectLink()`: `link({ to: '/catalog/:id', params: { id } })`
  checks the path. The view of a section already gives them (`section.actions.x.link`, `rowActions.x.link(row)`). A link
  that looks like a button is `<a appButton [routerLink]="…">`, never a button that navigates.
- Navigation after a submit is an outcome of the spec, wired in the logic: do not add your own.
- Access is the guard's job (`src/app/guards.ts`, generated): anonymous users go to the login page with
  `?redirect`, signed-in users without the role (any of `roles`) or the permissions (all of `permissions`) go to
  `FORBIDDEN_PATH` (403) or get a not-found. Never check access in a view; to hide something by role or
  permission, use `canAccess(user, { roles, permissions })` from `session.store.ts`, as the logic does for actions.
- The document title and the current breadcrumb come from `inject<Page>Head()`, called in the constructor of the page: keep
  that call, never use `Title` by hand. Breadcrumbs are `injectBreadcrumbs()` in the layout region.
- A modal with its own address (`modals[].route`) or a routed tab is a child route of its page: open it with the
  link of its action, close it with `inject<Modal>Modal().close` (Back closes it too). Never keep that state in a `signal`.
  `app-drawer` and `app-modal` are native dialogs; pick the one of the modal's `kind`.
- The login form returns to `?redirect` by itself (`safeRedirect` in `common/lib/auth.gen.ts`); signing out is
  `injectSignOut()` from `common/lib/sign-out.ts`, which also clears the cache and leaves the page.

Full rules: the *Routing* section of `{{feel:docs}}/architecture.md` and `{{feel:docs}}/conventions/state.md`.
