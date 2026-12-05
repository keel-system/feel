# From design to the stores: the Expo path of {{title}}

This folder takes you, one step at a time, from the generated project to the App Store and Google Play. Every page
says **what** the piece is, **why** it exists, **what feel-expo already did for you**, **what you must do** (accounts,
keys) and **how to check it worked**. Read them in order; each one only assumes the previous ones.

| Step | Page | You will |
|---|---|---|
| 0 | [Concepts](00-concepts.md) | Understand Expo, React Native, EAS and how this project is built |
| 1 | [Run it locally](01-run-locally.md) | Run the app in the browser against the mocks, and the checks CI runs |
| 2 | [Development build](02-development-build.md) | Create your Expo account and get the app on your phone, built in the cloud |
| 3 | [Environments](03-environments.md) | Tell apart the development, preview and production apps, and give each its backend |
| 4 | [Internal distribution](04-internal-distribution.md) | Put the preview app on your testers' phones with a link |
| 5 | [Store accounts](05-store-accounts.md) | Open the Apple and Google developer accounts and create the app in Google Play |
| 6 | [Submit](06-submit.md) | Send production builds to TestFlight and Google Play with EAS Submit |
| 7 | [Store listing](07-store-listing.md) | Write the App Store listing as a file (EAS Metadata), and the Google Play one |
| 8 | [Over-the-air updates](08-updates.md) | Fix the JavaScript of the installed apps without a new build, gradually and with a way back |
| 9 | [Push notifications](09-push.md) | Send notifications to the phone: Firebase, the Apple push key and what your backend sends |
| 10 | [CI/CD](10-ci-cd.md) | Check every pull request, bring every change to the testers and release with a tag, in Expo's cloud |
| 11 | [Observability](11-observability.md) | See the errors and crashes of the phones (Sentry) and how far each version and update reached (Insights) |

Before the first submission, check [store-compliance.md](store-compliance.md): what Apple and Google will review in
this app, worked out from its design.

More steps arrive as the project grows: SDK upgrades.

**With an agent.** Each step has a skill of this project that runs it with you: `feel-expo-eas-build` (steps 2–4),
`feel-expo-eas-submit` (5–7), `feel-expo-eas-update` (8), `feel-expo-eas-push` (9, when the app has push),
`feel-expo-eas-workflows` (10) and `feel-expo-eas-release` (shipping a new version, with step 11). They stop and tell
you when a step needs one of your accounts, and ask before anything that spends your build quota or reaches your
users.

**Rule of this project: native builds always run in the cloud (EAS Build).** You never install Android Studio or
Xcode. Your computer only needs Node {{node}} or later and a browser.
