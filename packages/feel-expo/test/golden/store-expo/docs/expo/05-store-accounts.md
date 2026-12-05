# 5 · Store accounts: Apple and Google

**What it is.** To publish you need a developer account in each store, and the app created in each store's console.
EAS builds and uploads; the accounts and the app records are yours.

**Why now.** Both accounts take days to be approved (identity checks). Open them before you need them.

## Apple: Apple Developer Program

| | |
|---|---|
| Cost | 99 USD per year |
| Sign up | [developer.apple.com/programs](https://developer.apple.com/programs/) with your Apple Account (two-factor authentication on) |
| As a person | Your name appears as the seller in the App Store |
| As a company | The company name appears; needs a **D-U-N-S number** (free, can take a couple of weeks) |

After approval you use **App Store Connect** ([appstoreconnect.apple.com](https://appstoreconnect.apple.com)): apps,
TestFlight, listings and review. You do not need to create the app there: the first `npm run submit:ios` creates it
with the id **`com.example.store`** (step 6).

## Google: Google Play Console

| | |
|---|---|
| Cost | 25 USD, once |
| Sign up | [play.google.com/console/signup](https://play.google.com/console/signup), with identity verification |
| Personal accounts | Google requires a **closed test** (a group of testers using the app for some days; the console says how many and how long) before you can publish to everyone |
| Organization accounts | Need a D-U-N-S number; no closed-test requirement |

Then, in Play Console:

1. **Create app**: name **Store**, default language, app or game, free or paid (free cannot become paid later),
   and accept the declarations.
2. **Upload the first build by hand.** Google does not let tools create the app's first release; after this one,
   EAS uploads every build (step 6):

   ```bash
   npm run build:prod -- --platform android
   ```

   Download the `.aab` from the link EAS prints. In Play Console: **Testing → Internal testing → Create new
   release**, upload the `.aab`, save, and add yourself as a tester. Accept **Play App Signing** when asked: Google
   then keeps the final signing key, and the key EAS keeps becomes the *upload key*.

The package name of that first upload, **`com.example.store`**, is final forever. If it is a placeholder (`dev.feel.…`), fix
it first ([store-compliance.md](store-compliance.md)).

## Check it worked

- Apple: you can sign in to App Store Connect and see **Apps** (empty for now) and **Users and Access**.
- Google: the app appears in Play Console with a release in **Internal testing**, and you can install it from the
  testers' link on your Android phone.
