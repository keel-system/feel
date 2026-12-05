# 6 · Submit: from a production build to TestFlight and Google Play

**What it is.** **EAS Submit** uploads a build to App Store Connect (TestFlight) and to a Google Play track. A
production build plus a submit is how every new version reaches the stores.

**Why.** Uploading by hand means Xcode or Transporter on a Mac, and the Play Console website every time. EAS Submit
does it from any computer, and later from CI (step 10).

## What feel-expo already did

- The `production` build profile: the store variant (`com.example.store`), an AAB for Android, and `autoIncrement`: EAS
  keeps the **build number** (iOS `buildNumber`, Android `versionCode`) and adds one on every build
  (`"appVersionSource": "remote"` in `eas.json`). The **version** users see is `app.version` of the design.
- The `production` submit profile of `eas.json`: Android goes to the **internal** track as a **draft**.
- Scripts: `npm run build:prod`, `npm run submit:ios`, `npm run submit:android` (they upload the latest production
  build).

## Before the first submission

Clear every **⛔ blocking** row of [store-compliance.md](store-compliance.md). A review that finds them fails.

## iOS: to TestFlight

```bash
npm run build:prod -- --platform ios
npm run submit:ios
```

The first time, EAS asks for your Apple account and offers to create an **App Store Connect API key**: say yes. EAS
keeps it and never asks for your password again. If the app does not exist in App Store Connect yet, EAS creates it.
Then write its **Apple ID** (App Store Connect → the app → **App Information**, a number) in `eas.json`, so later
submits (and CI) need no questions:

```json
"submit": { "production": { "ios": { "ascAppId": "1234567890" } } }
```

Apple processes the build for some minutes, then it shows in **TestFlight**. Add testers there; to publish, create
the version in App Store Connect, pick the build and **Submit for Review** ([step 7](07-store-listing.md)).

## Android: to a Play track

EAS needs a **Google service account key** to upload for you:

1. Follow [expo.fyi/creating-google-service-account](https://expo.fyi/creating-google-service-account): create the
   service account in Google Cloud, download its JSON key, and invite it in Play Console → **Users and permissions**
   with release permissions for this app.
2. Give the key to EAS (never commit it; `.gitignore` already keeps keys out):

   ```bash
   npx eas-cli@latest credentials --platform android
   # production → Google Service Account → Manage your Google Service Account Key for Play Store Submissions → Set up
   ```

3. Build and submit (the first build was uploaded by hand in [step 5](05-store-accounts.md)):

   ```bash
   npm run build:prod -- --platform android
   npm run submit:android
   ```

The release lands in **Internal testing** as a **draft**: open it in Play Console and **Review release → Start
rollout**. A new app only accepts drafts. Once the app is published on any track, change `eas.json` to roll out
directly, and pick the track you want (`internal`, `alpha` for closed testing, `beta` for open testing, `production`):

```json
"android": { "track": "internal", "releaseStatus": "completed" }
```

## Build and submit in one step

```bash
npm run build:prod -- --platform all --auto-submit
```

## Check it worked

- iOS: the build appears in App Store Connect → **TestFlight** and installs on your iPhone from the TestFlight app.
- Android: Play Console → **Internal testing** shows the new release with the next version code, and it installs
  from the testers' link.
- The Expo website shows each submission under your project → **Submissions**, with its log if it failed.
