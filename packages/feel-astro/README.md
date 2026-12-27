# @feel-system/feel-astro

CLI `feel-astro`: genera `apps/<app>-astro/` desde un diseño feel validado (`feel validate --ready`). Es una app Astro 7 servida
página a página con Node, con islas de React donde hay interacción, la sesión en el servidor y `@feel-system/ui` sobre
Tailwind CSS 4. Plan, estado y decisiones: [`PLAN-FEEL-ASTRO.md`](../../PLAN-FEEL-ASTRO.md).

> **En construcción (S4 hecho).** El proyecto generado funciona entero, pasa sus puertas y se ve igual que el de React. Falta
> `/feel-generate-astro`, que `build` ya nombra al terminar (S5).

```bash
feel-astro plan specs/<app> --open         # no genera: enseña en el visor cómo quedará el proyecto
feel-astro check specs/<app>               # no escribe: ¿es generable? ¿qué cambiaría?
feel-astro build specs/<app> --ui vendor   # desde el workspace (vendor: mientras @feel-system/ui no esté en npm)
feel-astro build specs/<app> --refresh [--prune]
cd apps/<app>-astro && npm install && npm run mocks   # y en otra terminal: npm run dev (http://localhost:4321)
```

Las opciones son las de [feel-react](../feel-react/README.md): los comandos son los mismos (`feel-core`, `gen/code/commands.js`).

## Qué cambia respecto a feel-react

| | feel-react | feel-astro |
|---|---|---|
| Rutas | un árbol de TanStack Router | un archivo por dirección en `src/pages/`; otra página es otro documento |
| Router de los hooks y vistas | `@tanstack/react-router` | `src/common/navigation/router.tsx`, con la misma API |
| Vistas | un componente por página | `<página>-page.astro` (marco) y `<página>-blocks.tsx` (un bloque por sección, con los modales que abre) |
| Datos | `loader` de la ruta | `read-<página>.gen.ts` lee en el servidor; viajan una vez en el documento y todas las islas los comparten |
| Layouts | componentes React | `.astro`: HTML, con islas para idioma, salir y avisos |
| Guardas | `beforeLoad` en el navegador | `src/middleware.ts` y `src/server/guards.ts` |
| Sesión | token en el almacenamiento del navegador | cookie `httpOnly`; el proxy `/api/*` añade, quita y renueva el token |
| Idioma y flags | `localStorage`, una vez por carga | cookies, por petición |

Componentes, secciones, cliente de la API y estado son los de feel-react (`@feel-system/feel-react/shared` y `/web`), sin
cambios salvo los de `overrides` (`src/scaffold/libs.js`), que fallan al generar si feel-react deja de emitir lo que tocan.

## Qué bloque lleva JavaScript

Lleva `client:load` todo lo que responde en el navegador: formularios, filtros, orden, paginación, modales locales, operaciones,
datos en vivo, pestañas y `custom`. El resto es solo HTML: secciones de lectura con enlaces, siempre que la página no escriba
nada (lo leído podría cambiar delante del usuario). Lo decide `isHtml` (`src/scaffold/blocks.js`). No se usan `client:visible` ni
`client:idle`: una sección oculta no se hidrataría nunca.

## Puertas del proyecto generado

| | Qué juzga |
|---|---|
| `npm run feel:check` | arquitectura, tema, plano y, solo aquí, `request` (sin variables de módulo) e `islands` |
| `npm run accept` | la aceptación derivada del diseño, contra la app compilada |
| `npm run js:budget` | el JavaScript que descarga cada página: 175 kB gz como mucho, salvo excepción con motivo |
| `npm run design:fidelity` | cada página contra su frame de Figma, sección a sección |

## Una regla para tocarlo

**Un proceso atiende a todos los visitantes.** Nada de la petición puede quedar en una variable de módulo: usuario, idioma y
flags se leen dentro de una función (`requestContext()`, `currentLocale()`, `isOn()`).

## Estructura

```
src/cli.js · src/lib/     entry, versiones exactas (stack-catalog.js), evolución, plan y origen de @feel-system/ui
src/scaffold/             un renderizador por artefacto; render.js es el único mapa de rutas y nombres
  session.js              sesión, guardas, middleware y proxy
  libs.js                 lo que depende de la petición: idioma, flags, formatos, avisos
  data.js                 lo que lee el servidor para cada página y cómo llega al navegador
  blocks.js               la vista de una página, del agente: marco y bloques
  accept.js               adaptador y configuración de la aceptación
  check.js · budget.js    feel:check (el de feel-react, adaptado) y el límite de JavaScript por página
  router.js · layouts.js · pages.js · project.js
scripts/dump-store.mjs    vuelca la fixture para iterar
scripts/astro-check.js    genera, instala y pasa todas las puertas de una app de la fixture
scripts/parity-check.js   la misma app en React y en Astro, comparadas pantalla a pantalla
scripts/server-check.mjs  sonda del servidor compilado: sesión, guardas, proxy, aislamiento y navegador
test/                     node --test; test/golden/store-astro/ es lo que se emite para la fixture de feel-react
```

## Desarrollo

```bash
npm test -w @feel-system/feel-astro                    # sin red, ~30 s
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-astro    # regenera el golden: revisa su diff como código
npm run astro-check -w @feel-system/feel-astro -- --app store    # con red; --node-modules evita instalar
npm run parity-check -w @feel-system/feel-astro -- --app store   # --astro-modules y --react-modules
node packages/feel-astro/scripts/server-check.mjs <store generado> <shell-edge generado>
                                                       # instalados y compilados
```
