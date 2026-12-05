---
name: feel-expo-routing
description: How navigation works in this Expo app - Expo Router routes generated under src/app, the stack, tabs or drawer of each layout, the router.ts bridge the section hooks use, Link and hrefOf, search params, guards, modals with their own address and deep links. Use when you add a link or a navigation, read params or search params, touch the navigation menu, a header, a modal screen, or look at src/app, router.ts, routes.gen.ts or guard.tsx.
---

# Routing

`expo-router` {{feel:v_expo_router}} (file-based routes on React Navigation). Newer than most of what you remember:
read the types under `node_modules/expo-router` or the docs of exactly this version.

## Owners

- **`src/app/` is generated from the spec**: one `index.tsx` per page inside `(<layout>)/(<module>)/`, the
  `_layout.tsx` navigators (`mobile.navigation`: stack, tabs or drawer; one stack per module), the redirects and
  `+not-found`. A missing route, a different navigator or another tab is a design change (`mobile` in the spec),
  never a hand edit. Every file you put in `src/app/` becomes a route: put nothing there.
- `src/common/navigation/router.ts` (generated) is the bridge: the section hooks use `getRouteApi`,
  `useNavigate`, `useBlocker` over Expo Router; screens use its `Link` and `hrefOf(...)`.
- The tabs and the drawer entries come from `navigation.gen.ts` (with the same access as the guard); the drawer's
  content is `navigation-menu.tsx` (yours: style it, keep its entries and `onNavigate`).

## Rules

- **Import `Link` from `src/common/navigation/router`, never from `expo-router`**: it asks before leaving a form
  with unsaved changes. A link that looks like a button: `<Link href={hrefOf(action.link(row))} asChild><Button …/></Link>`.
- Section hooks already give ready-made links (`action.link(row)`, `section.rowLink(row)`): pass them to `hrefOf`.
- Shareable state (filters, page, sort, tab) lives in the search params of the route, read through the hooks.
- Navigation after a submit is an outcome of the spec, wired in the hook: do not add your own.
- Access is the guard's: never check it in a screen; to hide something by role, `canAccess(user, …)`.
- The header title comes from the page head hook (`use<Page>Head()`, called at the top of the screen): keep it.
  There are no breadcrumbs on a phone: the header has the title and the back button.
- A modal with its own address is its own screen (`<X>ModalScreen`) presented as the spec says; it closes by
  going back. Deep links: `<scheme>://<path>` (`scheme` in `app.config.ts`, per variant).

Full rules: the *Routing* section of `{{feel:docs}}/architecture.md`.
