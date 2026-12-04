// La plataforma Expo de lo que se comparte con feel-react (`platform` de feel-react/shared): dónde se guardan los
// stores persistidos, el router de los hooks de página, qué es un archivo elegido y las piezas de la vista sembrada.

import { EXPO_ROUTER } from './router.js';
import { EXPO_VIEW } from './view.js';

export const STORAGE_FILE = 'src/common/lib/storage.ts';
export const PICKED_FILE_LIB = 'src/common/lib/picked-file.ts';
export const SECTION_TYPES_FILE = 'src/common/sections/section-types.ts';

export const EXPO_PLATFORM = {
  name: 'expo',
  /**
   * En el móvil no hay pestañas: lo que el diseño guarda «en la sesión» vive en memoria hasta cerrar la app; lo
   * «local» sobrevive entre aperturas (MMKV), y el token de la sesión, si se guarda, va cifrado (SecureStore).
   */
  storage(kind, purpose) {
    if (kind !== 'local') return { expression: 'memoryStorage', from: STORAGE_FILE, kept: 'kept in memory until the app closes' };
    return purpose === 'session'
      ? { expression: 'secureStorage', from: STORAGE_FILE, kept: 'kept encrypted on the device (SecureStore) between launches' }
      : { expression: 'appStorage', from: STORAGE_FILE, kept: 'kept on the device (MMKV) between launches' };
  },
  router: EXPO_ROUTER,
  /** Un archivo elegido con el selector del teléfono: su uri, no un File del navegador. */
  file: {
    type: 'PickedFile',
    from: SECTION_TYPES_FILE,
    schema: (message, imports) => `${imports.add(PICKED_FILE_LIB, 'pickedFile')}(${message ?? ''})`
  },
  view: EXPO_VIEW
};
