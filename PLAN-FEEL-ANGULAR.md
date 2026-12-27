# Plan: `@feel-system/feel-angular`, el generador Angular de feel

## Contexto y objetivo

`feel-angular build specs/<app>` convierte un diseño validado (`feel validate --ready`) en `apps/<app>-angular/`, una
SPA equivalente a la que genera feel-react del mismo diseño. El diseño no cambia ni sabe qué framework lo implementa.

**Equivalente** quiere decir, en este plan, tres cosas que se miden:
1. **Función:** las dos apps pasan la misma aceptación derivada del spec.
2. **Estructura:** las dos pasan la misma puerta de estructura (layouts, regiones, secciones y su orden).
3. **Aspecto:** las capturas de las dos, página a página y con las vistas sembradas, se parecen por encima de un umbral.

`KNOWN_GENERATORS.angular` ya apunta a este paquete (`packages/feel-core/src/lib/assets.js`), que aún no existe.

## Decisiones del usuario (2026-12-24)

- **Angular 22**, la última estable: soporte activo hasta 2027-06 y LTS hasta 2028-06. La 21 es la que está hoy en fase
  LTS, pero caduca en 2027-06.
- **TanStack Query** (`@tanstack/angular-query`) para los datos del servidor.
- **NgRx SignalStore** (`@ngrx/signals`) para el estado de cliente.
- **Equivalencia funcional y visual medida**, con una red propia (`parity-check`).

## Pila

- **Angular moderno:** zoneless (por defecto desde la 21; sin `zone.js`), componentes standalone, `OnPush` explícito,
  signals, `input()`/`output()`/`model()`, `inject()`, `@if`/`@for`/`@defer`. Sin `NgModule`.
- **TypeScript 6.0** en modo estricto, con `strictTemplates`. `@angular/build` 22 exige `>=6.0 <6.1`.
- **HTTP:** `HttpClient` con interceptores funcionales (token, normalización de errores, refresh ante un 401, timeout). Los
  tipos salen del contrato con `openapi-typescript`. La `signal` de Query cancela la petición.
- **Formularios:** Signal Forms (estable desde la 22) y Zod con `validateStandardSchema`. Las reglas son las de feel-react.
- **Rutas:** Angular Router con `loadComponent` por página, guardas funcionales, parámetros como `input()` y resolvers que
  precargan con `prefetchQuery`: una lectura que falla se queda en su sección y no tumba la ruta.
- **UI:** `@feel-system/ui` sobre Tailwind 4 (`@tailwindcss/postcss`) y variantes con `class-variance-authority` y clases
  literales. Modales con `<dialog>` nativo; Angular Aria donde el teclado es complejo (pestañas, menús, combobox).
- **Textos:** catálogo por módulo en tiempo de ejecución, como feel-react. `@angular/localize` pide un build por idioma.
- **Herramientas:** `@angular/build`, Vitest (`@angular/build:unit-test`), angular-eslint, `eslint-plugin-boundaries`, MSW
  para desarrollo y Playwright para la aceptación.
- **Fuera de alcance:** SSR e hidratación, micro-frontends y Angular Material.

Versiones publicadas el 2026-12-24, candidatas hasta que A0 las mida: `@angular/core` 22.3.4, `@angular/cli` 22.3.2,
`@angular/aria` 22.3.5, `@tanstack/angular-query` 5.108.9, `@ngrx/signals` 22.0.1, `angular-eslint` 22.9.0, `msw` 3.0.13,
`vitest` 5.1.2, `tailwindcss` 4.3.5. `@angular/core` 22 pide Node `^22.22.3 || ^24.15.0 || >=26`.

### Quién es dueño de cada estado

| Estado | Dueño |
|---|---|
| Servidor | TanStack Query; nunca se copia a un store |
| Filtros, orden, página y pestaña | La URL, validada con Zod |
| Formulario | Signal Forms |
| Sesión, avisos, confirmaciones, tema y estados del diseño | Un SignalStore pequeño para cada uno |

## Arquitectura del proyecto generado

```
src/
  main.ts                            bootstrapApplication; arranca MSW solo si los mocks están activos
  app/                               composición: el único que importa módulos
    app.config.ts  app.routes.gen.ts  guards.ts  query-client.ts
    theme/theme.css                  única fuente del design system
  common/                            lo que comparten dos o más módulos
    components/<c>/<c>.ts            componente; <c>.variants.ts, sus variantes; catalog.json, el índice
    sections/                        un renderizador por tipo de sección del DSL
    layouts/  stores/  lib/          layouts de la app, SignalStores e infraestructura sin vista
  api/<service>/                     schema.gen.d.ts, client.gen.ts, keys.gen.ts, queries.gen.ts, mutations.gen.ts, mocks.gen.ts
  modules/<module>/
    pages/<page>/
      <page>.logic.gen.ts            lógica: una función inject…() por sección (del generador)
      <page>-page.ts  <page>-page.html   vista (del agente, sembrada una vez)
    components/  layouts/  messages.gen.ts
accept/  scripts/feel-check.js  docs/feel/  angular.json  feel-stack.json  feel-generated.json
```

