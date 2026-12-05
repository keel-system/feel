# 3 · Environments: development, preview and production

**What it is.** The same code builds three apps, called **variants**. Each one is a separate app on the phone, with
its own id, name, icon and link scheme, so the three install side by side:

| Variant | Build profile (`eas.json`) | App id | Name on the phone | Icon color | For |
|---|---|---|---|---|---|
| development | `development` | `com.example.store.dev` | Store (Dev) | neutral | You, with Metro on your computer ([step 2](02-development-build.md)) |
| preview | `preview` | `com.example.store.preview` | Store (Preview) | secondary | Testers and Maestro tests ([step 4](04-internal-distribution.md)) |
| production | `production` | `com.example.store` | Store | primary | The stores ([step 6](06-submit.md)) |

**Why.** You can try a change in `preview` without touching what your users have, and keep the store version on
your own phone at the same time.

## What feel-expo already did

- `app.config.ts` reads `APP_VARIANT` and picks the id, name, scheme and icon. Each build profile in `eas.json`
  sets `APP_VARIANT`, so `npm run build:preview` builds the preview app. Without it (`npm start`), the variant is
  `development`.
- Each build profile is tied to an **EAS environment** of the same name (`"environment": "preview"`): the variables
  you create there reach that build, and only that one.
- `src/common/lib/env.ts` validates the variables when the app starts. Read them only through it.
- A production build on EAS **fails on purpose** when `EXPO_PUBLIC_API_BASE_URL` is missing or is not `https://`:
  without it the store app would call the mocks of a computer that is not there, and over `http://` the session
  would travel in clear text.

## Public values and secrets

| Kind | Where | Example |
|---|---|---|
| Public: ends up **inside the app** | `EXPO_PUBLIC_*` variables | `EXPO_PUBLIC_API_BASE_URL` |
| Secret: used **only while building** | EAS variables with visibility *secret*, never `EXPO_PUBLIC_` | The upload token of a crash reporter |

Anything named `EXPO_PUBLIC_*` is copied into the JavaScript of the app, and anyone can read it from the installed
app. Never put a password, an API key with write access or a token there. The app itself has no secrets: the user's
session token is stored encrypted on the phone (`expo-secure-store`).

## What you do

The variables of this project:

| Variable | development | preview | production |
|---|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | unset: the mocks of your computer | your test backend (HTTPS) | your real backend (HTTPS, **required**) |
| `EXPO_PUBLIC_FEATURES` | optional | optional | optional |

Create them in EAS (or in the Expo website: your project → **Environment variables**). Use `plaintext`: they are
public anyway.

```bash
npx eas-cli@latest env:set --environment production --name EXPO_PUBLIC_API_BASE_URL --value https://api.example.com --visibility plaintext
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_API_BASE_URL --value https://staging-api.example.com --visibility plaintext
npx eas-cli@latest env:list --environment production
```

On your computer, `.env` (copy `.env.example`) holds the values for `npm start` and `npm run web`. To use the ones of
an EAS environment instead: `npx eas-cli@latest env:pull --environment preview` (writes `.env.local`, which git ignores).

> Phones block plain `http://` in builds that do not run from Metro. `app.config.ts` only allows it when the backend
> of a development or preview build is an `http://` address (a test server on your network) and in the `e2e` build
> (step 10); production must be `https://`.

## Check it worked

See what each variant resolves to, without building:

```bash
APP_VARIANT=preview npx expo config --type public      # Git Bash, macOS, Linux
$env:APP_VARIANT='preview'; npx expo config --type public   # PowerShell
```

The output shows `name: 'Store (Preview)'`, the `.preview` id and the preview icon. In a preview build, the app
loads the data of the backend you set, not the mocks.
