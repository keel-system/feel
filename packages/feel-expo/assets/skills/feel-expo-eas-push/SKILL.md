---
name: feel-expo-eas-push
description: Push notifications in this app - expo-notifications, the permission moment of mobile.push, the Expo push token registered with the backend, opening data.url on tap, and the Firebase (Android) and APNs (iOS) credentials in EAS. Use when the user wants to set up or test push notifications, a phone gets no token or no notification, or a notification opens the wrong screen.
---

# Push notifications in this project

What feel-expo already wired from `mobile.push` in the design: `src/notifications/push.gen.ts` (asks for the
permission at the moment `ask` says, gets the Expo push token, registers it with the backend operation of the
spec and removes it on sign-out), `<PushNotifications />` in the root layout, and a tap opens `data.url` (a path of
the app) through the guards. Never ask for the permission or register the token from a screen: with `ask: manual`
the screen that explains it calls `registerForPush()`. The guide is `docs/expo/09-push.md`.

## Credentials (the user's)

- **Android**: a Firebase project (free) → `google-services.json` (an EAS file variable `GOOGLE_SERVICES_JSON` or the
  file next to `app.config.ts`) and the FCM v1 service account key uploaded to EAS
  (`npx eas-cli@latest credentials --platform android`). Without them the app builds, but Android gets no token.
- **iOS**: an APNs key, created by EAS on the first iOS build with the Apple Developer Program.

These are native configuration: **a new build** after adding them (`feel-expo-eas-build`).

## Testing

1. A development build on a real phone (emulators without Google Play and the iOS simulator give no token:
   `registerForPush()` returns `unavailable`).
2. `npm run mocks` and `npm start`; do what triggers the permission; the token appears in Metro's console.
3. Send one from expo.dev/notifications with that token and a `data` of `{ "url": "/some/path" }`: it must open that
   screen.

`registerForPush()` never throws: `registered | denied | unavailable | failed`. A `denied` user must be sent to the
system settings by a screen of yours; the app cannot ask twice.
