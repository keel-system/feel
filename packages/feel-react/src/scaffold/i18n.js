// Idiomas (D7). Con `i18n` en el app.feel.yaml, `src/common/lib/i18n.ts` (generado) fija el idioma de cada carga:
// el elegido (guardado), si no el primero del navegador que la app ofrece, si no el de por defecto. Todo lo que
// lleva texto lo elige una vez al cargar con `localized({ es: …, en: … })`: los catálogos de cada módulo, la
// navegación, las migas, el título del documento y los textos comunes. Cambiar de idioma lo guarda y recarga la
// app, así que los formatos (`format.ts`) y los mensajes de Zod (schemas de módulo) también salen en él sin
// suscribirse a nada. Los textos de otro idioma salen de specs/<app>/i18n/<locale>.yaml (`model.textsIn`); lo
// que falte, en el idioma por defecto.

import { HEADER, generated, literal, str } from './render.js';

export const I18N_FILE = 'src/common/lib/i18n.ts';
export const LOCALE_SELECT_FILE = 'src/common/components/locale-select/locale-select.tsx';
/** Setup de Vitest que fija el idioma por defecto antes de cargar nada (jsdom dice en-US). */
export const TEST_LOCALE_FILE = 'src/test/locale.ts';

/** ¿Ofrece la app más de un idioma? Entonces hay selector, recarga y catálogos por idioma. */
export const multiLocale = (model) => (model.i18n?.locales.length ?? 0) > 1;

/**
 * Un valor con textos en el idioma de la carga: `build(texts)` recibe el árbol de textos (gen/texts.js) de un idioma
 * y devuelve el valor. Con un solo idioma, el literal de siempre; con varios, `localized({ es: …, en: … })`.
 */
export function localizedLiteral(model, build, indent = '') {
  if (!multiLocale(model)) return literal(build(model.texts), indent);
  const inner = `${indent}  `;
  const entries = model.i18n.locales.map((locale) => `${inner}${/^[a-z]+$/.test(locale) ? locale : str(locale)}: ${literal(build(model.textsIn(locale)), inner)},`);
  return `localized({\n${entries.join('\n')}\n${indent}})`;
}

