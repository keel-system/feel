// El movimiento de la app (D19): qué se anima, declarado como intención en el diseño (`motion`), nunca como CSS ni
// milisegundos. Es diseño, no framework: lo leen igual la validación, `feel describe`, el visor y los generadores.
//
//   app      { level, navigation }  cuánto se mueve la app y cómo entra una página al navegar
//   página   { enter }              esta página entra de otra forma que las demás
//   sección  { enter }              la sección entra cuando aparece (su condición se cumple, su pestaña se abre)
//   sección  { shared }             la sección sigue en la página siguiente: la que lleve el mismo nombre en otra página
//
// Todo lleva su `why`: la función que cumple. Sin declarar, o con `level: none`, no se genera nada: solo queda el
// movimiento que ya trae cada componente de la librería.

import { walkSections } from '../lib/app.js';
import { childRoutes } from './model.js';

export const MOTION_LEVELS = Object.freeze(['none', 'subtle', 'expressive']);
export const MOTION_EFFECTS = Object.freeze(['none', 'fade', 'slide']);

/**
 * Las duraciones (ms) y la distancia (rem) de cada nivel: entrar dura más que salir y nada llega a 500 ms, el límite
 * a partir del que una transición se percibe como espera.
 */
export const MOTION_TIMING = Object.freeze({
  subtle: Object.freeze({ enter: 200, exit: 100, shared: 250, distance: 0.5 }),
  expressive: Object.freeze({ enter: 300, exit: 150, shared: 350, distance: 1.5 })
});

/** Cómo entra una página si nadie lo dice. */
export const NAVIGATION_EFFECT = { subtle: 'fade', expressive: 'slide' };

/** Una sección aparece después que su página: tiene una condición o una flag, o vive en una pestaña. */
const appearsLater = (section, where) => section.visible !== undefined || /\.tabs\./.test(where);

/** Las secciones de una página con `motion`: `{ id, where, enter, shared, why, later, modal }`. */
export function motionSections(spec) {
  const out = [];
  walkSections(spec, (section, where) => {
    if (!section.motion) return;
    const { enter, shared, why } = section.motion;
    out.push({
      id: section.id,
      where,
      enter: enter && enter !== 'none' ? enter : null,
      shared: shared ?? null,
      why: why ?? null,
      later: appearsLater(section, where),
      modal: /^modals\./.test(where)
    });
  });
  return out;
}

/**
 * El movimiento resuelto de un modelo de `buildAppModel`, o null si la app no se mueve:
 * `{ level, why, timing, navigation, outlets, pages, sections }`. `pages` trae todas, con cómo entran (`null`: sin
 * animar), quién lo decide y sus direcciones (la suya y las de sus subrutas, que no son otra página).
 */
export function motionOf(model) {
  const motion = model.motion;
  if (!motion || !MOTION_TIMING[motion.level]) return null;
  const navigation = motion.navigation ?? NAVIGATION_EFFECT[motion.level];
  const effect = (value) => (value === 'none' ? null : value);
  return {
    level: motion.level,
    why: motion.why ?? null,
    timing: MOTION_TIMING[motion.level],
    navigation: effect(navigation),
    outlets: model.layouts.flatMap((l) => {
      const outlet = l.regions.find((r) => r.type === 'outlet');
      return outlet ? [{ layout: `${l.scope}/${l.name}`, region: outlet.id }] : [];
    }),
    pages: model.pages.map((page) => ({
      id: page.id,
      path: page.path,
      children: childRoutes(page).map((child) => child.path),
      enter: effect(page.spec.motion?.enter ?? navigation),
      source: page.spec.motion?.enter ? 'page' : 'app',
      why: page.spec.motion?.why ?? null
    })),
    sections: model.pages.flatMap((page) =>
      motionSections(page.spec)
        .filter((s) => (s.enter || s.shared) && !s.modal)
        .map((s) => ({ page: page.id, ...s }))
    )
  };
}

/** Más secciones que entran animadas en una página y ninguna destaca. */
export const MAX_ENTERING = 2;

/**
 * Lo que está mal o sobra en el movimiento declarado, sobre los specs: `[{ level: error|warning, id, page, message }]`
 * (`page: null`, en la app). `pages`: `[{ id, spec }]`.
 */
