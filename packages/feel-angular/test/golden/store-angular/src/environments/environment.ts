import type { Environment } from './environment.model';

/** Production: the real backend, on the origin of the app unless you say otherwise. */
export const environment: Environment = {
  apiBaseUrl: '/api',
  features: null,
  startMocks: null,
};
