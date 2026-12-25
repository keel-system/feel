// Idiomas (D7): lo que elige el idioma y los textos es de feel-core (gen/code/i18n.js); aquí, el selector del layout.

import { asset } from './render.js';
import { i18nLib, multiLocale, testLocale } from '@feel-system/feel-core/gen/code';
export { I18N_FILE, commonMessagesContent, localizedLiteral, multiLocale } from '@feel-system/feel-core/gen/code';
export const LOCALE_SELECT_FILE = 'src/common/components/locale-select/locale-select.ts';

export function i18nFiles(model) {
  if (!model.i18n) return [];
  return [i18nLib(model), ...(multiLocale(model) ? [asset(model, LOCALE_SELECT_FILE), testLocale(model)] : [])];
}
