---
name: feel-expo-eas-workflows
description: The CI/CD of this project with EAS Workflows (.eas/workflows/) - checks on every pull request, preview to the testers on every push to main by fingerprint, Maestro end-to-end on demand, release by tag and production hotfix - and how to run, validate, change and debug them. Use when the user asks about CI, a failing workflow, running the checks in the cloud, Maestro in the cloud, or changing when something builds or publishes.
---

# EAS Workflows in this project

The workflows are seeds (yours to adapt): `.eas/workflows/`

| Workflow | When | What | Plan |
|---|---|---|---|
| `checks.yml` | every pull request to `main` | `npm run check` + `npm run accept` (the acceptance of the spec in Chromium) | free |
| `preview.yml` | every push to `main` | the same checks → fingerprint → an update to `preview` if the native part did not change, else a preview build | free |
| `e2e.yml` | on demand | fingerprint → reuse, repack or build the `e2e` app → Maestro on an Android emulator with the mocks | **paid** |
| `release.yml` | a tag `v*` | production builds + submit (TestFlight, Play internal) | free |
| `hotfix.yml` | on demand | an update to `production` for 10 % of the phones | free |

The guide is `docs/expo/10-ci-cd.md`. They need the GitHub repository connected to the EAS project (expo.dev →
project settings → GitHub): that is the user's step.

## Running and checking

```bash
npx eas-cli@latest workflow:validate .eas/workflows/<file>.yml   # after every change
npm run workflow:checks       # the checks with this folder as it is, without a pull request
npm run workflow:preview
npm run workflow:e2e          # paid plan only: on the free plan EAS rejects the whole workflow
```

With the CLI: `npx eas-cli@latest workflow:validate .eas/workflows/<file>.yml` after every change, `workflow:runs`
and `workflow:view <id>` for the state, and `workflow:logs <id> --non-interactive` to read the failing job before
guessing. The Expo MCP server, when connected, has the same (`workflow_validate`, `workflow_logs`…). Running a workflow spends the user's EAS
quota: **ask before running one** that builds, submits or updates.

## Changing them

- Keep what makes them safe: the checks before anything reaches the testers; update only with the same fingerprint;
  production only by tag (release) or by hand (hotfix), never on a push.
- Without the Apple Developer Program, delete the iOS jobs of `release.yml`.
- A job that fails on EAS and not on your computer: same Node (`engines`), `npm ci` (lockfile), a variable missing
  in that EAS environment.

Expo's own `eas-workflows` skill, when installed, has the full syntax of jobs and their types; this project's docs
win where they differ.
