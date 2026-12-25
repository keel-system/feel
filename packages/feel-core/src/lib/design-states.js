// Los estados que el diseño dibuja de una sección, como los mide la puerta de fidelidad: los de `reference.states`
// (DSL 0.3) y el diálogo de «salir con cambios» cuando su `unsaved` cita un frame (`unsaved.reference`).

const flat = (fields) => (fields ?? []).flatMap((field) => (field?.widget === 'group' ? flat(field.fields) : field && typeof field === 'object' ? [field] : []));

const labelOf = (field) => field.label ?? field.name;

/**
 * Los pasos que llevan a la pregunta de `unsaved`: un cambio en el formulario y una salida por una navegación de la
 * sección. null si la sección no tiene con qué (el diseño los declara entonces en `unsaved.reference.when`).
 */
export function unsavedSteps(section) {
  const fields = flat(section?.fields).filter((field) => !field.visible && !field.disabled && !field.readonly);
  const text = fields.find((field) => ['input', 'textarea'].includes(field.widget ?? 'input') && !['number', 'date', 'email', 'url', 'tel'].includes(field.type));
  const box = fields.find((field) => ['checkbox', 'toggle'].includes(field.widget));
  const list = fields.find((field) => ['select', 'combobox'].includes(field.widget));
  const change = text ? { fill: labelOf(text), value: 'Sin guardar' } : box ? { check: labelOf(box) } : list ? { fill: labelOf(list) } : null;
  const leave = (section?.actions ?? []).find((action) => action.kind === 'navigate' && action.label && !action.visible && !action.disabled);
  return change && leave ? [change, { press: leave.label }] : null;
}

/** El estado que es la pregunta de `unsaved` (id `unsaved`, lo que abren sus pasos), o null. */
export function unsavedState(section) {
  const reference = section?.unsaved?.reference;
  if (!reference?.figma) return null;
  const when = reference.when ?? unsavedSteps(section);
  return when ? { id: 'unsaved', figma: reference.figma, part: 'popup', when, ...(reference.variants ? { variants: reference.variants } : {}) } : null;
}

/** Todos los estados dibujados de una sección. */
export function drawnStates(section) {
  const unsaved = unsavedState(section);
  return [...(section?.reference?.states ?? []), ...(unsaved ? [unsaved] : [])];
}
