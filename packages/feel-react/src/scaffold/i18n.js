// Idiomas (D7). Con `i18n` en el app.feel.yaml, `src/common/lib/i18n.ts` (generado) fija el idioma de cada carga:
// el elegido (guardado), si no el primero del navegador que la app ofrece, si no el de por defecto. Todo lo que
// lleva texto lo elige una vez al cargar con `localized({ es: …, en: … })`: los catálogos de cada módulo, la
// navegación, las migas, el título del documento y los textos comunes. Cambiar de idioma lo guarda y recarga la
// app, así que los formatos (`format.ts`) y los mensajes de Zod (schemas de módulo) también salen en él sin
// suscribirse a nada. Los textos de otro idioma salen de specs/<app>/i18n/<locale>.yaml (`model.textsIn`); lo
// que falte, en el idioma por defecto.

import { generated, HEADER } from './render.js';
import { i18nLib, multiLocale, testLocale } from '@feel-system/feel-core/gen/code';
export { I18N_FILE, TEST_LOCALE_FILE, commonMessagesContent, commonTexts, localizedLiteral, multiLocale } from '@feel-system/feel-core/gen/code';
export const LOCALE_SELECT_FILE = 'src/common/components/locale-select/locale-select.tsx';

function localeSelect(model) {
  return generated(
    LOCALE_SELECT_FILE,
    `${HEADER(model.name)}import { useId } from 'react';
import { LOCALE, LOCALES, localeName, setLocale } from '../../lib/i18n';
import { messages } from '../../messages';

/** Chooses the language of the app (i18n.locales). Choosing one reloads the app in it. */
export function LocaleSelect() {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {messages.language}
      </label>
      <select
        id={id}
        className="select select-sm w-auto"
        value={LOCALE}
        onChange={(event) => setLocale(LOCALES.find((locale) => locale === event.target.value) ?? LOCALE)}
      >
        {LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {localeName(locale)}
          </option>
        ))}
      </select>
    </div>
  );
}
`
  );
}

export function i18nFiles(model) {
  if (!model.i18n) return [];
  return [i18nLib(model), ...(multiLocale(model) ? [localeSelect(model), testLocale(model)] : [])];
}
