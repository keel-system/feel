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

## Estructura

```
src/base/         estilos base (reset, scrollbar, …)
src/components/   un archivo .css por componente (CSS + @apply de Tailwind)
src/themes/       un archivo por tema: solo variables (tokens)
src/utilities/    utilidades propias (join, radius, glass…)
functions/        scripts del build
build.js          genera plugin JS, feel.css, themes.css, components/, theme/…
```

## Build

```sh
npm run build -w @feel-system/ui      # desde la raíz del repo
```
