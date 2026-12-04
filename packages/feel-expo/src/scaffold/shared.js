// Lo que feel-expo toma de feel-react (`@feel-system/feel-react/shared`, E1): la capa de API, el store de la sesión,
// el estado declarado, las condiciones, la paginación, los optimistas y la lectura de registros. Se emiten con la plataforma nativa
// (almacenamiento de los stores) y con la cabecera de feel-expo.

import {
  HEADER as REACT_HEADER,
  apiFiles,
  conditionsFile,
  optimisticLibFile,
  pagingLibFile,
  rebrand,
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
    recordLibFile(REACT_HEADER(model.name))
  ].filter(Boolean);
  return rebrand(files, model.name, 'feel-expo');
}
