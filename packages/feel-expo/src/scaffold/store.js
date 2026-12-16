// Lo que piden las tiendas (E7 de PLAN-FEEL-EXPO.md): iconos y splash de partida, la ficha de App Store para EAS
// Metadata (store.config.json) y la lista de cumplimiento que sale del diseño (docs/expo/store-compliance.md).
//
// Los iconos y el splash son semillas: un círculo con los colores del tema, con el tamaño y la forma que piden las
// tiendas, para que el primer build salga. Se cambian por los de Figma y el generador no vuelve a tocarlos. Cada
// variante (development, preview, production) lleva su color, para distinguir en el teléfono las tres instaladas.

import { usesTracking } from '@feel-system/feel-react/shared';
import { circleIcon, hexOf } from '../lib/png.js';
import { placeholderAppId } from '../lib/stack.js';
import { SDK } from '../lib/stack-catalog.js';
import { pageUses } from './pages.js';
import { generated, seed } from './render.js';
import { themeColors } from './theme.js';

export const IMAGES_DIR = 'assets/images';
export const VARIANTS = ['development', 'preview', 'production'];

// El fondo de cada variante y el color de su marca: tokens del tema claro.
const VARIANT_TOKENS = {
  production: ['primary', 'primary-content'],
  preview: ['secondary', 'secondary-content'],
  development: ['neutral', 'neutral-content']
};

const suffix = (variant) => (variant === 'production' ? '' : `-${variant}`);
const image = (name) => `${IMAGES_DIR}/${name}.png`;

/**
 * Iconos y splash del proyecto y los colores que app.config.ts necesita: `{ files, variants, splash }`.
 * `variants[v]`: `{ icon, adaptiveIcon, background }`; `splash`: `{ image, background, dark: { image, background } | null }` (null sin modo oscuro).
 */
export async function brandOf(model) {
  const { light, dark } = await themeColors(model);
  const color = (tokens, name) => tokens[`--color-${name}`];
  const files = [];
  const variants = {};
  for (const variant of VARIANTS) {
    const [bg, mark] = VARIANT_TOKENS[variant].map((name) => color(light, name));
    const icon = image(`icon${suffix(variant)}`);
    const adaptiveIcon = image(`adaptive-icon${suffix(variant)}`);
    // iOS: opaco y sin canal alfa. Android: la capa de delante, transparente; el fondo es un color (la máscara del
    // lanzador recorta el tercio exterior, así que la marca va en el centro).
    files.push(seed(icon, circleIcon({ size: 1024, background: bg, mark, diameter: 0.44 })));
    files.push(seed(adaptiveIcon, circleIcon({ size: 1024, mark, diameter: 0.36 })));
    variants[variant] = { icon, adaptiveIcon, background: hexOf(bg) };
  }
  // Android 13+: el icono temático (el sistema lo tiñe con los colores del fondo de pantalla).
  const monochrome = image('monochrome-icon');
  files.push(seed(monochrome, circleIcon({ size: 1024, mark: '255 255 255', diameter: 0.36 })));
  const splash = {
    image: image('splash-icon'),
    background: hexOf(color(light, 'base-100')),
    dark: dark ? { image: image('splash-icon-dark'), background: hexOf(color(dark, 'base-100')) } : null
  };
  files.push(seed(splash.image, circleIcon({ size: 512, mark: color(light, 'primary'), diameter: 0.9 })));
  if (splash.dark) files.push(seed(splash.dark.image, circleIcon({ size: 512, mark: color(dark, 'primary'), diameter: 0.9 })));
  const favicon = image('favicon');
  files.push(seed(favicon, circleIcon({ size: 48, background: color(light, 'primary'), mark: color(light, 'primary-content'), diameter: 0.5 })));
  return { files, variants, monochrome, splash, favicon };
}

