# 7 · Store listing: what people see before they install

**What it is.** The listing is the page of the app in each store: name, description, screenshots, category, age
rating, privacy answers. Each store reviews it with the app. **EAS Metadata** keeps the App Store listing in a file,
`store.config.json`, versioned with the code.

**Why a file.** The listing changes with the app; in git it is reviewed like code and uploaded with one command. EAS
Metadata only covers the App Store: the Google Play listing is edited in Play Console.

## What feel-expo already did

- `store.config.json` with what the design knows: the title and description of the app in its default language, and
  example support and privacy URLs. It passes `npm run metadata:lint`.
- [store-compliance.md](store-compliance.md): what this design needs for review (privacy, permissions, account
  deletion, demo account), regenerated when the design changes.
- Scripts: `npm run metadata:lint` (checks the file, offline), `metadata:pull` (brings the listing from App Store
  Connect) and `metadata:push` (uploads it).

## What you do: App Store

The app must exist in App Store Connect ([step 6](06-submit.md)). Complete `store.config.json`. A full example:

```json
{
  "configVersion": 0,
  "apple": {
    "copyright": "2026 Your Company",
    "categories": ["SHOPPING"],
    "info": {
      "en-US": {
        "title": "{{title}}",
        "subtitle": "Up to 30 characters",
        "description": "What the app does, for whom, and why it is good.",
        "keywords": ["up to", "100 characters", "in total"],
        "supportUrl": "https://example.com/support",
        "privacyPolicyUrl": "https://example.com/privacy"
      }
    },
    "review": {
      "firstName": "Ada",
      "lastName": "Lovelace",
      "email": "review@example.com",
      "phone": "+34 600 000 000",
      "demoUsername": "reviewer@example.com",
      "demoPassword": "a password that works in production",
      "demoRequired": true,
      "notes": "Anything the reviewer needs to know."
    }
  }
}
```

One `info` entry per language you offer (`es-ES`, `en-US`, …). The age rating questionnaire (`advisory`) has many
required answers: answer it once in App Store Connect (**App Information → Age Rating**) and `npm run metadata:pull`
brings it into the file. The full list of fields: [docs.expo.dev/eas/metadata/schema](https://docs.expo.dev/eas/metadata/schema/).

```bash
npm run metadata:lint    # fix what it reports
npm run metadata:push    # uploads to App Store Connect
```

If you edited the listing on the website, run `npm run metadata:pull` first: it rewrites `store.config.json` with
what App Store Connect has.

Still on the website (EAS Metadata does not upload them):

- **Screenshots**: at least the 6.9" iPhone size (1320 × 2868). Take them from the preview app on a real phone or a
  simulator; `npm run design:screens` captures are for design review, not for the store.
- **App Privacy**: the data the app collects ([store-compliance.md](store-compliance.md) lists what the design shows).
- **Version → Build**: pick the TestFlight build, then **Add for Review** and **Submit**.

## What you do: Google Play

In Play Console, the **Dashboard** lists every task before publishing. The main ones:

| Where | What |
|---|---|
| Grow → **Main store listing** | Short description (80 characters), full description, icon 512 × 512, feature graphic 1024 × 500, 2 to 8 phone screenshots |
| Policy → **App content** | Privacy policy URL, app access (the demo account), ads, content rating questionnaire, target audience, **data safety**, account deletion URL (if the app has accounts) |
| Test and release → **Production** | Countries, then promote a tested release |

## Review

Apple usually answers in one or two days; Google in a few hours to a few days (longer for a new app). A rejection
comes with the guideline it breaks: fix it, build again if the fix is in the app, and resubmit.

## Check it worked

`npm run metadata:lint` prints *Store configuration is valid*, App Store Connect shows your texts after
`metadata:push`, and Play Console's dashboard has no pending task for the listing.
