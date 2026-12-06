---
name: feel-expo-eas-build
description: Builds the native app of this project in the cloud with EAS Build - the development, preview, production and e2e profiles of eas.json, the EAS environments and their variables, credentials, and what to do when a build fails or a build does not reach the mocks. Use when the user wants the app on a phone, a development or preview build, a build for testers or the stores, to set an environment variable, or when a build or its installation fails.
---

# EAS Build in this project

**Native builds always run in the cloud** (no Android Studio, no Xcode). What feel-expo already wired:

| Profile (`eas.json`) | Script | For | Channel / environment |
|---|---|---|---|
| `development` | `npm run build:dev` | your phone, with Metro (`npm start`) | `development` |
| `preview` | `npm run build:preview` | testers (APK / ad hoc), its own app next to the others | `preview` |
| `production` | `npm run build:prod` | the stores; the build number goes up on its own | `production` |
| `e2e` | (by `.eas/workflows/e2e.yml`) | Maestro against the mocks | `e2e` |

The variant (`APP_VARIANT`) changes the id, name, icon and scheme (`app.config.ts`); the EAS environment gives the
build its `EXPO_PUBLIC_*` values and secrets. The step-by-step guides are `docs/expo/02-development-build.md`,
`03-environments.md` and `04-internal-distribution.md`: follow them, do not improvise another path.

## Before you start one

- **The user's accounts.** EAS needs the user's Expo account (`npx eas-cli@latest whoami`; if it fails, ask the user
  to run `npx eas-cli@latest login` themselves: never type their credentials). iOS builds for a device need the
  Apple Developer Program; Android does not. Stop and tell the user exactly which step of `docs/expo/` needs them.
- `eas-project.json` must have `projectId` and `owner` (`npx eas-cli@latest init` prints them: write them there,
  `app.config.ts` reads that file).
- **Ask before building**: a build takes 10–30 minutes and spends the build quota of the user's Expo plan.
- The gates are green (`npm run check`) and `npm ci --dry-run` passes: EAS installs with `npm ci`, which rejects a
  lockfile with optional peers out of sync (fix: `npm install --package-lock-only`).
- A production build needs `EXPO_PUBLIC_API_BASE_URL` (`https://`) in the `production` environment of EAS.

## Variables

`npx eas-cli@latest env:set --environment <env> --name <NAME> --value <value> --visibility plaintext|sensitive|secret`,
`env:list`, `env:pull` (writes `.env.local` for your computer). `EXPO_PUBLIC_*` values end up inside the app: never
a secret. A changed variable needs a new build or an update to reach the phones.

## When a build fails

1. Read why it failed: `npx eas-cli@latest build:list` → `npx eas-cli@latest build:view <id> --json` (status, error and
   the build page). The full log is on that page; with the Expo MCP server connected, `build_logs` reads it here.
2. Typical causes: `npm ci` (lockfile, above), a config plugin error (run `npm run native:check` locally: it is
   `expo prebuild` and fails the same way for Android), a missing variable (`env:list`), credentials (iOS: the
   device is not registered, `device:create`).
3. Fix the cause in the project or the EAS environment, never by editing generated files; then ask before
   building again.

A build that installs but crashes at launch usually lacks a native module the JavaScript needs (a package added
after the build): build again. Expo's own skills (`eas-app-stores`, `expo-dev-client`), when installed, cover
generic EAS questions; this project's docs win where they differ.
