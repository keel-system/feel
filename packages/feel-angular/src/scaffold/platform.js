// Lo que el código compartido de feel-core (gen/code) no puede saber de Angular: cómo se escribe una ruta, qué es un
// archivo elegido para subir y el dialecto de la lógica de una sección (logic.js).

import { ANGULAR_LOGIC } from './logic.js';

export const ANGULAR = {
  name: 'angular',
  // Las rutas del DSL (/catalog/:id) son las de Angular Router.
  router: { path: (path) => path },
  file: {
    type: 'File',
    from: null,
    schema: (message) => `z.instanceof(File${message ? `, { error: ${message} }` : ''})`
  },
  // Perezoso: logic.js importa de los renderizadores que importan este archivo.
  get logic() {
    return ANGULAR_LOGIC;
  }
};
