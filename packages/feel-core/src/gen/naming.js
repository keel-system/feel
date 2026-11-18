// Nombres derivados de los identificadores del diseño (kebab-case en inglés) y de los de la
// API (camelCase). Neutral: cada generador decide qué forma usa para archivos, tipos o variables.

/** Palabras de un identificador: product-list, productList, ProductList, product_list → [product, list]. */
export function words(name) {
  return String(name ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

const capitalize = (w) => w.charAt(0).toUpperCase() + w.slice(1);

export const pascalCase = (name) => words(name).map(capitalize).join('');
export const camelCase = (name) => {
  const [first = '', ...rest] = words(name);
  return first + rest.map(capitalize).join('');
};
export const kebabCase = (name) => words(name).join('-');
export const constantCase = (name) => words(name).join('_').toUpperCase();

/** Identificador válido en JS/TS: un nombre que empieza por dígito se prefija con `_`. */
export function safeIdentifier(name) {
  const id = camelCase(name);
  return /^[0-9]/.test(id) ? `_${id}` : id || '_';
}