- **Mismas carpetas y fronteras que feel-react** (`app → modules → common → api`): un módulo nunca importa otro. La guía de
  estilo de Angular pide organizar por funcionalidad, y `modules/` ya lo hace; `common/` se queda por tipo a propósito, para
  que las dos apps se lean igual.
- **Nombres sin `.component` ni `.service`**, como recomienda la guía de estilo actual.
- **Lógica y vista separadas:** el hook de React pasa a ser una función `inject<Section>Section()` que devuelve signals y se
  llama en el contexto de inyección de la vista.
- **Contrato común con React:** mismas anclas `data-feel-*`, nombres accesibles y textos. La aceptación no distingue las apps.
- **Dueños:** lo generado lleva la cabecera `@generated` y se reescribe con `--refresh`; vistas, `theme.css` y variantes son
  del agente.

## Incrementos

### A0 — Prueba técnica
Una página escrita a mano, con lista, filtro en la URL y formulario, sobre toda la pila. No se queda en el repo: deja aquí
las decisiones y las versiones exactas. Tiene que responder:
- **MSW 3 sin plugin de Vite** (`@angular/build` no los admite): cómo se sirve el worker en desarrollo y cómo se deja fuera
  del build de producción.
- **Cancelación:** `HttpClient` devuelve observables y Query da una `AbortSignal`.
- **Entorno:** URL base y activación de los mocks (`define` o `fileReplacements`).
- **Signal Forms:** campos condicionales, grupos repetidos, validación remota, `file`, y campo vacío como `undefined`.
- **Carga perezosa:** si `--stats-json` da lo que `react-check` lee hoy del manifiesto de Vite.
- **Tamaño del shell**, para fijar su presupuesto.
- **ESLint 9 o 10**, según admitan `angular-eslint` y `eslint-plugin-boundaries`.

**Hecho cuando:** la página compila, pasa lint y un test, y cada pregunta tiene su respuesta escrita en *Decisiones*.

### A1 — Extraer lo compartido a `feel-core/src/gen/`
Sale de feel-react lo que no depende de React:
- la traducción de expresiones del DSL y de los argumentos de una operación (`valueOf`, `operationArgs`, en `pages.js`);
- las reglas Zod de los campos, los valores por defecto y `form-schema`;
- los tipos del contrato y las claves de caché (`api.js`), con su dependencia `openapi-typescript`;
- los textos por módulo (`messagesFor`), el tema y `ui-classes.js`;
- el catálogo de componentes y variantes (`COMPONENTS`, `styleToVariants`);
- las reglas de `feel-check.js` que no miran sintaxis JSX.

Lo que lee un valor cambia entre plataformas (`search.q` en React, `search().q` en Angular): el traductor recibe un
**dialecto**, como hoy recibe `platform`. `src/gen/` sigue sin nombrar frameworks (`test/gen.test.js`).

**Hecho cuando:** los goldens de feel-react y feel-expo no cambian ni un byte, y `react-check` y `expo-check` pasan.

### A2 — Paquete y shell
`packages/feel-angular/`: CLI `build`, `check` y `plan` con las mismas opciones que feel-react, `stack-catalog.js`,
`render.js` (único mapa de rutas de archivo) y el proyecto que arranca: tema, layouts, rutas, guardas, sesión, login y 404.

**Hecho cuando:** `store` se genera, compila y navega entre páginas vacías con sus guardas.

### A3 — API y mocks
Cliente sobre `HttpClient`, interceptores, claves, `queryOptions`, `mutationOptions` y handlers de MSW. Solo se emiten las
operaciones que el diseño usa.

**Hecho cuando:** hay tests de cada interceptor, del refresh ante un 401 y de la cancelación al cambiar de página.

### A4 — `common`: componentes y secciones
Los componentes de `COMPONENTS`, con las mismas variantes que React, y un renderizador por tipo de sección. Cada sección
gestiona su carga, su error y su vacío sin bloquear a las demás.

**Hecho cuando:** `catalog.json` es el mismo que el de feel-react y cada componente tiene su test.

### A5 — Páginas
Lecturas, filtros, orden, paginación e infinito; formularios; acciones con confirmación y resultados (`toast`, `alert`,
`navigate`, `reload`, `close`); modales, pestañas, subrutas y secciones `custom`.

