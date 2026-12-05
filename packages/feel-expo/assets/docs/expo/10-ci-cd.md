# 10 · CI/CD with EAS Workflows

**What it is.** EAS Workflows runs jobs in Expo's cloud when something happens in your repository: a pull request, a
push to `main`, a tag. The jobs are YAML files in `.eas/workflows/`. Besides commands of your own, they have
ready-made jobs for what this project needs: `build`, `submit`, `update`, `fingerprint`, `repack` and `maestro`.

**Why EAS and not another CI.** The builds, the store credentials and the emulators are already there: nothing to
install or to copy into another service.

## What feel-expo did

| Workflow | When | What |
|---|---|---|
| `checks.yml` | Every pull request to `main` | `npm run check` (typecheck, lint, unit tests, web export) and `npm run accept` (the acceptance of the spec in a phone-sized Chromium) |
| `e2e.yml` | Every push to `main` | The acceptance on an Android emulator with Maestro (`.maestro/`), then the JavaScript to the preview builds (step 8) |
| `release.yml` | A tag `v*` | Production builds for both stores and their submission (step 6) |
| `hotfix.yml` | By hand | An update of the store apps for 10% of the phones (step 8) |

They are **yours**: change them to how your team works (another branch, more checks, iOS in `e2e.yml`).

**How `e2e.yml` avoids slow builds.** The `e2e` build (profile `e2e` of `eas.json`) is the preview app wired to the
mock server. The `fingerprint` job hashes the native side of the project. If an `e2e` build with that hash exists,
`repack` only swaps its JavaScript (a few minutes); if not, `build` makes a new one. Then the `maestro` job starts
the mock server on its own worker (the emulator sees it at `10.0.2.2`) and runs every flow, recording the screen.
Only if they pass does the update reach the testers.

## What you must do

1. **Connect GitHub** so the workflows start on their own: expo.dev → your project → **Project settings → GitHub**,
   install the Expo app on the repository of this project. Until then, run them by hand:

   ```bash
   npm run workflow:checks
   npm run workflow:e2e
   ```

   (they upload this folder as it is, like a build).
2. **Watch the cost.** Workflows use build credits of your Expo plan: every native build, and the minutes of the
   emulator. `e2e.yml` only builds when the native side changes. See expo.dev/pricing.
3. **Before `release.yml`**: the store accounts and the first manual upload to Google Play (step 5), and the
   `ascAppId` in `eas.json` (step 6). Without the Apple Developer Program, delete its two iOS jobs.

## Check it worked

- `npm run workflow:checks`: in expo.dev → **Workflows** the run ends green.
- `npm run workflow:e2e`: the first run makes the `e2e` build (10–20 minutes); the `maestro` job shows each flow,
  with the video of the emulator. Run it again without native changes: it repacks instead of building.
- Open a pull request (with GitHub connected): `checks` starts on its own.

If a Maestro flow fails, its video and the log of the mock server (`mock-server.log`) say why. To run the flows on
your computer you need an emulator and Maestro: `.maestro/README.md`.
