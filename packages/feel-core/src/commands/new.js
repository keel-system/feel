import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import YAML from 'yaml';
import { APP_FILE, requireWorkspace } from '../lib/assets.js';
import { isDesignUrl, parseFigmaUrl } from '../lib/figma.js';
import { assertName, renderTemplate, titleOf, writeNew } from '../lib/scaffold.js';

// La plantilla trae el bloque design comentado; --figma lo sustituye por el real.
const DESIGN_HINT = /^# design:\n(?:#   .*\n)+/m;

export function createApp(name, { title, figma } = {}) {
  const root = requireWorkspace();
  assertName(name, 'El nombre de la app');
  const appDir = path.join(root, 'specs', name);
  if (fs.existsSync(path.join(appDir, APP_FILE))) throw new Error(`Ya existe specs/${name}/${APP_FILE}.`);

  const vars = { APP: name, TITLE: title ?? titleOf(name) };
  let manifest = renderTemplate('app/app.feel.yaml', vars);
  if (figma) {
    const parsed = parseFigmaUrl(figma);
    if (!isDesignUrl(parsed)) throw new Error(`--figma debe ser la URL de diseño del archivo (figma.com/design/…): ${figma}`);
    if (parsed.nodeId) console.log(pc.yellow('  ! --figma de la app es la del archivo: el node-id sobra (cada página guarda el suyo).'));
    manifest = manifest.replace(DESIGN_HINT, YAML.stringify({ design: { figma } }, { lineWidth: 0 }));
  }
  const written = [
    writeNew(path.join(appDir, APP_FILE), manifest),
    writeNew(path.join(appDir, 'layouts', 'main.layout.feel.yaml'), renderTemplate('app/layouts/main.layout.feel.yaml', vars)),
    writeNew(path.join(appDir, 'modules', '.gitkeep'), '')
  ];
  for (const file of written) console.log(`  ${pc.green('+')} ${path.relative(root, file).split(path.sep).join('/')}`);

  console.log(`
${pc.bold(pc.green(`✔ App ${name} creada.`))}

Siguientes pasos:
  ${pc.cyan(`feel add module <módulo> --app ${name}`)}
  ${pc.cyan(`feel add page <módulo>/<página> --figma <url> --app ${name}`)}
  o abre tu agente y ejecuta ${pc.cyan(`/feel-design specs/${name}`)}`);
}