**Hecho cuando:** las páginas de `store` funcionan contra los mocks con las vistas sembradas.

### A6 — Resto del DSL 0.2
i18n, tiempo real, actualización optimista, subidas y descargas, features, analítica, política de errores, cabecera del
documento y migas.

**Hecho cuando:** ningún rasgo del DSL que feel-react soporta sale como `TODO(feel)` solo en Angular.

### A7 — Puertas
Adaptador de aceptación, estructura, fidelidad contra Figma, `feel:check` para plantillas HTML y `npm run angular-check`:
instalación, typecheck, lint, tests, build, carga perezosa, presupuesto del shell, aceptación y capturas.

**Hecho cuando:** `store`, `forms-edge`, `contract-edge` y `shell-edge` pasan `angular-check`.

### A8 — Paridad
`npm run parity-check`: genera las dos apps del mismo diseño, pasa la aceptación en ambas con los mismos mocks y compara
sus capturas por página, y por sección con sus anclas, a 1280, 768 y 390 px. Reutiliza la medida de la puerta de fidelidad.
El umbral se fija con lo medido en las cuatro apps. Un sabotaje (una variante cambiada) tiene que hacerla fallar.

**Hecho cuando:** las cuatro apps pasan y el sabotaje falla.

### A9 — Agente y evolución
Skill `/feel-generate-angular`, `feel-angular-builder`, `feel-angular-code-reviewer` y `feel-angular-design-reviewer`, skills
de la pila, documentación en `docs/feel/`, `--refresh`, `--prune` y `EVOLUTION.md`. El payload va en inglés.

**Hecho cuando:** los tests de agente y de evolución de feel-react tienen su equivalente en verde.

### A10 — Cierre
Grupos `angular` y `parity` en `scripts/cloud-runs/lib/net-catalog.js`, visor sin `feel-react plan` escrito a mano en
`preview-project.js`, README, `CLAUDE.md` y una app real generada contra su Figma.

**Hecho cuando:** la app real pasa sus puertas y sus huecos quedan registrados.

## Verificación

- **Fixture:** el workspace de feel-react, sin copiarlo. Las dos apps salen del mismo diseño o la paridad no significa nada.
- **Golden:** `packages/feel-angular/test/golden/store-angular/`, regenerado solo tras entender el cambio.
- **Coste:** las redes largas van en paralelo en la nube con `nets.js`; en local, una app cada vez.

## Riesgos

- **A1:** `pages.js` tiene 2.674 líneas que mezclan lógica del DSL con hooks. Se extrae por piezas, un commit por pieza.
- **Signal Forms** se estabilizó en la 22 y es la pieza con menos recorrido. Si A0 encuentra un bloqueo, la alternativa es
  Reactive Forms, y se consulta antes de cambiar.
- **`@ngrx/signals`** sigue los mayores de Angular: puede retrasar una subida de versión.
- **Dos generadores web:** cada novedad del DSL cuesta dos implementaciones. A1 y la paridad son lo que evita que se separen.
- **Antes de A1**, cerrar los cambios sin commitear de feel-react y feel-expo: tocan los mismos archivos.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| A0 — prueba técnica | hecho (2026-12-24) | Página con lista, filtro y formulario: compila, lint y test en verde |
| A1 — extraer lo compartido | hecho (2026-12-24) | `feel-core/src/gen/code/`; goldens de feel-react y feel-expo sin un byte de cambio |
| A2 — paquete y shell | hecho (2026-12-24) | CLI, tema, rutas, guardas, sesión, layouts |
| A3 — API y mocks | hecho (2026-12-24) | `HttpClient` con interceptor de sesión; tests de 401, renovación única y cancelación |
| A4 — `common` | hecho (2026-12-24) | Mismo `catalog.json` que feel-react (lo vigila un test) |
| A5 — páginas | hecho (2026-12-24) | Una función `inject…Section()` por sección y un componente por sección |
| A6 — resto del DSL 0.2 | hecho (2026-12-24) | Los mismos `TODO(feel)` que feel-react en las tres sondas |
| A7 — puertas | hecho (2026-12-24) | `angular-check` en verde con `store` y las tres sondas; arranque de `store`: 145 kB gz (tope, 160) |
| A8 — paridad | hecho (2026-12-24) | Misma aceptación y 75 pantallas iguales en las cuatro apps (la peor, 0,06 % de píxeles); el sabotaje falla |
| A9 — agente y evolución | hecho (2026-12-24) | `/feel-generate-angular`, tres agentes, cinco skills de la pila y docs. Sin una corrida real todavía |
| A10 — cierre | a medias | Redes `angular` y `parity`, visor, README y `CLAUDE.md`, hechos. Las 17 redes, en verde en la nube (lote `20261224-2148`, con instalación desde cero). Falta la app real contra su Figma |

