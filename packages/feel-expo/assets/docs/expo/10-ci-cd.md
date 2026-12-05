# 10 · CI/CD with EAS Workflows

**What it is.** EAS Workflows runs jobs in Expo's cloud when something happens in your repository: a pull request, a
push to `main`, a tag. The jobs are YAML files in `.eas/workflows/`. Besides commands of your own, they have
ready-made jobs for what this project needs: `build`, `submit`, `update`, `fingerprint`, `repack` and `maestro`.

**Why EAS and not another CI.** The builds, the store credentials and the emulators are already there: nothing to
install or to copy into another service.

## What feel-expo did

| Workflow | When | What | Plan |
|---|---|---|---|
| `checks.yml` | Every pull request to `main` | `npm run check` (typecheck, lint, architecture rules, unit tests, web export) and `npm run accept` (the acceptance of the spec in a phone-sized Chromium) | Free |
| `preview.yml` | Every push to `main` | The same checks, then the change to the testers' preview app: only the JavaScript (EAS Update, step 8) if the native side did not change, a new preview build if it did | Free |
| `e2e.yml` | By hand | The acceptance on an Android emulator with Maestro (`.maestro/`), against the mock server | **Paid** |
| `release.yml` | A tag `v*` | Production builds for both stores and their submission (step 6) | Free |
| `hotfix.yml` | By hand | An update of the store apps for 10% of the phones (step 8) | Free |

They are **yours**: change them to how your team works (another branch, more checks, iOS).

**How `preview.yml` decides.** The `fingerprint` job hashes the native side of the project (libraries with native
code, `app.config.ts`, permissions). If a preview build with that hash exists, the testers already have the right
native app and only the JavaScript is sent. If not, an update would break their app, so a new build is made: they
install it from its link (step 4).

**`e2e.yml` needs a paid Expo plan.** EAS runs Maestro only on paid plans: on the free one it refuses the whole
workflow before it starts (nothing is charged). The `e2e` build (profile `e2e` of `eas.json`) is the preview app
wired to the mock server; the workflow builds it only when the native side changed (otherwise it repacks the last
one with the new JavaScript), starts the mock server on its own worker (the emulator sees it at `10.0.2.2`) and runs
every flow, recording the screen. Until then, the web acceptance of `checks.yml` covers the same cases, except
those listed in `.maestro/README.md`.

## What you must do

1. **Connect GitHub** so the workflows start on their own: expo.dev → your project → **Project settings → GitHub**,
   install the Expo app on the repository of this project. Until then, run them by hand (they upload this folder as
   it is, like a build):

   ```bash
   npm run workflow:checks
   npm run workflow:preview
   npm run workflow:e2e        # paid plan
   ```

2. **Watch the cost.** Every native build counts in the build quota of your plan, and the custom jobs (the checks)
   use workflow minutes. `preview.yml` only builds when the native side changes. See expo.dev/pricing.
3. **Before `release.yml`**: the store accounts and the first manual upload to Google Play (step 5), and the
   `ascAppId` in `eas.json` (step 6). Without the Apple Developer Program, delete its two iOS jobs.

## Check it worked

- `npm run workflow:checks`: in expo.dev → **Workflows** the run ends green (about 5 minutes).
- `npm run workflow:preview`: the first run makes a preview build (no preview build has that fingerprint yet);
  run it again after a JavaScript-only change and it sends an update instead.
- With a paid plan, `npm run workflow:e2e`: the `maestro` job shows each flow with the video of the emulator. If one
  fails, its video and the log of the mock server (`mock-server.log`) say why.
- Open a pull request (with GitHub connected): `checks` starts on its own.
