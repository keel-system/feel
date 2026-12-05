// Todo lo que `feel-expo build` escribe, como `[{ path, content, owner }]`. Puro salvo leer los tokens de los temas
// de @feel-system/ui, así que check y build ven lo mismo.

import { stackFileContent } from '@feel-system/feel-core/gen';
import { acceptFiles } from './accept.js';
import { agentFiles } from './agent.js';
import { appFiles } from './app.js';
import { commonFiles } from './common.js';
import { docsFiles } from './docs.js';
import { maestroFiles } from './maestro.js';
import { navigationFiles } from './navigation.js';
import { projectFiles } from './project.js';
import { pushFiles } from './push.js';
import { generated } from './render.js';
import { pageFiles } from './pages.js';
import { routeFiles } from './routes.js';
import { routerFiles } from './router.js';
import { sharedFiles } from './shared.js';
import { brandOf, complianceFile, storeConfigFile } from './store.js';
import { themeFiles } from './theme.js';
import { testFiles } from './tests.js';
import { workflowFiles } from './workflows.js';

export async function scaffoldApp(model, { stack }) {
  const brand = await brandOf(model);
  return [
    ...projectFiles(model, stack, brand),
    ...brand.files,
    storeConfigFile(model, stack),
    complianceFile(model, stack, brand),
    ...(await themeFiles(model)),
    ...appFiles(model),
    ...commonFiles(model),
    ...(await sharedFiles(model)),
    ...routeFiles(model),
    ...navigationFiles(model),
    ...routerFiles(model),
    ...pageFiles(model),
    ...pushFiles(model),
    ...testFiles(model),
    ...acceptFiles(model),
    ...maestroFiles(model, stack),
    ...workflowFiles(),
    ...docsFiles(model, stack),
    ...agentFiles(model),
    generated('feel-stack.json', stackFileContent(stack))
  ];
}