## Decisiones tomadas durante la implementación

### A0 (medido el 2026-12-24)

- **Versiones:** las candidatas de *Pila*, todas compatibles entre sí. TypeScript 6.0.3 y **ESLint 10** (`angular-eslint`,
  `typescript-eslint` y `eslint-plugin-boundaries` lo admiten; feel-react sigue en la 9 por `jsx-a11y`).
- **Signal Forms, sin bloqueo:** anidados, filas repetidas, campos ocultos, validación remota (`validateAsync`), archivo nulo y
  vacío como `undefined` pasan un test. Los errores salen de `validateStandardSchema` con el schema Zod, y el envío vuelve a
  pasar el modelo por él para obtener la salida transformada.
- **Entorno:** `src/environments/` con `fileReplacements`. La interfaz va en su propio archivo (`environment.model.ts`): si
  vive en `environment.ts`, el reemplazo se importa a sí mismo.
- **Mocks:** solo el entorno de desarrollo importa `mocks.gen.ts` (chunk perezoso). `mockServiceWorker.js` es un `asset` de esa
  configuración, sacado de `node_modules/msw/lib`. El build de producción no contiene MSW.
- **Carga perezosa:** `statsJson` da los chunks con sus entradas e imports, que es lo que necesita `angular-check`.
- **Shell:** 86 kB gzip con router, HttpClient y Query. El presupuesto se fija en A7 con `store`.
- **`provideTanStackQuery` recibe una fábrica** (`() => new QueryClient()`), no una instancia.

### A1

- El **dialecto** que preveía el plan casi desaparece: la lógica Angular lee sus signals en constantes locales (`params`,
  `search`, `user`) al empezar cada `computed`, así que las expresiones emitidas son las mismas que en React. Lo que cambia
  (router, tipo del archivo elegido, módulo del cliente de queries) entra por `ctx.platform` o por parámetro.
- Lo compartido vive en `feel-core/src/gen/code/` y se exporta como `@feel-system/feel-core/gen/code`. Sus archivos llevan una
  cabecera neutral que cada generador cambia con `rebrand`.
- También salieron los comandos `build`, `check` y `plan` (`commands.js`): un generador se describe a sí mismo y los comparte.
- La lógica de una sección (lecturas, acciones, formularios, condiciones) también vive en el núcleo,
  `gen/code/section.js`. Lo que cambia por framework es un dialecto, `platform.logic`: feel-react pone el suyo en
  `scaffold/logic.js` y feel-angular pondrá el suyo.
- `react-check` y `expo-check` no se repiten en A1: lo emitido es idéntico byte a byte, y eso ya lo comprueban los goldens.
- `feel-check.js` no se parte: cada generador lleva el suyo, como ya hacía feel-expo.

### A2–A9 (2026-12-24)

- **Una ruta sin `path` casa con `/` aunque ninguna de sus hijas lo haga:** Angular no vuelve atrás y la portada salía vacía. El
  grupo de layout que tiene la página raíz se emite el primero.
- **`dirty` se decide por valor**, no con el `dirty()` de Signal Forms: un `input` de fecha reescribe lo que recibe y un
  formulario recién cargado preguntaba al salir.
- **Sesión:** un 401 que llega cuando otra petición ya renovó el token solo se repite; y si llega durante la primera navegación,
  se vuelve a la página pedida (`currentNavigation`), no a la anterior.
- **`import * as z from 'zod'`:** con `import { z }` esbuild no poda y el arranque llevaba 498 kB de zod sin comprimir (205 kB gz
  en total; ahora 145).
- **Tailwind solo mira `src/`** (`source("../..")` en `theme.css`): los textos de los tests de aceptación parecían clases.
- **Hallado en lo compartido:** el orden de los mocks no era transitivo y `/products/:id` podía tapar a `/products/search`. También
  afectaba a feel-react y feel-expo (`6e5f0e9`).
- **`parity-check` mide más de lo previsto y de otra forma:** al pintarlas el mismo navegador, las dos apps se comparan píxel a
  píxel, no con el parecido de la puerta de fidelidad, y además por su árbol de accesibilidad. No cuentan como diferencia las
  direcciones de los enlaces ni la opción vacía de un `select` cuyo valor no está en la lista.
- **La aceptación se reparte** (`feel-react/scripts/lib/shards.js`): un servidor de mocks con estado y una copia de la app por parte. De 8
  minutos a uno y medio.
