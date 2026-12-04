// Preguntas de stack de feel-expo (PLAN-FEEL-EXPO.md). Hoy cada una tiene una sola opción: se registran en
// feel-stack.json para que una opción nueva se pregunte sola a los proyectos que no la tienen.
//
// El identificador de la app en las tiendas (`appId`) no es una pregunta de opciones: llega con --app-id y se
// guarda en el mismo feel-stack.json (ver appIdOf).

export const STACK_QUESTIONS = [
  { key: 'router', label: 'Router', options: [{ value: 'expo-router', label: 'Expo Router' }], default: 'expo-router' },
  { key: 'serverState', label: 'Estado asíncrono', options: [{ value: 'tanstack-query', label: 'TanStack Query' }], default: 'tanstack-query' },
  { key: 'clientState', label: 'Estado síncrono', options: [{ value: 'zustand', label: 'Zustand + MMKV' }], default: 'zustand' },
  { key: 'forms', label: 'Formularios', options: [{ value: 'react-hook-form-zod', label: 'React Hook Form + Zod' }], default: 'react-hook-form-zod' },
  { key: 'http', label: 'Cliente HTTP', options: [{ value: 'openapi-fetch', label: 'fetch nativo vía openapi-fetch' }], default: 'openapi-fetch' },
  { key: 'styling', label: 'Estilos', options: [{ value: 'nativewind', label: 'NativeWind con los tokens de @feel-system/ui' }], default: 'nativewind' },
  // Requisito de feel-expo: los binarios se compilan en la nube (EAS Build), nunca en la máquina del desarrollador.
  { key: 'nativeBuild', label: 'Builds nativos', options: [{ value: 'eas-cloud', label: 'EAS Build (en la nube)' }], default: 'eas-cloud' }
];

// Identificador inverso (com.empresa.app): letras, dígitos y guion bajo, al menos dos segmentos, cada uno empieza por
// letra. Vale a la vez como bundleIdentifier de iOS y como applicationId de Android.
const APP_ID = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

/** Un appId propuesto mientras no se dé uno: vale para desarrollar, nunca para publicar. */
export const placeholderAppId = (app) => `dev.feel.${app.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'app'}`;

/** El appId del stack: el de --app-id (validado), si no el guardado, si no uno provisional. */
export function appIdOf({ option = null, saved = null, app }) {
  if (option) {
    if (!APP_ID.test(option)) {
      throw new Error(`--app-id ${option}: usa un identificador inverso como com.empresa.${app} (letras, dígitos y _).`);
    }
    return { appId: option, placeholder: false };
  }
  if (saved) return { appId: saved, placeholder: saved === placeholderAppId(app) };
  return { appId: placeholderAppId(app), placeholder: true };
}
