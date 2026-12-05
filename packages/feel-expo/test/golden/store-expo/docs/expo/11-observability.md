# 11 · Observability: errors, crashes and adoption

**What it is.** Once the app is on other people's phones, you no longer see its errors in your terminal.
**Sentry** collects them for you: JavaScript errors, native crashes, the screens the user went through before, and
how long screens take. **EAS Insights** (in expo.dev) counts launches per version and platform, and how many phones
already run each update.

**Why both.** Insights tells you *how many* phones run what; Sentry tells you *what breaks* and where in your code.
After an update (step 8), Insights shows how far it reached and Sentry whether it broke something.

## What feel-expo did

- `src/common/lib/observability.ts` starts Sentry when the app loads. **It sends nothing** until you set
  `EXPO_PUBLIC_SENTRY_DSN`, and never from a development build.
  - Each event says which app sent it (environment `preview` or `production`, the EAS channel) and which JavaScript
    was running: the one inside the build (`expo.update: embedded`) or an update (its id). A bad update is rolled
    back (step 8); a bad build needs a new one.
  - Every screen change is a breadcrumb and a timing; 20% of them are sampled for performance.
  - No personal data by default; with a login, the user goes by id only.
- The root layout reports to Sentry what crashes the whole app (`withErrorReporting`), and its `ErrorBoundary`
  shows "something went wrong" with a retry when a screen fails to render, reporting it too.
- `metro.config.js` gives every bundle a debug id and `app.config.ts` has the Sentry plugin: source maps go to Sentry
  on every EAS Build **when the EAS environment has `SENTRY_AUTH_TOKEN`** (without it the build skips the upload,
  and stack traces show minified code).
- `expo-insights` is installed: Insights needs nothing else.

## What you must do (free plans are enough)

1. Create an account at [sentry.io](https://sentry.io) and a project of type **React Native**. Note the
   **organization slug**, the **project slug** and the **DSN** (Project settings → Client Keys).
2. Create an **auth token**: Settings → Auth Tokens (organization token, scope to upload source maps). It is a
   **secret**: never in the repo.
3. Put them in the EAS environments where you build (`preview`, `production`):

   ```bash
   npx eas-cli@latest env:set --environment preview --environment production --name EXPO_PUBLIC_SENTRY_DSN --value <DSN> --visibility plaintext
   npx eas-cli@latest env:set --environment preview --environment production --name SENTRY_ORG --value <organization slug> --visibility plaintext
   npx eas-cli@latest env:set --environment preview --environment production --name SENTRY_PROJECT --value <project slug> --visibility plaintext
   npx eas-cli@latest env:set --environment preview --environment production --name SENTRY_AUTH_TOKEN --value <token> --visibility sensitive
   ```

   The DSN is not a secret (it only lets the app send events): it goes inside the app, like every `EXPO_PUBLIC_*`.
4. Build again (`npm run build:preview`): the native SDK and the plugin are native code.
5. **Updates**: the `update` jobs of the workflows upload their source maps by themselves. After an
   `npm run update:*` from your computer, upload them with the token in your terminal:
   `npx sentry-expo-upload-sourcemaps dist`.
6. In the store privacy answers, declare **crash data and diagnostics** (store-compliance.md lists it).

## Check it worked

1. On a preview build with the DSN, cause an error on purpose: for example, temporarily throw an error in a
   `*-screen.tsx` and publish it with `npm run update:preview`.
2. The app shows the error screen with "retry", and in sentry.io → Issues the error appears in a minute, with
   environment `preview`, the update id and the readable file and line (source maps).
3. Undo it with another update.
4. In expo.dev → your project → **Insights** you see launches per version and the share of each update.
