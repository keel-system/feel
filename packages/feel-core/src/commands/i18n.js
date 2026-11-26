import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import YAML from 'yaml';
import { requireWorkspace } from '../lib/assets.js';
import { loadApp, resolveAppDir } from '../lib/app.js';
import { readYaml } from '../lib/yaml.js';
import { appTexts, mergeTranslation, translationGaps } from '../gen/texts.js';

/** Anota cada texto sin traducir (null) con su original, para que quien traduce lo tenga al lado. */
function annotate(node, texts) {
  if (!YAML.isMap(node)) return;
  for (const pair of node.items) {
    const source = texts?.[pair.key.value];
    if (YAML.isMap(pair.value)) annotate(pair.value, source);
    else if (YAML.isScalar(pair.value) && pair.value.value === null && typeof source === 'string') {
      pair.value.comment = ` ${source.replace(/\s+/g, ' ')}`;
    }
  }
}

/**
 * `feel i18n extract [app]`: deja specs/<app>/i18n/<locale>.yaml de cada idioma que no es el de por defecto con
 * la forma de los textos del diseño. Lo traducido se conserva, lo nuevo queda vacío (con su original como
 * comentario) y lo que el diseño ya no tiene se quita.
 */
export function extractTranslations(target, { locale = null } = {}) {
  const root = requireWorkspace();
  const appDir = resolveAppDir(root, target, { how: 'feel i18n extract <app>' });
  const app = loadApp(appDir);
  if (app.manifest.error) throw new Error(`${path.relative(root, app.manifest.file)}: ${app.manifest.error}`);
  const i18n = app.manifest.data.i18n;
  if (!i18n?.default) throw new Error(`${app.name} no declara i18n (default y locales) en su app.feel.yaml.`);
  const others = (i18n.locales ?? []).filter((l) => l !== i18n.default);
  if (locale && !others.includes(locale)) {
    throw new Error(`«${locale}» no es uno de los idiomas que traducir de ${app.name}: ${others.join(', ') || 'ninguno'}.`);
  }
  const locales = locale ? [locale] : others;
  if (!locales.length) {
    console.log(pc.yellow(`${app.name} solo ofrece «${i18n.default}», el idioma del spec: no hay nada que traducir.`));
    return;
  }

  const texts = appTexts(app);
  const rel = (file) => path.relative(root, file).split(path.sep).join('/');
  let pending = 0;
  for (const code of locales) {
    const file = path.join(appDir, 'i18n', `${code}.yaml`);
    const existing = fs.existsSync(file) ? readYaml(file) : { data: null };
    if (existing.error) throw new Error(`${rel(file)}: ${existing.error}`);
    const gaps = translationGaps(texts, existing.data);
    const doc = new YAML.Document(mergeTranslation(texts, existing.data));
    annotate(doc.contents, texts);
    doc.commentBefore = ` Textos de ${app.name} en «${code}». Los vacíos están por traducir: su original va al lado.\n Las claves salen del diseño; \`feel i18n extract\` las pone al día.`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, doc.toString({ lineWidth: 0, nullStr: '' }));
    pending += gaps.missing.length;
    const notes = [gaps.missing.length ? `${gaps.missing.length} por traducir` : 'completa', gaps.extra.length ? `${gaps.extra.length} quitadas` : null].filter(Boolean);
    console.log(`  ${pc.green('~')} ${rel(file)} ${pc.dim(`(${notes.join(', ')})`)}`);
  }
  console.log(pending ? pc.yellow(`Quedan ${pending} textos por traducir (OBL-I18N-MISSING hasta entonces).`) : pc.green('✔ Traducciones completas.'));
}
