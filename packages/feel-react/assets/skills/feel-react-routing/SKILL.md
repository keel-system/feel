---
name: feel-react-routing
description: How routing works in this project - TanStack Router with a generated route tree, typed links, search params validated with Zod, guards, loaders and one lazy chunk per page. Use when you add a link or a navigation, read route params or search params (filters, page, sort, tab), keep state in the URL, or look at router.gen.tsx or guards.ts.
---

# Routing

`@tanstack/react-router` {{feel:v_tanstack_react_router}}, code-based routes. It is newer than most of what you
remember: for API detail read the types under `node_modules/@tanstack/react-router` or the docs of exactly
this version, and follow the shape of `src/app/router.gen.tsx`.

## Owners

- **`src/app/router.gen.tsx` is generated from the spec**: routes, `validateSearch` (Zod), guards, loaders that
  prefetch the same `queryOptions` as the section hooks, and `lazyRouteComponent` for each page. A missing
  route or search param is a design gap, never a hand edit.
- Inside a page, read route state with `getRouteApi('<routeId>')` (`useParams`, `useSearch`, `useNavigate`);
  never import the router or a page statically from `app/` or `common/`.

## Rules

- Shareable state (filters, page, sort, tab, selected id) lives in the search params, not in `useState` or a
  store. Update it with `navigate({ search: (prev) => ({ ...prev, q }) })`.
- Links are typed `<Link to="/catalog/$id" params={{ id }}>`; a link that looks like a button is
  `<Link className={buttonVariants({ variant: 'primary' })}>`, never a button with `onClick={navigate}`.
  Section hooks already give ready-made link props (`action.link(row)`): spread them.
- Navigation after a submit is an outcome of the spec, wired in the hook: do not add your own.

Full rules: the *Routing* section of `{{feel:docs}}/architecture.md` and `{{feel:docs}}/conventions/state.md`.
