// Cómo se sirve una app Astro construida, para el repartidor de la aceptación (feel-react/scripts/lib/shards.js): su propio
// servidor de Node, con la API en los mocks de esa parte.
import path from 'node:path';

export const serve = (dir, { app, mocks }) => ({
  args: [path.join(dir, 'dist', 'server', 'entry.mjs')],
  env: { PORT: String(app), HOST: 'localhost', API_URL: `http://localhost:${mocks}` }
});
