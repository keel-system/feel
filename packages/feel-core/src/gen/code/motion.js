// El movimiento (D19) en una app web: una hoja de estilos con todo lo que se mueve y una función que dice cómo entra
// una página al navegar. Los dos archivos son iguales en cualquier generador; el suyo solo conecta la función con su
// router. Se apoya en las anclas del plano (`data-feel-*`), así que ninguna vista cambia por tener movimiento.
//
// La página que cambia es lo único que se captura en la transición: la cabecera y el menú siguen vivos. Con movimiento
// reducido, o en un navegador sin transiciones de vista, se cambia de página sin animar.

import { motionOf } from '../motion.js';
import { HEADER, generated } from './render.js';

export const MOTION_CSS = 'src/app/theme/motion.gen.css';
export const MOTION_LIB = 'src/common/lib/motion.gen.ts';

const PAGE = 'feel-page';
const attribute = (name, value) => `[data-feel-${name}="${value}"]`;

function motionCss(motion, header) {
  const { timing } = motion;
  const used = new Set(motion.pages.map((p) => p.enter).filter(Boolean));
  const entering = new Map(motion.sections.filter((s) => s.enter && !s.shared).map((s) => [s.id, s.enter]));
  const shared = new Map(motion.sections.filter((s) => s.shared).map((s) => [s.id, s.shared]));
  const names = [...new Set(shared.values())].sort();
  const navigates = used.size > 0 && motion.outlets.length > 0;
  const slides = used.has('slide') || [...entering.values()].includes('slide');
  const rules = [];
  const rule = (selectors, ...body) => rules.push(`  ${[selectors].flat().join(',\n  ')} {\n${body.map((line) => `    ${line};`).join('\n')}\n  }`);
  const note = (text) => rules.push(`  /* ${text} */`);

  if (navigates || names.length) {
    note('Only what is named here is captured: the rest of the screen stays live while the page changes.');
    rule(':root:active-view-transition', 'view-transition-name: none');
    rule('::view-transition', 'pointer-events: none');
  }
  if (navigates) {
    rule(motion.outlets.map((o) => `:root:active-view-transition ${attribute('layout', o.layout)} ${attribute('region', o.region)}`), `view-transition-name: ${PAGE}`);
    rule(`::view-transition-group(${PAGE})`, 'animation: none');
    rule(`::view-transition-old(${PAGE})`, 'animation: feel-fade-out var(--feel-motion-exit) var(--feel-motion-ease-in) both');
    note('It leaves for a page without this layout: nothing takes its place, so it does not linger on top.');
    rule(`::view-transition-old(${PAGE}):only-child`, 'display: none');
    rule(`::view-transition-new(${PAGE})`, 'animation: feel-fade-in var(--feel-motion-enter) var(--feel-motion-ease-out) both');
    if (used.has('slide')) rule(`:root:active-view-transition-type(feel-slide)::view-transition-new(${PAGE})`, 'animation-name: feel-slide-in');
  }
  const boxed = (id) => `${attribute('section', id)}.contents:not(:empty)`;
  if (shared.size) {
    note('A section that goes on in the next page moves to its new place (motion.shared).');
    for (const [id, name] of [...shared].sort(([a], [b]) => a.localeCompare(b))) rule(`:root:active-view-transition ${attribute('section', id)}:not(:empty)`, `view-transition-name: feel-${name}`);
    rule(names.map((name) => `::view-transition-group(feel-${name})`), 'animation-duration: var(--feel-motion-shared)', 'animation-timing-function: var(--feel-motion-ease)');
    rule(names.flatMap((name) => [`::view-transition-old(feel-${name})`, `::view-transition-new(feel-${name})`]), 'animation-duration: var(--feel-motion-shared)');
  }
  if (entering.size) {
    note('A section that appears after its page (motion.enter): its condition is met or its tab opens.');
    for (const effect of ['fade', 'slide']) {
      const ids = [...entering].filter(([, e]) => e === effect).map(([id]) => id).sort();
      if (ids.length) rule(ids.map((id) => `${attribute('section', id)}:not(:empty)`), `animation: feel-${effect}-in var(--feel-motion-enter) var(--feel-motion-ease-out)`);
    }
  }

  // La caja no depende de la preferencia de movimiento: la maqueta es la misma con él y sin él.
  const boxes = [...new Set([...shared.keys(), ...entering.keys()])].sort();
  const keyframes = [`@keyframes feel-fade-in {\n  from {\n    opacity: 0;\n  }\n}`];
  if (navigates) keyframes.push(`@keyframes feel-fade-out {\n  to {\n    opacity: 0;\n  }\n}`);
  if (slides) keyframes.push(`@keyframes feel-slide-in {\n  from {\n    opacity: 0;\n    transform: translateY(var(--feel-motion-distance));\n  }\n}`);
  return `/* ${header.trim().replace(/^\/\/ ?/, '')} */
/*
 * The motion of the app (motion in the design), level "${motion.level}". The page itself is never laid out again to
 * animate it: only opacity and transform move (a section that goes on in the next page moves as a picture of itself), and
 * nothing moves for who asked their system for less motion.
 */
:root {
  --feel-motion-enter: ${timing.enter}ms;
  --feel-motion-exit: ${timing.exit}ms;
  --feel-motion-shared: ${timing.shared}ms;
  --feel-motion-distance: ${timing.distance}rem;
  --feel-motion-ease-out: cubic-bezier(0, 0, 0.2, 1);
  --feel-motion-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --feel-motion-ease: cubic-bezier(0.4, 0, 0.2, 1);
}
${boxes.length ? `
/* \`contents\` draws no box, and only a box moves. An empty one stays out, so it adds no gap. */
${boxes.map(boxed).join(',\n')} {
  display: block;
}
` : ''}${rules.length ? `
@media (prefers-reduced-motion: no-preference) {
${rules.join('\n\n').replace(/\*\/\n\n/g, '*/\n')}
}

${keyframes.join('\n\n')}
` : ''}`;
}

