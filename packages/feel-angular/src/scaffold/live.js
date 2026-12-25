// Datos vivos (D6): common/lib/realtime.ts escucha un flujo SSE y deja viejas las lecturas de una sección, y
// common/lib/optimistic.ts (de feel-core) cambia las filas en caché antes de que responda el servidor.

import { asset } from './render.js';
import { optimisticLibFile as emitOptimistic, REALTIME_FILE, usesOptimistic, usesRealtime } from '@feel-system/feel-core/gen/code';
export { OPTIMISTIC_FILE, REALTIME_FILE } from '@feel-system/feel-core/gen/code';

export const liveFiles = (model) => [
  ...(usesRealtime(model) ? [asset(model, REALTIME_FILE)] : []),
  ...(usesOptimistic(model) ? [emitOptimistic(model, { queryModule: '@tanstack/angular-query' })] : [])
];