// Textos de los componentes compartidos (common/messages.ts), por idioma. Es del agente: se siembra con los de
// cada idioma que se conocen; otro idioma sale en inglés con un TODO(feel).
const COMMON_TEXTS = {
  en: {
    loading: 'Loading…',
    error: 'Something went wrong.',
    retry: 'Retry',
    notFound: 'Page not found',
    signOut: 'Sign out',
    empty: 'Nothing here yet.',
    actions: 'Actions',
    close: 'Close',
    cancel: 'Cancel',
    confirm: 'Confirm',
    confirmTitle: 'Are you sure?',
    pagination: 'Pagination',
    previous: 'Previous',
    next: 'Next',
    search: 'Search',
    required: 'Required',
    invalid: 'Invalid value',
    mismatch: 'The values do not match',
    add: 'Add',
    remove: 'Remove',
    until: 'to',
    noOptions: 'No matches',
    unsaved: 'You have changes that were not saved. Leave anyway?',
    tooLarge: 'The file is too large',
    uploadFailed: 'The file could not be uploaded',
    loadMore: 'Load more',
    selectRow: 'Select',
    selectAll: 'Select all',
    selected: 'selected',
    clearSelection: 'Clear selection',
    columns: 'Columns',
    breadcrumbs: 'Breadcrumbs',
    language: 'Language',
    forbidden: 'You are not allowed to do that.',
    offline: 'You are offline. Changes will fail until the connection comes back.'
  },
  es: {
    loading: 'Cargando…',
    error: 'Algo ha fallado.',
    retry: 'Reintentar',
    notFound: 'Página no encontrada',
    signOut: 'Cerrar sesión',
    empty: 'Aún no hay nada.',
    actions: 'Acciones',
    close: 'Cerrar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    confirmTitle: '¿Seguro?',
    pagination: 'Paginación',
    previous: 'Anterior',
    next: 'Siguiente',
    search: 'Buscar',
    required: 'Obligatorio',
    invalid: 'Valor no válido',
    mismatch: 'Los valores no coinciden',
    add: 'Añadir',
    remove: 'Quitar',
    until: 'hasta',
    noOptions: 'Sin resultados',
    unsaved: 'Hay cambios sin guardar. ¿Salir de todos modos?',
    tooLarge: 'El archivo es demasiado grande',
    uploadFailed: 'No se pudo subir el archivo',
    loadMore: 'Cargar más',
    selectRow: 'Seleccionar',
    selectAll: 'Seleccionar todo',
    selected: 'seleccionados',
    clearSelection: 'Quitar la selección',
    columns: 'Columnas',
    breadcrumbs: 'Migas de pan',
    language: 'Idioma',
    forbidden: 'No tienes permiso para hacer eso.',
    offline: 'Sin conexión. Los cambios fallarán hasta que vuelva.'
  },
  fr: {
    loading: 'Chargement…',
    error: 'Une erreur est survenue.',
    retry: 'Réessayer',
    notFound: 'Page introuvable',
    signOut: 'Se déconnecter',
    empty: 'Rien pour le moment.',
    actions: 'Actions',
    close: 'Fermer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    confirmTitle: 'Êtes-vous sûr ?',
    pagination: 'Pagination',
    previous: 'Précédent',
    next: 'Suivant',
    search: 'Rechercher',
    required: 'Obligatoire',
    invalid: 'Valeur non valide',
    mismatch: 'Les valeurs ne correspondent pas',
    add: 'Ajouter',
    remove: 'Retirer',
    until: 'au',
    noOptions: 'Aucun résultat',
    unsaved: 'Des modifications ne sont pas enregistrées. Quitter quand même ?',
    tooLarge: 'Le fichier est trop volumineux',
    uploadFailed: "Le fichier n'a pas pu être envoyé",
    loadMore: 'Charger plus',
    selectRow: 'Sélectionner',
    selectAll: 'Tout sélectionner',
    selected: 'sélectionnés',
    clearSelection: 'Effacer la sélection',
    columns: 'Colonnes',
    breadcrumbs: "Fil d'Ariane",
    language: 'Langue',
    forbidden: "Vous n'avez pas l'autorisation de faire cela.",
    offline: 'Hors ligne. Les modifications échoueront tant que la connexion ne sera pas revenue.'
  },
  de: {
    loading: 'Wird geladen…',
    error: 'Etwas ist schiefgelaufen.',
    retry: 'Erneut versuchen',
    notFound: 'Seite nicht gefunden',
    signOut: 'Abmelden',
    empty: 'Noch nichts vorhanden.',
    actions: 'Aktionen',
    close: 'Schließen',
    cancel: 'Abbrechen',
    confirm: 'Bestätigen',
    confirmTitle: 'Sind Sie sicher?',
    pagination: 'Seitennavigation',
    previous: 'Zurück',
    next: 'Weiter',
    search: 'Suchen',
    required: 'Pflichtfeld',
    invalid: 'Ungültiger Wert',
    mismatch: 'Die Werte stimmen nicht überein',
    add: 'Hinzufügen',
    remove: 'Entfernen',
    until: 'bis',
    noOptions: 'Keine Treffer',
    unsaved: 'Es gibt ungespeicherte Änderungen. Trotzdem verlassen?',
    tooLarge: 'Die Datei ist zu groß',
    uploadFailed: 'Die Datei konnte nicht hochgeladen werden',
    loadMore: 'Mehr laden',
    selectRow: 'Auswählen',
    selectAll: 'Alle auswählen',
    selected: 'ausgewählt',
    clearSelection: 'Auswahl aufheben',
    columns: 'Spalten',
    breadcrumbs: 'Brotkrumen',
    language: 'Sprache',
    forbidden: 'Dazu sind Sie nicht berechtigt.',
    offline: 'Keine Verbindung. Änderungen schlagen fehl, bis sie zurück ist.'
  },
  pt: {
    loading: 'Carregando…',
    error: 'Algo deu errado.',
    retry: 'Tentar novamente',
    notFound: 'Página não encontrada',
    signOut: 'Sair',
    empty: 'Nada por aqui ainda.',
    actions: 'Ações',
    close: 'Fechar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    confirmTitle: 'Tem certeza?',
    pagination: 'Paginação',
    previous: 'Anterior',
    next: 'Próximo',
    search: 'Pesquisar',
    required: 'Obrigatório',
    invalid: 'Valor inválido',
    mismatch: 'Os valores não coincidem',
    add: 'Adicionar',
    remove: 'Remover',
    until: 'até',
    noOptions: 'Nenhum resultado',
    unsaved: 'Há alterações não salvas. Sair mesmo assim?',
    tooLarge: 'O arquivo é grande demais',
    uploadFailed: 'Não foi possível enviar o arquivo',
    loadMore: 'Carregar mais',
    selectRow: 'Selecionar',
    selectAll: 'Selecionar tudo',
    selected: 'selecionados',
    clearSelection: 'Limpar seleção',
    columns: 'Colunas',
    breadcrumbs: 'Trilha de navegação',
    language: 'Idioma',
    forbidden: 'Você não tem permissão para fazer isso.',
    offline: 'Sem conexão. As alterações vão falhar até ela voltar.'
  },
  it: {
    loading: 'Caricamento…',
    error: 'Qualcosa è andato storto.',
    retry: 'Riprova',
    notFound: 'Pagina non trovata',
    signOut: 'Esci',
    empty: 'Ancora niente qui.',
    actions: 'Azioni',
    close: 'Chiudi',
    cancel: 'Annulla',
    confirm: 'Conferma',
    confirmTitle: 'Sei sicuro?',
    pagination: 'Paginazione',
    previous: 'Precedente',
    next: 'Successivo',
    search: 'Cerca',
    required: 'Obbligatorio',
    invalid: 'Valore non valido',
    mismatch: 'I valori non coincidono',
    add: 'Aggiungi',
    remove: 'Rimuovi',
    until: 'a',
    noOptions: 'Nessun risultato',
    unsaved: 'Ci sono modifiche non salvate. Uscire comunque?',
    tooLarge: 'Il file è troppo grande',
    uploadFailed: 'Impossibile caricare il file',
    loadMore: 'Carica altro',
    selectRow: 'Seleziona',
    selectAll: 'Seleziona tutto',
    selected: 'selezionati',
    clearSelection: 'Annulla selezione',
    columns: 'Colonne',
    breadcrumbs: 'Percorso',
    language: 'Lingua',
    forbidden: 'Non hai il permesso di farlo.',
    offline: 'Sei offline. Le modifiche non andranno a buon fine finché la connessione non torna.'
  }
};

