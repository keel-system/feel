# @feel-system/feel-astro

CLI `feel-astro`: genera `apps/<app>-astro/` desde un diseño feel validado (`feel validate --ready`). Es una app Astro 7 servida
página a página con Node, con islas de React donde hay interacción, la sesión en el servidor y `@feel-system/ui` sobre
Tailwind CSS 4. Plan, estado y decisiones: [`PLAN-FEEL-ASTRO.md`](../../PLAN-FEEL-ASTRO.md).

> **En construcción (S2 hecho).** El proyecto generado arranca con tema, layouts, rutas, guardas, sesión e idioma. Las páginas
> llevan su título y el sitio de cada sección: las secciones, los mocks y la aceptación llegan en S3 y S4, y
> `/feel-generate-astro`, que `build` ya nombra al terminar, en S5.

```bash
feel-astro plan specs/<app> --open         # no genera: enseña en el visor cómo quedará el proyecto
feel-astro check specs/<app>               # no escribe: ¿es generable? ¿qué cambiaría?
feel-astro build specs/<app> --ui vendor   # desde el workspace (vendor: mientras @feel-system/ui no esté en npm)
feel-astro build specs/<app> --refresh [--prune]
cd apps/<app>-astro && npm install && API_URL=https://… npm run dev      # http://localhost:4321
```

Las opciones son las de [feel-react](../feel-react/README.md): los comandos son los mismos (`feel-core`, `gen/code/commands.js`).

## Qué cambia respecto a feel-react

| | feel-react | feel-astro |
|---|---|---|
| Rutas | un árbol de TanStack Router | un archivo por dirección en `src/pages/`; otra página es otro documento |
| Router de los hooks y vistas | `@tanstack/react-router` | `src/common/navigation/router.tsx`, con la misma API |
| Layouts | componentes React | `.astro`: HTML, con islas para idioma, salir y avisos |
| Guardas | `beforeLoad` en el navegador | `src/middleware.ts` y `src/server/guards.ts` |
| Sesión | token en el almacenamiento del navegador | cookie `httpOnly`; el proxy `/api/*` añade, quita y renueva el token |
| Idioma y flags | `localStorage`, una vez por carga | cookies, por petición |

Componentes, secciones, cliente de la API y estado son los de feel-react (`@feel-system/feel-react/shared` y `/web`), sin
cambios salvo los de `overrides` (`src/scaffold/libs.js`), que fallan al generar si feel-react deja de emitir lo que tocan.

## Una regla para tocarlo

**Un proceso atiende a todos los visitantes.** Nada de la petición puede quedar en una variable de módulo: usuario, idioma y
flags se leen dentro de una función (`requestContext()`, `currentLocale()`, `isOn()`).

## Estructura

```
src/cli.js · src/lib/     entry, versiones exactas (stack-catalog.js), evolución, plan y origen de @feel-system/ui
src/scaffold/             un renderizador por artefacto; render.js es el único mapa de rutas y nombres
  session.js              sesión, guardas, middleware y proxy
  libs.js                 lo que depende de la petición: idioma, flags, formatos, avisos
  router.js · layouts.js · pages.js · project.js
scripts/dump-store.mjs    vuelca la fixture para iterar
scripts/server-check.mjs  sonda del servidor compilado: sesión, guardas, proxy, aislamiento y navegador
test/                     node --test; test/golden/store-astro/ es lo que se emite para la fixture de feel-react
```

## Desarrollo

```bash
npm test -w @feel-system/feel-astro                    # sin red, ~30 s
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-astro    # regenera el golden: revisa su diff como código
node packages/feel-astro/scripts/server-check.mjs <store generado> <shell-edge generado> <proyecto con @playwright/test>
                                                       # los dos primeros, instalados y compilados
```
