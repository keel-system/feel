---
name: feel-expo-eas-update
description: Publishes JavaScript changes to the installed apps over the air with EAS Update - channels per profile, runtime version by app version, gradual rollout in production, rollback, and how to tell a change an update can carry from one that needs a build. Use when the user wants to ship a fix without the stores, publish to testers or production, raise or undo a rollout, or asks why an update does not reach a phone.
---

# Over-the-air updates in this project

What feel-expo already wired: `expo-updates` with `runtimeVersion: { policy: 'appVersion' }`, one channel per build
profile, the app checks when it comes back to the foreground (at most every 15 minutes) and **applies the update on
the next launch** (`src/common/lib/updates.ts`). Scripts: `npm run update:preview` and `npm run update:production`
(10 % of the phones first). The guide is `docs/expo/08-updates.md`.

## Update or build?

An update carries JavaScript and assets only. **It needs a build** when the change:

- adds, removes or upgrades a package with native code (`npx expo install …`), or upgrades the SDK;
- changes `app.config.ts`, a config plugin, the icon, the splash, permissions or `google-services.json`;
- raises the app `version` (a new runtime: the old builds stop receiving updates).

A wrong update over another native part crashes the app at launch. When unsure, compare fingerprints
(`.eas/workflows/preview.yml` does it for every push to `main`: same fingerprint → update, different → build).

## Publishing

```bash
npm run update:preview -- -m "What changed"        # testers, all at once
npm run update:production -- -m "What changed"     # 10 % of the store phones
npx eas-cli@latest update:edit --rollout-percentage 50
npx eas-cli@latest update:rollback                 # undo: phones go back to the previous update
```

**Ask before publishing to production**: it reaches the user's customers. Raise the rollout only after watching it:
`npx eas-cli@latest observe:errors --update-id <id>` (new errors of that update), expo.dev → Updates for adoption,
and Sentry (`docs/expo/11-observability.md`) filtered by the update id. The Expo MCP server, when connected, reads
the same.

## When it does not reach a phone

Same channel as the build (`npx eas-cli@latest build:view`)? Same runtime version (app version)? The app was closed
and opened twice (it downloads on one launch and applies on the next)? A development build does not take updates
from the channels: it loads from Metro. Expo's own `eas-update` and `eas-update-insights` skills, when installed,
cover generic questions; this project's docs win where they differ.
