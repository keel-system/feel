import type { Environment } from './environment.model';

/** Development and tests: the API answers from the MSW mocks. Set startMocks to null to use a backend. */
export const environment: Environment = {
  apiBaseUrl: '/api',
  features: null,
  startMocks: () => import('../app/start-mocks').then(({ startMocks }) => startMocks()),
};
