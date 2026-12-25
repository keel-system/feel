---
name: feel-angular-i18n
description: How this app shows its texts and formats in several languages - texts only from the generated catalogs and src/common/messages.ts, one language per load (localized), formats through formatValue, the language selector in the layout. Use when you write or change any visible text, a layout header, a format of a value, or before adding a translation library.
---

# Languages

The app offers the languages of `i18n.locales` in the spec; its texts are written in `i18n.default` and translated
in `specs/<app>/i18n/<locale>.yaml` (design workspace, `feel i18n extract`). Nothing here needs an i18n library.

## One language per load

`src/common/lib/i18n.ts` (generated) fixes `LOCALE` when the app loads: the stored choice, else the first language
of the browser the app offers, else the default. Every catalog picks its texts once with
`localized({ es: …, en: … })`. `setLocale(locale)` stores the choice and **reloads** the app: texts, formats,
validation messages and `<html lang>` all come out in the new language without subscribing to anything.

## Rules

- **No literal text in a template.** Spec texts come from `../../messages.gen.ts` of the module (titles, labels, empty
  states, toasts) or from the view of the section (`section.fields`, `section.actions.x.label`); texts of shared
  components, from `src/common/messages.ts`. A text the spec does not have goes to a `messages.ts` of the module
  (yours), with one entry per language in `localized`, and you tell the designer: it belongs in the spec.
- **Never edit a catalog** (`messages.gen.ts`, `navigation.gen.ts`, `breadcrumbs.gen.ts`): a wrong or missing
  translation is fixed in `specs/<app>/i18n/<locale>.yaml` and regenerated. `src/common/messages.ts` is yours:
  keep one entry per language with the same keys.
- **Values through `formatValue`** (`src/common/lib/format.ts`) or `<app-formatted-value>`: they use the language, the
  currency (`i18n.currency`) and the time zone (`i18n.timeZone`). Never `toLocaleString()`, `Intl.*` or the `date`/`currency` pipes in a
  view.
- **The language selector**: `<app-locale-select />` (`src/common/components/locale-select/`) goes in the header of
  every layout. The acceptance switches the language with it (by its label, `messages.language`).
- Do not keep the language in a store or in a signal: read `LOCALE` from `i18n.ts`.
