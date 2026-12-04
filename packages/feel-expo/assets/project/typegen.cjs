// Generates the typed routes of Expo Router (.expo/types/router.d.ts) without starting the dev server, so
// `npm run typecheck` checks every href in CI too. Expo only writes them on `expo start`; this calls the same
// generator of the Expo CLI. It is an internal module: if an SDK upgrade moves it, typecheck goes on without
// typed routes and says so (hrefs are then plain strings) — update this path from the CLI's build folder.
const path = require('node:path');

const MODULE = 'build/src/start/server/type-generation/startTypescriptTypeGeneration.js';

let generate;
try {
  const cli = path.dirname(require.resolve('@expo/cli/package.json', { paths: [path.dirname(require.resolve('expo/package.json'))] }));
  ({ startTypescriptTypeGenerationAsync: generate } = require(path.join(cli, MODULE)));
} catch {
  generate = null;
}

if (!generate) {
  console.warn(`typegen: the Expo CLI no longer has ${MODULE}; typecheck runs without typed routes.`);
} else {
  generate({ projectRoot: process.cwd() }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