/** Las direcciones de más a menos concretas: `/catalog/new` antes que `/catalog/:id`. */
const bySpecificity = (a, b) => {
  const [x, y] = [a, b].map((r) => r.path.split('/').map((segment) => (segment.startsWith(':') ? '1' : `0${segment}`)));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    if (x[i] === undefined || y[i] === undefined) return x[i] === undefined ? 1 : -1;
    return x[i] < y[i] ? -1 : 1;
  }
  return 0;
};

function motionLib(motion, header) {
  const pattern = (path) => path.split('/').filter(Boolean).map((segment) => (segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).map((s) => `\\/${s}`).join('');
  const routes = motion.pages
    .flatMap((page) => [{ path: page.path, page }, ...page.children.map((path) => ({ path, page }))])
    .sort(bySpecificity)
    .map(({ path, page }) => {
      const own = pattern(page.path);
      return `  [/^(${own})${pattern(path).slice(own.length)}\\/?$/, ${page.enter ? `'${page.enter}'` : 'null'}],`;
    });
  return `${header}/** How a page comes in when the user navigates to it (motion in the design); src/app/theme/motion.gen.css draws it. */
export type PageMotion = 'fade' | 'slide';

/** Without typed view transitions a browser would fade the whole screen, menu included: there, pages just change. */
export const MOVES_PAGES = typeof window !== 'undefined' && Boolean(window.CSS?.supports?.('selector(:active-view-transition-type(a))'));

/** The addresses of the app, the most specific first. The group is the page: its subroutes (a modal, a tab) are not another one. */
const PAGES: readonly (readonly [RegExp, PageMotion | null])[] = [
${routes.join('\n')}
];

const pageAt = (path: string) => {
  for (const [pattern, enter] of PAGES) {
    const match = pattern.exec(path);
    if (match) return { address: match[1], enter };
  }
  return null;
};

/**
 * How the page at \`to\` comes in, or null to change without animating: the first page, the same page with another search,
 * tab or modal, an address out of the design, or a user who asked their system for less motion.
 */
export function pageMotion(from: string | undefined, to: string): PageMotion | null {
  if (!MOVES_PAGES || from === undefined || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const [before, after] = [pageAt(from), pageAt(to)];
  if (!after || before?.address === after.address) return null;
  return after.enter;
}
`;
}

/** Los archivos del movimiento de la app; ninguno si el diseño no lo declara. */
export function motionFiles(model, { header = HEADER(model.name) } = {}) {
  const motion = motionOf(model);
  if (!motion) return [];
  return [generated(MOTION_CSS, motionCss(motion, header)), generated(MOTION_LIB, motionLib(motion, header))];
}