/** Los textos comunes de un idioma ('pt-BR' usa los de 'pt'), o null si no se conocen. */
const commonTextsOf = (locale) => COMMON_TEXTS[locale] ?? COMMON_TEXTS[locale.split('-')[0]] ?? null;

/** Los textos comunes como objeto literal (sin `language` si la app no ofrece varios idiomas). */
function commonLiteral(texts, indent, { language }) {
  const lines = Object.entries(texts)
    .filter(([key]) => language || key !== 'language')
    .map(([key, value]) => `${indent}  ${key}: ${str(value)},`);
  return `{\n${lines.join('\n')}\n${indent}}`;
}

/**
 * Los textos comunes en el idioma por defecto de la app (en inglés sin i18n), como objeto: los que ve quien prueba la
 * app desde fuera (los flujos de Maestro de feel-expo). `extra`: como en `commonMessagesContent`.
 */
export function commonTexts(model, { extra = {} } = {}) {
  const locale = model.i18n?.default ?? 'en';
  const known = model.i18n ? commonTextsOf(locale) : null;
  const own = model.i18n ? (extra[locale] ?? extra[locale.split('-')[0]] ?? {}) : {};
  return { ...COMMON_TEXTS.en, ...(extra.en ?? {}), ...(known ?? {}), ...own };
}

/**
 * common/messages.ts (sembrado): los textos de los componentes compartidos, en el idioma de la app o en todos.
 * `extra`: textos propios de otro generador, por idioma (`{ en: {...}, es: {...} }`); los de `en` valen para el resto.
 */
