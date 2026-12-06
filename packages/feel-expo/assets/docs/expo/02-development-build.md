# 2 · Development build: the app on your phone, built in the cloud

**What it is.** A development build is your app compiled with Expo's developer tools inside. You install it once;
after that it loads the JavaScript from your computer, so most changes show instantly without building again. You
only build again when something **native** changes: a library with native code, a permission, `app.config.ts`.

**Why in the cloud.** EAS Build compiles Android and iOS on Expo's servers. You need neither Android Studio nor Xcode
(nor a Mac for iOS). This is a rule of this project.

## What you need

| | Android | iOS |
|---|---|---|
| Expo account | Free — [expo.dev/signup](https://expo.dev/signup) | Free |
| Store developer account | Not needed for a development build | **Apple Developer Program (99 USD/year)**: Apple only lets a paid account install builds on a physical iPhone |
| Device | Any Android phone (or an emulator, if you have one) | An iPhone, registered in your Apple account (EAS does it, below) |

The free Expo plan includes a monthly quota of cloud builds in a lower-priority queue; see
[expo.dev/pricing](https://expo.dev/pricing). Start with Android: it needs nothing but the Expo account.

## 1. Sign in to EAS

```bash
eas login     # your Expo account
eas whoami    # checks it
```

EAS CLI is a **requirement, installed globally** (`npm install -g eas-cli`), not a dependency of the project (that
is what Expo recommends). The npm scripts (`build:dev`, `update:preview`…) call `eas`; `npm run doctor` checks it is
there. `eas.json` sets the minimum version the project accepts and the CLI says when a newer one exists: update it
with `npm install -g eas-cli@latest`. The cloud (EAS Build and Workflows) brings its own.

## 2. Create the EAS project

```bash
eas init
```

It creates the project in your Expo account and prints its **project id**. This project's configuration is dynamic
(`app.config.ts`), so EAS cannot write the id itself: copy it, with your account name, into `eas-project.json`:

```json
{ "owner": "your-expo-username", "projectId": "the-id-eas-init-printed" }
```

`app.config.ts` reads that file. Commit it: it is not a secret.

## 3. Build for Android

```bash
npm run build:dev -- --platform android
```

The first time EAS asks to **generate a keystore** (the key that signs the Android app): answer yes. EAS keeps it;
never lose access to your Expo account, because the store version must always be signed with the same key. The
build takes 10–20 minutes; follow it in the link it prints. At the end it shows a QR code and a link: open it on the
phone and install the app (allow installing from that source when Android asks).

## 4. Build for iOS (needs the Apple Developer Program)

```bash
eas device:create   # registers your iPhone: open the link it gives on the iPhone
npm run build:dev -- --platform ios
```

EAS asks for your Apple account and creates the certificate and provisioning profile. Install from the link it
prints, then on the iPhone enable **Settings → Privacy & Security → Developer Mode**.

## 5. Work with it

```bash
npm run mocks          # terminal 1
npm start              # terminal 2: Metro, the server of your JavaScript
```

Open **{{title}} (Dev)** on the phone: it lists the Metro server of your computer (same Wi-Fi), or scan the QR code
from the terminal. Edit a screen and save: the phone updates.

## Check it worked

The app opens on the phone, shows the start screen with the data of the mocks, and a change to a `*-screen.tsx`
appears on the phone when you save. Build again only after a native change (`npx expo install` of a library with
native code, or a change to `app.config.ts`).

## When it does not work

- **The build fails in "Install dependencies" with `npm ci can only install packages when your package.json and
  package-lock.json … are in sync`.** EAS installs with `npm ci`, which is stricter than `npm install`. Rewrite the
  lockfile and commit it: `npm install --package-lock-only`. Check it locally first: `npm ci --dry-run`.
- **The phone does not find Metro.** On Windows, a Wi-Fi marked as **Public** blocks incoming connections: mark it
  Private (Settings → Network & internet → your Wi-Fi) and allow ports 8081 (Metro) and 4318 (mocks) in the firewall,
  from a PowerShell run as administrator:
  `New-NetFirewallRule -DisplayName "Expo" -Direction Inbound -Protocol TCP -LocalPort 8081,4318 -Action Allow -Profile Private`.
  Check from the phone's browser: `http://<your computer's IP>:8081/status` answers `packager-status:running`. Some
  routers isolate devices from each other: then use another network or the phone's hotspot. If the computer has
  more than one network (WSL, VPN), give Metro the right address:
  `$env:REACT_NATIVE_PACKAGER_HOSTNAME="<IP>"; npm start`.
- **`Cannot find native module '…'`.** The JavaScript asks for a library with native code that the installed build
  does not have (it was added after the build). Build again (`npm run build:dev`) and install the new one.
