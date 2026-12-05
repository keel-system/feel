# 9 · Push notifications

**What it is.** A push notification is a message your backend sends to a phone, shown by the system even when the
app is closed. Apple delivers them on iOS (APNs) and Google on Android (Firebase Cloud Messaging, FCM). The
**Expo Push service** sits in front of both: your backend sends one request with an *Expo push token* and Expo
talks to Apple or Google.

**Why this way.** One token format and one API for both platforms, and EAS keeps the Apple and Google credentials,
so your backend never handles them.

## What feel-expo did

Only when the design declares `mobile.push` (in `specs/store/app.feel.yaml`); without it, this app has no push
code and no notification permission.

- `src/notifications/push.gen.ts`: asks for the permission at the moment the design chose (`ask`: when the session
  opens, when the app starts, or when a screen calls `registerForPush()`), gets the Expo push token and sends it to
  the backend with the `register` operation. With `unregister`, signing out removes it first.
- A tap on a notification opens the route in its `data.url` (`"/orders/42"`), with the same guards as a link: a
  signed-out user goes to the login and back.
- `app.config.ts`: the `expo-notifications` plugin (notification icon and color, the iOS push entitlement and the
  Android 13 permission) and the Firebase file for Android (below).

Push needs a **real phone with a native build** (your development build works): not the web, not the iOS simulator.

## What you must do

### Android: Firebase (free)

1. In [console.firebase.google.com](https://console.firebase.google.com) create a project and add **three Android
   apps**, one per variant: `com.example.store.dev`, `com.example.store.preview` and `com.example.store`.
2. Download `google-services.json` (one file holds the three apps) and put it in the root of this project, next to
   `app.config.ts`. **Commit it**: it only has public identifiers, and EAS Build uploads what git tracks.
3. Give EAS the key it sends with: in Firebase, *Project settings → Service accounts → Generate new private key*.
   That JSON **is a secret**: keep it out of the repo. Upload it:

   ```bash
   npx eas-cli@latest credentials --platform android
   # pick the profile (development first) → Google Service Account
   # → Manage your Google Service Account Key for Push Notifications (FCM V1) → upload the JSON
   ```

   Repeat for the profile of each variant you test (`preview`, `production`).
4. Build again: `google-services.json` is native configuration (`npm run build:dev -- --platform android`).

On EAS you can use an EAS file variable named `GOOGLE_SERVICES_JSON` instead of committing the file:
`app.config.ts` reads it first.

### iOS (needs the Apple Developer Program)

The first `eas build` for iOS after adding push asks to create a **push key (APNs)**: answer yes and EAS keeps it.
Later: `npx eas-cli@latest credentials --platform ios`.

### Your backend

1. Store the tokens the `register` operation receives (one user can have several phones).
2. Send with the Expo Push API (`POST https://exp.host/--/api/v2/push/send`) or one of Expo's server SDKs, with the
   route to open in `data.url`:

   ```json
   { "to": "ExponentPushToken[…]", "title": "Your order shipped", "body": "Order 42 is on its way", "data": { "url": "/orders/42" } }
   ```

3. Read the **push receipts** a few minutes later and delete the tokens that come back as `DeviceNotRegistered`.
4. Optional: turn on *Enhanced security for push notifications* in your Expo account and send with an access token.

## Check it worked

1. `npm run mocks` and `npm start`, open the development build on your phone and do what triggers the permission
   (sign in, with `ask: signIn`). Allow it.
2. Metro's terminal prints `[push] token ExponentPushToken[…]` (development only), and the mocks receive the
   `register` call.
3. Paste the token in [expo.dev/notifications](https://expo.dev/notifications), add `{"url": "/"}` as data and
   send. The notification arrives with the app closed, and tapping it opens the app on that route.

If Metro prints `[push] registration failed` on Android, `google-services.json` was missing from that build.