// Los idiomas de App Store Connect (es → es-ES, en → en-US); uno con región va tal cual.
const APPLE_LOCALES = { en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-PT', nl: 'nl-NL', it: 'it', ja: 'ja', ko: 'ko', zh: 'zh-Hans' };
export const appleLocale = (locale) => (locale.includes('-') ? locale : (APPLE_LOCALES[locale] ?? locale));

/** Lo que el diseño deja ver de la app para la revisión y la privacidad. */
export function storeFacts(model, stack) {
  const uses = pageUses(model);
  const operations = [...model.operations.values()];
  return {
    auth: Boolean(model.auth),
    // Apple 5.1.1(v) y Google Play: quien puede crear o tener cuenta debe poder borrarla desde la app.
    deletesAccount: operations.some((op) => op.method === 'DELETE' && /\/(me|account|accounts|profile|users\/me)(\/|$)/.test(op.path)),
    // Campos file: expo-image-picker (fotos, con permiso) y expo-document-picker (selector del sistema, sin permiso).
    files: uses.files,
    tracking: usesTracking(model),
    placeholderId: stack.appId === placeholderAppId(model.name),
    locales: model.i18n ? [model.i18n.default, ...model.i18n.locales.filter((l) => l !== model.i18n.default)] : ['en']
  };
}

/** La ficha de App Store (EAS Metadata): `eas metadata:push` la sube; `eas metadata:pull` trae la de la tienda. */
export function storeConfigFile(model, stack) {
  const facts = storeFacts(model, stack);
  // Solo lo que el diseño sabe, y válido para `eas metadata:lint` (un campo vacío no pasa): el idioma por defecto
  // (los textos de la ficha de otros idiomas no están en el spec).
  // Lo que falta lo pide docs/expo/07-store-listing.md; las URL de ejemplo, store-compliance.md.
  const description = model.app.description?.length >= 10 ? model.app.description : `${model.app.title}. Describe the app for the App Store here.`;
  const config = {
    configVersion: 0,
    apple: {
      // Apple lo pinta como «© <año> <titular>».
      copyright: model.app.title,
      info: {
        [appleLocale(facts.locales[0])]: {
          title: model.app.title.slice(0, 30),
          description,
          supportUrl: 'https://example.com/support',
          privacyPolicyUrl: 'https://example.com/privacy'
        }
      }
      // Sin `review`: exige contacto (nombre, email, teléfono) que el diseño no tiene. Con login, la revisión necesita
      // además una cuenta de prueba: lo dicen 07-store-listing.md y store-compliance.md.
    }
  };
  return seed('store.config.json', `${JSON.stringify(config, null, 2)}\n`);
}

/** La lista de cumplimiento: lo que el diseño pide y lo que falta antes de enviar a revisión. */
export function complianceFile(model, stack, brand) {
  const facts = storeFacts(model, stack);
  const row = (status, item, detail) => `| ${status} | ${item} | ${detail} |`;
  const todo = '⬜ to do';
  const done = '✅ done';
  const block = '⛔ blocking';
  const rows = [
    row(
      facts.placeholderId ? block : done,
      'App id',
      facts.placeholderId
        ? `\`${stack.appId}\` is a placeholder. Set the final one with \`feel-expo build --refresh --app-id com.yourcompany.${model.name}\`: it can never change after the first upload.`
        : `\`${stack.appId}\` (iOS bundle identifier and Android package). It can never change after the first upload.`
    ),
    row(todo, 'Icon and splash', `\`${IMAGES_DIR}/\` has provisional ones (a circle in the theme colors). Replace them with the ones from Figma, same names and sizes: icon 1024×1024 without transparency; adaptive icon and monochrome 1024×1024 with the mark in the center 66%; splash 512×512 transparent.`),
    row(done, 'Encryption (export compliance)', '`usesNonExemptEncryption: false`: the app only uses HTTPS. App Store Connect stops asking. Change it only if you add your own encryption.'),
    row(done, 'iOS privacy manifest', 'The required-reason APIs of React Native and of this project (`ios.privacyManifests` in `app.config.ts`). A library you add may need more: its README says so.'),
    row(
      todo,
      'Privacy answers',
      `App Store Connect → App Privacy, and Play Console → Data safety. What the design shows: ${[
        facts.auth ? 'an account (user id, name, email: linked to the user)' : null,
        facts.files ? 'files the user picks (photos or documents: user content)' : null,
        facts.tracking ? 'usage events (`track` in the design: product interaction, analytics)' : null,
        // Sentry (E10): solo si se configura su DSN, pero la pregunta hay que responderla igual.
        `crash logs and diagnostics if you set \`EXPO_PUBLIC_SENTRY_DSN\` (Sentry: app functionality${facts.auth ? ', linked to the user by id' : ', not linked to the user'})`
      ]
        .filter(Boolean)
        .join('; ') || 'no personal data handled by the app itself'}. Add what your backend and providers collect.`
    ),
    row(
      todo,
      'Privacy policy URL',
      'Both stores require one. Put it in `store.config.json` (`privacyPolicyUrl`, now `https://example.com/privacy`) and in Play Console.'
    ),
    facts.files
      ? row(done, 'Permissions', `Photo library (to pick images), with its text in \`app.config.ts\` (\`expo-image-picker\`). Camera and microphone are not requested. Documents use the system picker: no permission.`)
      : row(done, 'Permissions', 'The design needs none: no permission is requested.'),
    ...(facts.auth
      ? [
          row(
            facts.deletesAccount ? todo : block,
            'Account deletion',
            facts.deletesAccount
              ? 'The design calls an operation that deletes the account: make sure a signed-in user can reach it from inside the app. Google Play also needs a web link to request it.'
              : 'Apple (guideline 5.1.1(v)) and Google Play require that users can delete their account **from inside the app**. The design has sign-in but no deletion: add a page or action that calls the deletion operation of the contract (or declare it with `needs` while the backend builds it). Google Play also needs a web link to request it.'
          ),
          row(
            todo,
            'Demo account for review',
            'Apple and Google reviewers must sign in. Add `review` to `store.config.json` (your contact, `demoUsername`, `demoPassword`, `demoRequired: true`; see [07-store-listing.md](07-store-listing.md)) and the same account in Play Console → App content → App access.'
          )
        ]
      : []),
    row(
      done,
      'Android target API',
      `Expo SDK ${SDK.expo} targets Android API ${SDK.androidTargetSdk}, the level Google Play requires for new apps and updates (\`npm run native:check\` generates \`android/\` if you want to look).`
    ),
    row(todo, 'Store listing', 'Category, age rating questionnaire, screenshots and descriptions: [07-store-listing.md](07-store-listing.md).')
  ];
  return generated(
    'docs/expo/store-compliance.md',
    `# Store compliance checklist of ${model.app.title}

Generated by \`feel-expo\` from the design: \`feel-expo build --refresh\` updates it when the design changes. Every
row is something Apple or Google check in review. **⛔ blocking** rows make a review fail; clear them before your
first submission ([06-submit.md](06-submit.md)).

| Status | Item | What it means for this app |
|---|---|---|
${rows.join('\n')}

${
  brand.splash.dark
    ? `Splash colors: \`${brand.splash.background}\` (light) and \`${brand.splash.dark.background}\` (dark), the \`base-100\` of the theme.`
    : `Splash color: \`${brand.splash.background}\`, the \`base-100\` of the theme (the design has no dark mode).`
}
`
  );
}
