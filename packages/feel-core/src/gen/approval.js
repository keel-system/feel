// La aprobación del plano: `feel approve` guarda en specs/<app>/approval.json (versionado) las decisiones que el
// desarrollador revisó en el visor, y la puerta de `build` (gate.js) las compara con las del diseño de hoy. Se
// guardan las decisiones, no solo su huella: así se puede decir QUÉ cambió, y un cambio aprobado se lee en el diff
// de git.
//
//   none      nunca se aprobó: se avisa y se genera (se está explorando)
//   current   lo aprobado es lo que hay
//   changed   el diseño cambió después de aprobarlo: no se genera sin aprobar de nuevo (o --accept-unapproved)
//   outdated  la aprobación es de otra versión del plano (o ilegible): no se puede comparar; se avisa
//
// Se compara el significado, no el texto: un comentario, el orden de las claves o el `status` no cambian nada.

import fs from 'node:fs';
import path from 'node:path';
import { BLUEPRINT_VERSION } from './blueprint.js';
import { formFields } from './model.js';

export const APPROVAL_FILE = 'approval.json';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const without = (node, ...keys) => Object.fromEntries(Object.entries(node ?? {}).filter(([k]) => !keys.includes(k)));

/** Lo que se aprueba de un plano: sin lo derivado de otra parte (se vería dos veces en un cambio) ni el estado de trabajo. */
export function approvedDecisions(blueprint) {
  const view = {
    app: without(blueprint.spec, 'routing'),
    routing: { ...without(blueprint.spec.routing, 'layout'), ...blueprint.routing },
    modules: blueprint.modules.map((m) => ({ name: m.name, ...without(m.spec, 'module') })),
    layouts: blueprint.layouts.map((l) => ({ id: l.id, regions: l.regions, ...without(l.spec, 'layout', 'status') })),
    services: blueprint.services.map((s) => ({ service: s.service, provisional: s.provisional, operations: s.operations.map((op) => without(op, 'usedBy')) })),
    pages: blueprint.pages.map((p) => ({
      id: p.id,
      path: p.path,
      access: p.access,
      layout: p.layout,
      ...without(p.spec, 'page', 'route', 'status', 'access', 'roles', 'permissions', 'layout'),
      modals: p.modals.map((m) => m.spec),
      sections: p.sections.map((s) => ({
        where: s.where,
        ...without(s.spec, 'id'),
        ...(s.collection ? { contractParams: s.collection } : {}),
        // Lo que exige el contrato y el spec no dice.
        requiredByContract: s.rules.filter((r) => r.required && formFields(s.spec.fields).find((f) => f.name === r.name)?.required !== true).map((r) => r.name)
      }))
    }))
  };
  return JSON.parse(JSON.stringify(view));
}

const KEYS = ['where', 'id', 'ref', 'service', 'name', 'field', 'label'];

/** La clave que identifica los elementos de dos listas (la misma en todos y sin repetir), o null. */
function keyOf(...lists) {
  if (!lists.every((list) => list.every(isObject))) return null;
  return KEYS.find((k) => lists.every((list) => list.every((v) => typeof v[k] === 'string') && new Set(list.map((v) => v[k])).size === list.length)) ?? null;
}

/**
 * Qué cambió entre dos valores: `[{ path: [..], from, to }]`. Los elementos de una lista se casan por su clave, no por
 * su posición; si solo cambia su orden, lo dice con los dos órdenes. Uno nuevo o quitado es un solo cambio.
 */
function changesOf(before, after, at = []) {
  if (Array.isArray(before) && Array.isArray(after)) {
    const key = keyOf(before, after);
    if (key) {
      const a = new Map(before.map((v) => [v[key], v]));
      const b = new Map(after.map((v) => [v[key], v]));
      const out = [];
      for (const [id, v] of a) out.push(...(b.has(id) ? changesOf(v, b.get(id), [...at, id]) : [{ path: [...at, id], from: v, to: undefined }]));
      for (const [id, v] of b) if (!a.has(id)) out.push({ path: [...at, id], from: undefined, to: v });
      const common = (own, other) => [...own.keys()].filter((id) => other.has(id));
      const [was, is] = [common(a, b), common(b, a)];
      if (was.join('\0') !== is.join('\0')) out.push({ path: [...at, 'orden'], from: was, to: is });
      return out;
    }
  } else if (isObject(before) && isObject(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((k) => changesOf(before[k], after[k], [...at, k]));
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path: at, from: before, to: after }];
}

/** Los cambios de un plano aprobado a otro, cada uno en su sitio: `{ page (o null), path, from, to }`. */
export function diffDecisions(before, after) {
  return changesOf(before, after).map((c) => ({ page: c.path[0] === 'pages' && c.path.length > 1 && c.path[1] !== 'orden' ? c.path[1] : null, ...c }));
}

const short = (value) => {
  if (value === undefined) return '—';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
};

/** Un cambio en una línea de texto. */
export function changeText({ path: at, from, to }) {
  const place = at.join(' › ');
  if (from === undefined) return `+ ${place}${isObject(to) ? '' : `: ${short(to)}`}`;
  if (to === undefined) return `- ${place}${isObject(from) ? '' : `: ${short(from)}`}`;
  return `~ ${place}: ${short(from)} → ${short(to)}`;
}

/** El día de quien aprueba, no el de UTC. */
const localDate = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export function writeApproval(appDir, blueprint, { now = new Date() } = {}) {
  const file = path.join(appDir, APPROVAL_FILE);
  const approval = { version: BLUEPRINT_VERSION, approvedAt: localDate(now), decisions: approvedDecisions(blueprint) };
  fs.writeFileSync(file, `${JSON.stringify(approval, null, 2)}\n`);
  return file;
}

/** En qué estado está la aprobación de una app: `{ state, approvedAt, changes }`. */
export function approvalStatus(appDir, blueprint) {
  const file = path.join(appDir, APPROVAL_FILE);
  if (!fs.existsSync(file)) return { state: 'none', approvedAt: null, changes: [] };
  let approval = null;
  try {
    approval = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // ilegible (un conflicto de git sin resolver): no vale como aprobación
  }
  if (approval?.version !== BLUEPRINT_VERSION || !isObject(approval.decisions)) return { state: 'outdated', approvedAt: approval?.approvedAt ?? null, changes: [] };
  const changes = diffDecisions(approval.decisions, approvedDecisions(blueprint));
  return { state: changes.length ? 'changed' : 'current', approvedAt: approval.approvedAt ?? null, changes };
}
