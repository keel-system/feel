// Las unidades de trabajo del agente que compone la interfaz: el shell y cada módulo, en el orden en que se componen.

/** Páginas por agente: un módulo más grande se reparte en tandas consecutivas (el contexto de un agente crece). */
export const MAX_PAGES_PER_UNIT = 6;

/**
 * Unidades de trabajo, en el orden en que se componen: el shell (tema, layouts de la app, common) y cada
 * módulo en el orden de la navegación (después, los que no están en ella). Así cada módulo hereda las
 * variantes que crearon los anteriores.
 */
export function workUnits(model) {
  const names = [...new Set([...model.navigation.map((n) => n.module), ...model.modules.map((m) => m.name)])];
  const units = [{ id: 'shell', module: null, layouts: model.layouts.filter((l) => l.scope === 'app'), pages: [] }];
  for (const module of names.map((name) => model.modules.find((m) => m.name === name)).filter(Boolean)) {
    const layouts = model.layouts.filter((l) => l.scope === module.name);
    const batches = Math.max(1, Math.ceil(module.pages.length / MAX_PAGES_PER_UNIT));
    for (let i = 0; i < batches; i++) {
      units.push({
        id: batches > 1 ? `module ${module.name} (${i + 1}/${batches})` : `module ${module.name}`,
        module: module.name,
        layouts: i === 0 ? layouts : [],
        pages: module.pages.slice(i * MAX_PAGES_PER_UNIT, (i + 1) * MAX_PAGES_PER_UNIT)
      });
    }
  }
  return units;
}
