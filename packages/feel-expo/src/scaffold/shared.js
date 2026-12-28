// Lo que feel-expo toma de feel-react (`@feel-system/feel-react/shared`, E1): la capa de API, el store de la sesión,
// el estado declarado, las condiciones, la paginación, los optimistas, la lectura de registros y las imágenes de
// los ejemplos de los contratos. Se emiten con la plataforma nativa
// (almacenamiento de los stores) y con la cabecera de feel-expo.

import {
  HEADER as REACT_HEADER,
  apiFiles,
  conditionsFile,
  mediaFiles,
  optimisticLibFile,
  pagingLibFile,
  rebrand,
  onceLibFile,
  recordLibFile,
  sessionStoreFile,
  stateFiles
} from '@feel-system/feel-react/shared';
import { EXPO_PLATFORM } from './platform.js';

export async function sharedFiles(model) {
  const files = [
    ...(await apiFiles(model)),
    sessionStoreFile(model, { header: REACT_HEADER(model.name), platform: EXPO_PLATFORM }),
    ...stateFiles(model, { platform: EXPO_PLATFORM }),
    conditionsFile(model),
    pagingLibFile(model),
    optimisticLibFile(model),
    onceLibFile(REACT_HEADER(model.name)),
    recordLibFile(REACT_HEADER(model.name)),
    // Las imágenes de los ejemplos de los contratos, en public/: Expo las sirve en la web (aceptación y capturas).
    ...mediaFiles(model, { dir: 'public/feel-media' })
  ].filter(Boolean);
  return rebrand(files, model.name, 'feel-expo');
}
