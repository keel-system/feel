# 1 · Run it locally

**What you need:** Node {{node}} or later (the LTS 22 line works) and a browser. Nothing else.

## Install

```bash
npm install
```

Always add libraries with `npx expo install <package>`, not `npm install <package>`: Expo picks the version that
matches SDK {{sdk}}. `npm run doctor` (expo-doctor) tells you when something does not match.

## The mock backend

The app never needs the real backend to work. `npm run mocks` starts a stateful mock server on port 4318, built
from the examples of the API contracts: lists, details, creating, editing and deleting all behave like a backend
(the data resets when you restart it).

```bash
npm run mocks        # terminal 1: leave it running
```

In development the app finds it by itself: on the web through the page's host, on a phone through the address of
your computer (the same one the phone uses to load the JavaScript). Phone and computer must be on the same network.

## In the browser

```bash
npm run web          # terminal 2: opens http://localhost:8081
```

The web build is the fastest way to see screens, navigation and data. It is not the real thing: gestures, the
native header, the keyboard and safe areas only show on a phone (step 2).

## The checks

```bash
npm run check        # typecheck, lint, architecture rules, unit tests and web export — what CI runs
```

| Script | What it checks |
|---|---|
| `npm run typecheck` | TypeScript, including that every link points to a route that exists (typed routes) |
| `npm run lint` | ESLint with Expo's rules |
| `npm test` | Jest (jest-expo) and Testing Library |
| `npm run export:web` | That the app bundles |
| `npm run doctor` | That dependencies and configuration match the SDK |
| `npm run native:check` | That the native configuration generates (Android only on Windows) |
| `npm run accept` | That every screen does what the spec says (see below) |

## The acceptance

The spec says what every screen must do; `npm run accept` checks it. The tests are generated from the spec (do not
edit them) and treat the app as a black box: they find things by their role, label and text, as a screen reader
would. They run on the web export of the app, in a phone-sized Chromium, against the mock server.

```bash
npx playwright install chromium   # once
npm run accept                    # exports the web build, starts the mocks and runs every case
npm run design:screens            # screenshots of every screen at phone width, for the design review
```

A failing case names the step: open its trace with `npx playwright show-trace test-results/<case>/trace.zip`.
If a screen you changed breaks a case, the screen is wrong, not the test.

The same cases also exist as **Maestro** flows (`.maestro/`), which tap the real app on an emulator or a phone. They
need a preview build of the app, so they come later in this path (levels 4 and 10); `.maestro/README.md` says how
to run them and which cases only the web acceptance can check.

## Talking to the real backend

Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_BASE_URL`. Every `EXPO_PUBLIC_*` value is compiled into
the app and anyone can read it: never put a secret there.

## Check it worked

`npm run check` and `npm run accept` end without errors, and with `npm run mocks` and `npm run web` running you can
open every screen of the navigation in the browser.