export function motionProblems(manifestMotion, pages) {
  const problems = [];
  const say = (level, id, page, message) => problems.push({ level, id, page, message });
  const active = Boolean(manifestMotion && MOTION_TIMING[manifestMotion.level]);
  const bySection = new Map(); // id de sección → [{ page, key }] de todas las secciones de la app con ese id
  const byShared = new Map(); // nombre → páginas

  if (active && !manifestMotion.why) say('warning', 'CHK-MOTION-WHY', null, 'motion: sin why; di qué función cumple el movimiento en esta app');

  for (const { id: page, spec } of pages) {
    const sections = motionSections(spec);
    walkSections(spec, (section) => {
      const enter = section.motion?.enter && section.motion.enter !== 'none' ? section.motion.enter : '';
      const list = bySection.get(section.id) ?? bySection.set(section.id, []).get(section.id);
      list.push({ page, key: `${enter}|${section.motion?.shared ?? ''}` });
    });
    if (!spec.motion && !sections.length) continue;
    if (!active) {
      say('warning', 'CHK-MOTION-OFF', page, 'declara motion, pero la app no se mueve (sin motion en app.feel.yaml, o con level: none): no tiene efecto');
      continue;
    }
    if (spec.motion && !spec.motion.why) say('warning', 'CHK-MOTION-WHY', page, 'motion: sin why; di por qué esta página entra distinta');
    const names = new Map();
    for (const s of sections) {
      const at = `${s.where}.motion`;
      if (s.modal) {
        say('warning', 'CHK-MOTION-EXCESS', page, `${at}: está en un modal, que ya se anima al abrirse: no tiene efecto; quítalo`);
        continue;
      }
      if ((s.enter || s.shared) && !s.why) say('warning', 'CHK-MOTION-WHY', page, `${at}: sin why; si no cumple una función, no se anima`);
      if (s.enter && !s.later) say('warning', 'CHK-MOTION-EXCESS', page, `${at}.enter: la sección está desde que se abre la página, que ya tiene su transición: se animaría dos veces. Vale en una sección con visible o dentro de una pestaña`);
      if (s.enter && s.shared) say('warning', 'CHK-MOTION-EXCESS', page, `${at}: enter y shared a la vez: una sección que continúa no entra; deja uno`);
      if (s.shared) {
        if (names.has(s.shared)) say('error', 'CHK-MOTION-SHARED', page, `${at}.shared: «${s.shared}» ya lo lleva ${names.get(s.shared)} en esta página: dos elementos con el mismo nombre anulan la transición entera`);
        names.set(s.shared, s.where);
      }
    }
    for (const name of names.keys()) byShared.set(name, [...(byShared.get(name) ?? []), page]);
    const entering = sections.filter((s) => s.enter && !s.modal && !/\.tabs\./.test(s.where));
    if (entering.length > MAX_ENTERING) say('warning', 'CHK-MOTION-EXCESS', page, `${entering.length} secciones entran animadas (${entering.map((s) => s.id).join(', ')}): como mucho ${MAX_ENTERING}, o ninguna destaca`);
  }

  if (!active) return problems;
  for (const [name, where] of byShared) {
    if (where.length < 2) say('warning', 'CHK-MOTION-SHARED', where[0], `motion.shared: «${name}» solo está en esta página: une una sección con la de otra página que lleve el mismo nombre`);
  }
  // El movimiento de una sección se aplica por su ancla, que es su id: dos páginas con el mismo id tienen que coincidir.
  for (const [id, uses] of bySection) {
    if (!uses.some((u) => u.key !== '|') || new Set(uses.map((u) => u.key)).size === 1) continue;
    const moved = uses.find((u) => u.key !== '|');
    const other = uses.find((u) => u.key !== moved.key);
    say('error', 'CHK-MOTION-ID', moved.page, `la sección «${id}» declara motion y ${other.page === moved.page ? 'otra de esta página' : other.page} tiene una sección con el mismo id y otro movimiento: cambia el id de una (el movimiento se aplica por el id de la sección)`);
  }
  return problems;
}

/**
 * Una navegación que la aceptación puede hacer para ver el movimiento: de una página pública sin parámetros a otra, por
 * el menú del layout que comparten. `{ from, to, label, enter }` o null si el diseño no da ninguna.
 */
export function motionJourney(model) {
  const motion = motionOf(model);
  if (!motion) return null;
  const open = (page) => page && page.access === 'public' && !page.routeParams.length && !page.roles.length && !page.permissions.length && !page.spec.feature;
  const layoutOf = (page) => page.layout && model.layouts.find((l) => l.scope === page.layout.scope && l.name === page.layout.name);
  for (const entry of model.navigation) {
    const to = model.page(entry.page);
    const enter = motion.pages.find((p) => p.id === entry.page)?.enter;
    if (!enter || !open(to)) continue;
    const layout = layoutOf(to);
    if (!layout?.regions.some((r) => r.source === 'navigation')) continue;
    const from = model.pages.find((page) => page.id !== to.id && open(page) && layoutOf(page) === layout);
    if (from) return { from: from.path, to: to.path, label: entry.label, enter };
  }
  return null;
}
