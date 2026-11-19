# @feel-system/ui

Librería de componentes CSS de **feel-system**. Fork-snapshot de [daisyUI 5.8.1](https://github.com/saadeghi/daisyui) (MIT). Ver `../../UPSTREAM.md`.

## Uso

### Con Tailwind CSS v4 (recomendado: bundle mínimo + utilidades)

```css
@import "tailwindcss";
@plugin "@feel-system/ui" {
  themes: feel-light --default, feel-dark --prefersdark;
}
```

Solo se incluyen en el CSS final los componentes que aparecen en tu código. Funcionan las variantes de Tailwind: `md:btn-lg`, `hover:…`.

### Sin Tailwind (CSS plano)

```html
<link rel="stylesheet" href="@feel-system/ui/feel.css" />
<link rel="stylesheet" href="@feel-system/ui/themes.css" />
<html data-theme="feel-light">
```

`feel.css` contiene todos los componentes y los temas `light`/`dark`; `themes.css` contiene todos los temas (incluidos `feel-light`/`feel-dark`). También puedes importar un tema suelto: `@feel-system/ui/theme/feel-light.css`.

## Temas personalizados

### Cómo funciona

Los componentes no tienen colores ni tamaños propios: leen **variables** (`--color-primary`, `--radius-field`…).
Un **tema** es un conjunto de valores para esas variables, con un nombre. Por eso un tema propio **se define en el
CSS de tu app**, al compilar: no hace falta tocar la librería. Cambiar de tema es cambiar valores, no clases: el
mismo `<button class="btn btn-primary">` se pinta con el primario del tema activo.

### Las variables de un tema

| Variable | Qué controla |
|---|---|
| `color-scheme` | `light` o `dark`: lo usa el navegador para los controles nativos (scrollbars, inputs de fecha…) |
| `--color-base-100` | Superficie principal: el fondo de la página, cards y modales |
| `--color-base-200` | Superficie un nivel más profunda: zonas secundarias, filas alternas, paneles |
| `--color-base-300` | Superficie dos niveles más profunda: bordes suaves, separadores, zonas hundidas |
| `--color-base-content` | Texto e iconos sobre las superficies `base` |
| `--color-primary` | Color de marca: acción principal, enlaces destacados, elemento activo (`btn-primary`, `tab-active`, `toggle`…) |
| `--color-secondary` | Segundo color de marca: acciones y acentos secundarios |
| `--color-accent` | Toques puntuales que deben llamar la atención sin ser la acción principal |
| `--color-neutral` | Elementos oscuros/neutros de contraste: barras, tooltips, `btn-neutral` |
| `--color-info` · `--color-success` · `--color-warning` · `--color-error` | Estados: alertas, badges, validación de formularios, toasts |
| `--color-*-content` | Texto e iconos **sobre** el color de su nombre (`--color-primary-content` sobre `primary`…). Cada color tiene el suyo |
| `--radius-selector` | Radio de los controles pequeños: badges, checkboxes, toggles, tabs |
| `--radius-field` | Radio de los campos: botones, inputs, selects |
| `--radius-box` | Radio de las cajas: cards, modales, alertas |
| `--size-selector` | Unidad de tamaño de los controles pequeños (se multiplica por cada tamaño `xs`…`xl`) |
| `--size-field` | Unidad de tamaño de los campos y botones |
| `--border` | Grosor de los bordes de los componentes (`1px`, `2px`…) |
| `--depth` | Relieve: `0` plano, `1` con sombras y degradados sutiles |
| `--noise` | Textura de grano: `0` sin, `1` con |

Si un tema no declara una variable, el componente usa la de la librería, así que no es obligatorio declararlas
todas. Aun así, en un tema de marca conviene declarar todos los colores, para que ninguno salga del tema base.

### Crear un tema (Tailwind CSS v4)

En el CSS de entrada de tu app:

```css
@import "tailwindcss";

/* 1. La librería, sin sus temas (los defines tú) */
@plugin "@feel-system/ui" {
  themes: false;
}

/* 2. Tu tema claro */
@plugin "@feel-system/ui/theme" {
  name: "mi-marca";
  default: true;
  prefersdark: false;
  color-scheme: light;
  --color-base-100: oklch(99% 0.003 247);
  --color-base-200: oklch(97% 0.006 247);
  --color-base-300: oklch(92% 0.012 255);
  --color-base-content: oklch(26% 0.03 262);
  --color-primary: oklch(60% 0.2 30);
  --color-primary-content: oklch(98% 0.01 30);
  --color-secondary: oklch(62% 0.17 300);
  --color-secondary-content: oklch(98% 0.01 300);
  --color-accent: oklch(74% 0.14 190);
  --color-accent-content: oklch(28% 0.05 195);
  --color-neutral: oklch(30% 0.03 262);
  --color-neutral-content: oklch(96% 0.006 262);
  --color-info: oklch(70% 0.14 235);
  --color-info-content: oklch(26% 0.06 240);
  --color-success: oklch(72% 0.16 155);
  --color-success-content: oklch(28% 0.06 160);
  --color-warning: oklch(82% 0.16 80);
  --color-warning-content: oklch(38% 0.1 50);
  --color-error: oklch(64% 0.21 25);
  --color-error-content: oklch(98% 0.01 25);
  --radius-selector: 0.5rem;
  --radius-field: 0.5rem;
  --radius-box: 0.75rem;
  --size-selector: 0.25rem;
  --size-field: 0.25rem;
  --border: 1px;
  --depth: 1;
  --noise: 0;
}

/* 3. Tu tema oscuro: se aplica solo si el sistema está en oscuro y no hay data-theme */
@plugin "@feel-system/ui/theme" {
  name: "mi-marca-dark";
  default: false;
  prefersdark: true;
  color-scheme: dark;
  --color-base-100: oklch(22% 0.02 262);
  --color-base-200: oklch(19% 0.02 262);
  --color-base-300: oklch(16% 0.02 262);
  --color-base-content: oklch(93% 0.01 262);
  --color-primary: oklch(70% 0.17 30);
  --color-primary-content: oklch(18% 0.04 30);
  /* … el resto de colores, con valores para fondo oscuro … */
}
```

Opciones del bloque `@plugin "@feel-system/ui/theme"`:

| Opción | Por defecto | Qué hace |
|---|---|---|
| `name` | `custom-theme` | Nombre del tema: es el valor de `data-theme`. Si coincide con un tema de la librería, **lo extiende** |
| `default` | `false` | Lo aplica en `root` sin necesidad de `data-theme` (un solo tema `default`) |
| `prefersdark` | `false` | Lo aplica cuando el sistema está en modo oscuro y no hay `data-theme` |
| `color-scheme` | el del tema extendido, o `normal` | `light` o `dark` |
| `root` | `:root` | Dónde se aplica el tema por defecto: otro selector lo limita a esa zona |

### Otras formas de usarlo

**Retocar un tema existente.** Usa su mismo nombre y declara solo lo que cambia; el resto conserva sus valores:

```css
@plugin "@feel-system/ui" {
  themes: feel-light --default, feel-dark --prefersdark;
}
@plugin "@feel-system/ui/theme" {
  name: "feel-light";
  --color-primary: oklch(50% 0.2 140);
  --radius-field: 1rem;
}
```

**Convivir con los temas de la librería.** Lista los que quieres en `themes:` y añade los tuyos como bloques. Los
temas incluidos están en `theme/` (`feel-light`, `feel-dark` y los heredados de daisyUI: `corporate`, `dracula`,
`nord`…).

**Un tema solo en una zona.** Con `root`, el tema se aplica a ese selector y no a toda la página:

```css
@plugin "@feel-system/ui/theme" {
  name: "promo";
  root: ".zona-promo";
  default: true;
  --color-primary: oklch(65% 0.25 350);
}
```

### Cambiar de tema en ejecución

Con el atributo `data-theme` en `<html>` o en cualquier contenedor (un trozo de la página puede llevar otro tema):

```html
<html data-theme="mi-marca-dark">
<section data-theme="mi-marca"> … </section>
```

Sin JavaScript, con un control `theme-controller`: al marcarlo, el tema con ese `value` se aplica a toda la página.

```html
<input type="checkbox" class="toggle theme-controller" value="mi-marca-dark" />
```

Con JavaScript, recordando la elección del usuario:

```js
const apply = (theme) => {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('theme', theme);
};
apply(localStorage.getItem('theme') ?? 'mi-marca');
```

Sin `data-theme` en ningún sitio, manda `default` y, si el sistema está en oscuro, `prefersdark`.

### Sin Tailwind (CSS plano)

Define las mismas variables bajo un selector, **después** de cargar la librería:

```html
<link rel="stylesheet" href="@feel-system/ui/feel.css" />
<link rel="stylesheet" href="mi-tema.css" />
<html data-theme="mi-marca">
```

```css
/* mi-tema.css */
[data-theme="mi-marca"] {
  color-scheme: light;
  --color-primary: oklch(60% 0.2 30);
  --color-primary-content: oklch(98% 0.01 30);
  /* … */
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    color-scheme: dark;
    /* … variables del tema oscuro … */
  }
}
```

### En un proyecto generado por feel-react

El tema vive en `src/app/theme/theme.css`, que ya trae este esquema: `themes: false` y dos bloques,
`<app>-light` y `<app>-dark`, sembrados con los valores de `feel-light`/`feel-dark`.
- Es **el único sitio** donde se definen colores, radios y tamaños: `npm run feel:check` falla si un componente
  usa colores fijos o valores arbitrarios.
- Es un archivo **tuyo** (del agente): `feel-react build --refresh` no lo sobrescribe.
- Con `/feel-generate-react`, la unidad shell lo rellena con las variables de Figma.
- El cambio claro/oscuro de la app ya usa esos dos nombres.
- Las clases de la librería están listadas en `docs/feel/ui-classes.md` del proyecto (generado del CSS de esta
  librería en cada `build`, con el componente común que envuelve cada una), y la skill `feel-ui` le dice al
  agente cuándo usar un componente común, cuándo una clase de la librería y cuándo utilidades de Tailwind.

### Consejos

- **Usa OKLCH** (`oklch(L C H)`): la luminosidad `L` es perceptual, así que es fácil hacer la versión oscura de un
  color (bajar `L`) o una familia de colores con la misma `L`.
- **Cada color con su `-content`** con contraste suficiente: apunta a WCAG AA (4.5:1 para texto normal). Un
  primario claro necesita un `-content` oscuro.
- **Escala `base`:** `base-100` es la superficie principal y `base-200`/`base-300` son progresivamente más
  profundas. Mantén ese orden también en el tema oscuro (más oscuras), como en `feel-dark`.
- **Radios coherentes:** `--radius-box` suele ser igual o mayor que `--radius-field`, y este igual o mayor que
  `--radius-selector`.
- **Pruébalo con los dos temas** y en los estados (`info`, `success`, `warning`, `error`), no solo con el primario.

### Incluir un tema en la librería

Solo si quieres que venga de serie en todos los proyectos (para un proyecto concreto, basta con lo anterior):
1. Crea `src/themes/<nombre>.css` con las variables (mismo formato que `src/themes/feel-light.css`).
2. Regístralo en `functions/themeOrder.js`.
3. `npm run build -w @feel-system/ui` genera `theme/<nombre>.css` y lo incluye en `themes.css` y en el plugin.
4. Anótalo en `UPSTREAM.md` (añadidos propios).

## Estructura: fuente y generado

El paquete mezcla en la misma carpeta lo que se edita y lo que produce el build. La regla es esta: **lo fuente
está en git y no se puede regenerar; lo generado lo borra y recrea `npm run build` y git lo ignora.**

### Fuente (se edita, está en git)

| Ruta | Qué función cumple |
|---|---|
| `src/base/` | Estilos base que se aplican a todo el documento: reset, scrollbar, variables raíz, bloqueo de scroll |
| `src/components/` | Un `.css` por componente (`badge.css`, `btn.css`…), escrito con `@apply` de Tailwind y variables del tema. **Aquí se modifican y se crean componentes** |
| `src/themes/` | Un `.css` por tema, solo con variables (tokens): `feel-light.css`, `feel-dark.css` y los heredados de daisyUI |
| `src/utilities/` | Utilidades propias que no son componentes: `join`, `radius`, `glass`… |
| `functions/` | Los scripts del build: compilan el CSS, generan los plugins de Tailwind, extraen las clases, ordenan los temas (`themeOrder.js`, donde se registra un tema nuevo), minifican… `functions/themePlugin.js` es la fuente del plugin de temas `@feel-system/ui/theme`. Varios son de daisyUI con cambios propios: se marcan con `feel:` y se listan en `UPSTREAM.md` |
| `build.js` | El orquestador del build: borra lo generado y lo vuelve a crear llamando a `functions/` |
| `index.js` | El punto de entrada del plugin de Tailwind (`@plugin "@feel-system/ui"`): lee las opciones (`themes`, `include`, `exclude`, `prefix`…) y carga lo generado (`imports.js` y `theme/object.js`). Es fuente aunque esté junto a archivos generados |
| `package.json` | Nombre, versión, `exports` (lo que se puede importar: `.`, `./theme`, `./feel.css`…), `files` (lo que se publica) y los scripts `build`/`build:dev` |
| `README.md`, `LICENSE` | Esta documentación y la licencia MIT de daisyUI, que hay que conservar en todo fork |

Fuera del paquete, en la raíz del repo: `UPSTREAM.md` (de qué versión de daisyUI viene y qué se cambió).

### Generado (no se edita: `npm run build` lo recrea, git lo ignora)

| Ruta | Qué contiene | Lo usa |
|---|---|---|
| `feel.css` | Todos los componentes, utilidades y los temas `light`/`dark`, minificado (~1,2 MB; ~67 KB gzip) | Apps sin Tailwind |
| `themes.css` | Todos los temas (37) | Apps sin Tailwind |
| `chunks.css` | Índice de las capas CSS, para cargar la librería por partes | Apps sin Tailwind |
| `components/` | Por componente: `<nombre>.css` (CSS compilado, sin `@apply`) y `<nombre>/` con `index.js` (plugin), `object.js` (sus reglas como objeto JS) y `class.json` (sus clases, para que Tailwind incluya solo lo usado) | Plugin de Tailwind; CSS suelto |
| `base/`, `utilities/` | Lo mismo para los estilos base y las utilidades | Plugin de Tailwind; CSS suelto |
| `colors/` | Variantes de color de los componentes (estados, responsive, propiedades) | Plugin de Tailwind |
| `theme/` | Cada tema en `<nombre>.css` y como plugin `<nombre>/`; `index.js`, el plugin `@feel-system/ui/theme` (copia de `functions/themePlugin.js`); `object.js`/`.d.ts`, todos los temas como objeto JS | Temas personalizados; `feel-react` lee `object.js` para sembrar el tema de cada app |
| `imports.js` | Mapa de todo lo anterior | `index.js` (plugin principal) |
| `logs/` | Un informe `.json` de tamaños por build. Es lo único que el build no borra antes de empezar: se acumula y se puede borrar sin más | — |

Para cambiar algo generado se cambia su fuente y se vuelve a compilar. Por ejemplo, el plugin de temas se cambia
en `functions/themePlugin.js`, nunca en `theme/index.js`.

## Build

```sh
npm run build -w @feel-system/ui       # desde la raíz del repo: borra lo generado y lo recrea entero
npm run build:dev -w @feel-system/ui   # parcial y rápido para el playground: solo plugins, imports.js y
                                       # theme/object.js; sin feel.css, themes.css, CSS de temas ni minificado
```

Hay que compilar después de clonar el repo (antes de usar el playground, `feel-react` o `npm pack`), después de
cambiar cualquier cosa en `src/` o `functions/`, y antes de publicar.
