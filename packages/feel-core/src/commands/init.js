import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { CUSTOMIZABLE_PAYLOAD, agentsSourceDir, coreDir, packageVersion, skillsSourceDir } from '../lib/assets.js';
import { copyTree, diffTree } from '../lib/copy.js';
import { HARNESSES, emitHarnessFiles, harnessLabels } from '../lib/harness.js';
import { diffGenerated, writeFiles } from '../lib/write.js';

// npm excluye los dotfiles del tarball: viajan sin punto y se renombran al sembrar.
const RENAMES = { gitignore: '.gitignore', gitattributes: '.gitattributes', 'env.example': '.env.example' };

/**
 * `.env` (secretos locales, ignorado por git): se crea desde `.env.example` solo si no existe y nunca se
 * sobrescribe, ni con --force, porque guarda el FIGMA_TOKEN del diseñador.
 */
function seedEnv(target) {
  const env = path.join(target, '.env');
  const example = path.join(target, '.env.example');
  if (fs.existsSync(env) || !fs.existsSync(example)) return false;
  fs.copyFileSync(example, env);
  return true;
}

/**
 * Skills (y subagentes) del flujo de diseño, proyectados a cada harness desde su fuente
 * neutral, más el alias del archivo de contexto (el texto vive en AGENTS.md).
 */
export function harnessFiles() {
  const skills = fs
    .readdirSync(skillsSourceDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(skillsSourceDir, entry.name));

  const agents = fs.existsSync(agentsSourceDir)
    ? fs
        .readdirSync(agentsSourceDir)
        .filter((name) => name.endsWith('.md'))
        .sort()
        .map((name) => path.join(agentsSourceDir, name))
    : [];

  return emitHarnessFiles({ skills, agents, context: { canonical: 'AGENTS.md' }, extraTokens: { docs: 'docs' } });
}

/** Comprueba sin escribir si el payload del workspace sigue al día con la CLI instalada. */
export function checkPayload() {
  const target = process.cwd();
  const copied = diffTree(coreDir, target, { renames: RENAMES, ignore: CUSTOMIZABLE_PAYLOAD });
  const generated = diffGenerated(harnessFiles(), target, { ignore: CUSTOMIZABLE_PAYLOAD });
  const stale = [...copied.stale, ...generated.stale];
  const missing = [...copied.missing, ...generated.missing];

  if (stale.length === 0 && missing.length === 0) {
    console.log(pc.green(`✔ El payload del workspace está al día con feel-core ${packageVersion()}.`));
    return;
  }
  if (missing.length > 0) {
    console.error(pc.bold(pc.yellow(`${missing.length} archivo(s) del payload no existen en este workspace:`)));
    for (const file of missing) console.error(`  ${pc.yellow('○')} ${file}`);
  }
  if (stale.length > 0) {
    console.error(pc.bold(pc.yellow(`${stale.length} archivo(s) del payload quedaron atrás respecto a feel-core ${packageVersion()}:`)));
    for (const file of stale) console.error(`  ${pc.yellow('~')} ${file}`);
  }
  console.error(pc.dim(`\n  Ponlos al día con \`feel init --force\`.`));
  console.error(pc.dim(`  Se ignoran a propósito los archivos que el workspace puede editar: ${CUSTOMIZABLE_PAYLOAD.join(', ')}.`));
  process.exitCode = 1;
}

export function init({ force = false, check = false } = {}) {
  if (check) {
    checkPayload();
    return;
  }

  const target = process.cwd();
  const tree = copyTree(coreDir, target, { force, renames: RENAMES, preserve: CUSTOMIZABLE_PAYLOAD });
  const projected = writeFiles(harnessFiles(), target, { force, preserve: CUSTOMIZABLE_PAYLOAD });
  const env = seedEnv(target);

  const copied = [...tree.copied, ...projected.copied, ...(env ? ['.env'] : [])];
  const skipped = [...tree.skipped, ...projected.skipped];
  const preserved = [...tree.preserved, ...projected.preserved];

  for (const file of copied) console.log(`  ${pc.green('+')} ${file}`);
  for (const file of skipped) console.log(`  ${pc.yellow('=')} ${file} ${pc.dim('(ya existía, omitido)')}`);
  for (const file of preserved) console.log(`  ${pc.cyan('=')} ${file} ${pc.dim('(es tuyo, no se sobrescribe)')}`);
  console.log();

  const updateHint = pc.dim(
    '  Tras actualizar feel-core, ejecuta `feel init --force` para poner al día schemas, plantillas, docs y skills\n' +
      `  (tus specs/ y contracts/ no se tocan, y ${CUSTOMIZABLE_PAYLOAD.join(', ')} se conservan aunque uses --force).\n` +
      '  `feel init --check` dice, sin escribir, si alguna copia quedó atrás.'
  );

  if (copied.length === 0 && skipped.length > 0) {
    console.log(pc.yellow('El workspace ya estaba inicializado; no se sobrescribió nada (usa --force para sobrescribir).'));
    console.log(updateHint);
    return;
  }

  console.log(pc.bold(pc.green('✔ Workspace feel inicializado.')));
  if (skipped.length > 0) {
    console.log(pc.yellow(`  ${skipped.length} archivo(s) existente(s) se dejaron intactos (usa --force para sobrescribir).`));
    console.log(updateHint);
  }
  console.log(`
Próximos pasos:
  1. ${pc.cyan('feel new mi-app --figma <url-del-archivo>')}   crea specs/mi-app/ (manifiesto + layout principal)
  2. Abre tu agente aquí y ejecuta ${pc.cyan('/feel-design specs/mi-app')}
     ${pc.dim('pásale la URL del archivo de Figma (o la de la sección de un módulo); los contratos de API')}
     ${pc.dim('los pedirá cuando una pantalla los necesite')}
  3. ${pc.cyan('feel needs specs/mi-app')}                    lo que falta en el backend → API-NEEDS.md
  4. ${pc.cyan('feel validate specs/mi-app --ready')}
     ${pc.dim('para ver la jerarquía sobre Figma: pega tu token en FIGMA_TOKEN de .env y usa feel preview --figma')}
  5. ${pc.cyan('feel-react build specs/mi-app')}              genera apps/mi-app-react/ ${pc.dim('(npm i -g @feel-system/feel-react)')}
     ${pc.dim('en Angular, lo mismo con feel-angular build (npm i -g @feel-system/feel-angular)')}

${pc.dim(`Las skills quedaron sembradas para ${harnessLabels()} (${HARNESSES.map((h) => h.tokens.commands).join(', ')}).`)}
La metodología completa está en ${pc.cyan('docs/methodology.md')}.`);
}
