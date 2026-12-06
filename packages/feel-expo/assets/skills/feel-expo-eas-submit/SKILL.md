---
name: feel-expo-eas-submit
description: Sends this app's production builds to TestFlight and Google Play with EAS Submit and keeps the App Store listing as a file with EAS Metadata (store.config.json) - first submission, API keys, Play tracks, compliance checklist and store review. Use when the user wants to publish, submit to the stores, update the store listing or screenshots, or answer what Apple or Google will review.
---

# Submitting to the stores

What feel-expo already wired: `submit.production` in `eas.json` (Google Play: `internal` track, as a draft; iOS:
TestFlight), the scripts `npm run submit:ios` / `submit:android` (the latest production build),
`npm run metadata:push` / `metadata:pull` / `metadata:lint` for `store.config.json`, and
`docs/expo/store-compliance.md`, worked out from the design. The guides are `docs/expo/05-store-accounts.md`,
`06-submit.md` and `07-store-listing.md`: follow them in order.

## Before the first submission

1. **Read `docs/expo/store-compliance.md`** and resolve every blocking item (a provisional app id, account
   deletion when the app has sign-in…). The app id cannot change once published.
2. **Accounts are the user's**: Apple Developer Program (99 USD/year) and Google Play Console (25 USD). Stop and say
   which step of `docs/expo/05-store-accounts.md` they must do; never sign in for them.
3. **Google Play's first upload is manual** (Google does not let a tool create the first release): the user uploads
   the first `.aab` in Play Console. After that, `npm run submit:android` works, with the service account key
   uploaded to EAS (`npx eas-cli@latest credentials --platform android`).
4. iOS: the first `npm run submit:ios` creates the app in App Store Connect and its API key; then write `ascAppId`
   in `eas.json` (CI needs it).

## Every release

`npm run build:prod -- --platform all --auto-submit`, or a tag (`feel-expo-eas-release`). Then:

- iOS: TestFlight processes the build; the user submits it for review in App Store Connect.
- Android: promote the draft from the internal track in Play Console.

## Listing

`store.config.json` is the App Store listing (title, description, keywords, privacy URL, age rating, review
contact). `npm run metadata:lint` checks it locally; `metadata:push` uploads it (asks before: it changes the live
listing). Google Play's listing is written in Play Console (`docs/expo/07-store-listing.md`).

## After

What testers and users report lives in App Store Connect (TestFlight crashes and feedback, reviews) and Play
Console; the CLI does not read it. With the Expo MCP server connected, `testflight_crashes`, `testflight_feedback`,
`appstore_reviews`, `playstore_crashes` and `playstore_reviews` read it here; else ask the user what they see there. **Replying to a review is public**:
draft it and let the user approve it. Expo's own `eas-app-stores` skill, when installed, covers generic submission
questions; this project's docs win where they differ.
