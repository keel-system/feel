# 4 · Internal distribution: the preview app for testers

**What it is.** A preview build is the app as users will get it (no developer tools, JavaScript inside), installed
directly from a link instead of a store. Expo calls it **internal distribution**.

**Why.** Testers, the people who asked for the app and the native Maestro tests (`.maestro/`) need the real app
before it goes to a store, and without waiting for a store review.

## What feel-expo already did

The `preview` profile of `eas.json`: `"distribution": "internal"`, an **APK** on Android (installs from a link; the
stores want an AAB instead), the `preview` variant and the `preview` channel for over-the-air updates (step 8).

## What you do

First set the backend of the preview environment ([step 3](03-environments.md)).

### Android: anyone with the link

```bash
npm run build:preview -- --platform android
```

When it finishes, EAS prints a link and a QR code. Send the link to your testers: they open it on the phone and
install (Android asks to allow installing from the browser). No Google account or store needed.

### iOS: registered iPhones only (needs the Apple Developer Program)

Apple only installs apps outside the App Store on iPhones registered in your developer account (up to 100 per year).
Each tester registers their iPhone once:

```bash
npx eas-cli@latest device:create    # gives a link: the tester opens it on the iPhone and installs a profile
npm run build:preview -- --platform ios
```

The build only installs on iPhones registered **before** it was made: after adding one, build again (or run
`npx eas-cli@latest build:resign` on the last build). Testers also enable **Settings → Privacy & Security →
Developer Mode**.

For more than a few testers on iOS, use **TestFlight** instead: it needs the store accounts ([step 5](05-store-accounts.md))
and a production build ([step 6](06-submit.md)), but testers just install the TestFlight app and accept an invite.

## Check it worked

**{{title}} (Preview)** installs next to **{{title}} (Dev)**, opens without your computer, and shows the data of the
preview backend. The build appears in the Expo website under your project → **Builds**, with its link to share.