export function commonMessagesContent(model, { extra = {} } = {}) {
  const textsOf = (locale) => {
    const base = commonTextsOf(locale);
    return base && { ...base, ...(extra.en ?? {}), ...(extra[locale] ?? extra[locale.split('-')[0]] ?? {}) };
  };
  const english = { ...COMMON_TEXTS.en, ...(extra.en ?? {}) };
  if (!model.i18n) {
    return `/** Texts shared by every module. Translate them to the language of the app. */
export const messages = ${commonLiteral(english, '', { language: false })} as const;
`;
  }
  const language = multiLocale(model);
  const known = (locale) => textsOf(locale) !== null;
  const todo = model.i18n.locales.filter((l) => !known(l));
  const note = todo.length ? `\n// TODO(feel): translate the texts of ${todo.map((l) => `"${l}"`).join(', ')}: they are in English.` : '';
  if (!language) {
    const locale = model.i18n.default;
    return `/** Texts shared by every module, in the language of the app (${locale}). */${note}
export const messages = ${commonLiteral(textsOf(locale) ?? english, '', { language })} as const;
`;
  }
  const entries = model.i18n.locales.map((locale) => `  ${/^[a-z]+$/.test(locale) ? locale : str(locale)}: ${commonLiteral(textsOf(locale) ?? english, '  ', { language })},`);
  return `import { localized } from './lib/i18n';

/** Texts shared by every module, in each language of the app (i18n.locales). */${note}
export const messages = localized({
${entries.join('\n')}
});
`;
}

function i18nLib(model) {
  const { locales, currency, timeZone } = model.i18n;
  return generated(
    I18N_FILE,
    `${HEADER(model.name)}/** The languages of the app (i18n.locales): the texts of the spec are in the first one. */
export const LOCALES = [${locales.map(str).join(', ')}] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = ${str(locales[0])};

/** Currency of the values with format: currency (i18n.currency). */
export const CURRENCY = ${str(currency ?? 'USD')};
/** Time zone of the formatted dates (i18n.timeZone); undefined: the one of the browser. */
export const TIME_ZONE: string | undefined = ${timeZone ? str(timeZone) : 'undefined'};

const STORAGE_KEY = ${str(`${model.name}.locale`)};

const isLocale = (value: unknown): value is Locale => LOCALES.some((locale) => locale === value);

/** The chosen language (stored), else the first of the browser's the app offers, else the default. */
function initialLocale(): Locale {
  // Outside a browser (the acceptance adapter reads the texts in Node): the default.
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // Storage blocked: the browser decides.
  }
  for (const tag of navigator.languages) {
    const match = LOCALES.find((locale) => locale === tag) ?? LOCALES.find((locale) => locale === tag.split('-')[0]);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/** The language of this load: every text and format is read in it once. setLocale() reloads the app. */
export const LOCALE: Locale = initialLocale();

if (typeof document !== 'undefined') document.documentElement.lang = LOCALE;

/** The value of the current language among those of every language: localized({ es: …, en: … }). */
export function localized<T>(values: Readonly<Record<Locale, T>>): T {
  return values[LOCALE];
}

/** Switches the language: it is remembered and the app reloads in it (texts, formats, validation messages). */
export function setLocale(locale: Locale): void {
  if (locale === LOCALE) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    return;
  }
  window.location.reload();
}

/** The name of a language in that language: 'es' → 'español'. */
export const localeName = (locale: Locale): string => new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
`
  );
}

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

/** Vitest: jsdom dice en-US; el idioma por defecto se guarda antes de que se cargue ningún texto. */
function testLocale(model) {
  return generated(
    TEST_LOCALE_FILE,
    `${HEADER(model.name)}// Runs before any other setup: the texts are read once, in the language stored here (the default).
localStorage.setItem(${str(`${model.name}.locale`)}, ${str(model.i18n.default)});
`
  );
}

export function i18nFiles(model) {
  if (!model.i18n) return [];
  return [i18nLib(model), ...(multiLocale(model) ? [localeSelect(model), testLocale(model)] : [])];
}
