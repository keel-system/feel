import { setupWorker } from 'msw/browser';
import { handlers } from './mocks.gen';

/** The backend answers from MSW mocks: loaded on demand by the development environment, never in a production build. */
export async function startMocks(): Promise<void> {
  await setupWorker(...handlers).start({ onUnhandledFrame: 'bypass', quiet: true });
}
