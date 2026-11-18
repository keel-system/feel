import fs from 'node:fs';
import YAML from 'yaml';

/**
 * Lee un YAML del diseño. Nunca lanza: un archivo ilegible es un error de validación más,
 * y el resto del diseño se sigue validando.
 */
export function readYaml(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return { data: null, error: `no se puede leer: ${error.message}` };
  }
  const doc = YAML.parseDocument(text, { prettyErrors: true });
  if (doc.errors.length > 0) {
    return { data: null, error: doc.errors.map((e) => e.message.split('\n')[0]).join('; ') };
  }
  const data = doc.toJS();
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { data: null, error: 'el documento debe ser un mapa YAML' };
  }
  return { data, error: null };
}

/** Lee un YAML como Document para editarlo conservando comentarios y orden. */
export function readDocument(file) {
  return YAML.parseDocument(fs.readFileSync(file, 'utf8'));
}

export function writeDocument(file, doc) {
  fs.writeFileSync(file, doc.toString({ lineWidth: 0 }));
}
