// Las filas de muestra que un navegador tendría guardadas: las usan la puerta de fidelidad y las capturas de la revisión.

import { walkSections } from '../lib/app.js';
import { emptyValue, readState } from './state.js';

/** Una foto de tamaño real: una de un píxel no reparte el ancho de una fila como lo reparte la de un producto. */
const SAMPLE_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='600'%3E%3Crect width='600' height='600' fill='silver'/%3E%3C/svg%3E";

/** Un elemento de muestra de un tipo del estado: textos con cuerpo, para que una fila ocupe lo que ocuparía. */
function sampleOf(type, name = '') {
  if (type.type === 'object') return Object.fromEntries(Object.entries(type.fields).map(([key, field]) => [key, sampleOf(field, key)]));
  if (type.type === 'list') return [sampleOf(type.of, name)];
  if (type.type === 'number') return /price|amount|total|cost|precio|importe|monto/i.test(name) ? 99990 : 1;
  if (type.type === 'boolean') return true;
  // Un nombre lleva varias palabras cortas y los demás textos (un color, una talla), una: una palabra larga ensancha su
  // columna y esconde lo que se monta sobre la de al lado.
  if (/name|title|nombre|titulo/i.test(name)) return 'Polera negra de prueba';
  return /url|image|photo|avatar|src/i.test(name) ? SAMPLE_IMAGE : /id$/i.test(name) ? 'feel-1' : 'Muestra';
}

/**
 * Las listas del estado de cliente que pinta una página (`source`) y que el navegador guarda, con una fila de muestra: el
 * desbordamiento o la captura de un carrito vacío no dicen nada. Es lo que guardan los stores de todos los generadores.
 */
export function storedLists(model, page) {
  const values = new Map();
  walkSections(page.spec, (section) => {
    const read = section.source ? readState(model.state ?? [], page.module, section.source) : null;
    if (!read || read.error || read.type.type !== 'list' || read.state.persist === 'none') return;
    const value = values.get(read.state) ?? emptyValue(read.state.shape);
    let holder = value;
    for (const segment of read.path.slice(0, -1)) holder = holder[segment];
    holder[read.path.at(-1)] = [sampleOf(read.type.of)];
    values.set(read.state, value);
  });
  const stored = [...values].map(([state, value]) => ({ area: state.persist === 'session' ? 'sessionStorage' : 'localStorage', key: `${model.name}.${state.module ? `${state.module}.` : ''}${state.id}`, value: { state: value, version: 0 } }));
  return stored.length ? { stored } : {};
}
