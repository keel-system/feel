---
name: feel-expo-eas-release
description: Ships a new version of this app end to end - decide between an over-the-air update and a store release, raise the version in the design, tag, let release.yml build and submit, then watch errors and adoption and roll out or roll back. Use when the user wants to release, publish a new version, ship a hotfix, or asks how a change gets to the users' phones.
---

# Releasing in this project

Two ways to reach the users' phones, and the choice is not free:

| The change | Path | How |
|---|---|---|
| JavaScript and assets only, same native part | **update** | `npm run update:production -- -m "…"` (10 %) or the `hotfix.yml` workflow |
| anything native (a package, the SDK, `app.config.ts`, icons, permissions) | **store release** | new version → tag → `release.yml` |

`feel-expo-eas-update` says how to tell them apart. When in doubt, release: an update over another native part
crashes the app.

## A store release

1. **The gates are green**: `npm run check`, `npm run accept`, `npm run doctor`.
2. **Raise the version in the design**: `version` in `specs/<app>/app.feel.yaml` (semver: what users see), then
   `feel-expo build --refresh` in the design workspace. It becomes the app version and the runtime version: the
   builds of the old version stop receiving updates. Build numbers go up on their own on EAS.
3. Commit, then **ask the user before tagging**: `git tag v<version> && git push --tags` starts `release.yml`
   (production builds + submit to TestFlight and the Play internal track). Without the workflow:
   `npm run build:prod -- --platform all --auto-submit`.
4. The user takes it to the public: App Store Connect (submit for review) and Play Console (promote from internal,
   ideally as a staged rollout). `feel-expo-eas-submit` has the store side.

## After any release or update

Watch before widening: crash-free sessions, new errors and adoption. With the CLI:
`npx eas-cli@latest observe:errors --environment production --days 1` (add `--update-id` or `--app-version` to scope
it) and `observe:metrics-summary`; Sentry for its issues (`docs/expo/11-observability.md`). The Expo MCP server, when
connected, reads the same (`observe_errors`, `sentry_issue`). Then:

- an update: `npx eas-cli@latest update:edit --rollout-percentage 100`, or `update:rollback` if it hurts;
- a store release: raise the staged rollout in Play Console, or halt it; a broken store build is fixed with an
  update (same version) when the fix is JavaScript, else with a new release.

Every step that reaches customers (tag, production update, rollout, review replies) is the user's decision: prepare
it, show the command, and let them confirm.
