# 8 · Over-the-air updates (EAS Update)

**What it is.** An app is two things: the **native** part (compiled by EAS Build, installed from the store) and the
**JavaScript** (your screens, texts, logic). EAS Update sends a new JavaScript to the apps already installed, without
a new build and without store review.

**Why.** A typo, a wrong text or a logic bug is fixed for everyone in minutes instead of days. Apple and Google
allow it as long as the update does not change what the app is (no new features that would need review).

## The rules that keep it safe

- **Only JavaScript.** A new library with native code, a permission or a change to `app.config.ts` needs a new
  build: an update with them would break the installed apps.
- **Runtime version.** Each build has one: here the app version (`runtimeVersion: { policy: 'appVersion' }` in
  `app.config.ts`, the `version` of the design). An update only reaches builds with the same one. When the native
  part changes, raise `version` in `specs/{{app}}/app.feel.yaml` and regenerate: the old builds stop getting updates
  made for the new one.
- **Channels.** Every build listens to the channel of its profile (`eas.json`): `development`, `preview`,
  `production`. An update goes to one channel. The `e2e` build has its own channel and never gets updates.
- **Production goes in steps.** `npm run update:production` reaches 10% of the phones first.

## What feel-expo did

- `expo-updates` is installed and `app.config.ts` points it to your EAS project (`updates.url`, from
  `eas-project.json`).
- The app checks on every launch (expo-updates does it) and also when it comes back to the foreground
  (`src/common/lib/updates.ts`, at most every 15 minutes). It downloads the update and applies it **on the next
  launch**: it never reloads a screen while someone is using it.
- Scripts: `npm run update:preview` and `npm run update:production`.

Development builds do not use updates: they load the JavaScript from Metro.

## What you must do

Nothing to set up. With CI (step 10), every push to `main` sends it to the preview builds on its own
(`preview.yml`). By hand, to the testers' preview builds (step 4):

```bash
npm run update:preview -- -m "Fix the price format"
```

To the store apps, gradually:

```bash
npm run update:production -- -m "Fix the price format"     # 10% of the phones
npx eas-cli@latest update:edit --rollout-percentage 50     # then more, watching for errors (step 11)
npx eas-cli@latest update:edit --rollout-percentage 100
npx eas-cli@latest update:rollback                         # or undo it: phones go back to the previous one
```

`update:edit` and `update:rollback` ask which update; `npx eas-cli@latest update:list` shows them.

## Check it worked

1. Install a **preview** build on your phone (step 4) and open it once. No backend yet? Point the preview builds to
   the mocks of your computer before building (same Wi-Fi, `npm run mocks` running; remove it when you have a
   backend): `npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_API_BASE_URL --value http://<your computer's IP>:4318 --visibility plaintext`.
2. Change a visible text in a `*-screen.tsx` and run `npm run update:preview -- -m "Test update"`.
3. On the phone close the app completely and open it twice: the first launch downloads the update, the second one
   shows the new text.
4. In expo.dev → your project → **Updates** you see the update and how many phones installed it.
