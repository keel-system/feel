# Plan: `@feel-system/feel-react`, el generador React de feel

## Context

feel-system tiene ya la fase ① (diseño en el DSL, `@feel-system/feel-core`) y la librería de componentes
`@feel-system/ui` (fork de daisyUI 5.8.1, plugin de Tailwind v4). Falta la fase ② y ③: `feel-react build
specs/<app>` debe convertir un diseño validado (`feel validate --ready`) en `apps/<app>-react/`, una SPA que
arranca contra mocks, y una skill `/feel-generate-react` que el agente usa dentro del proyecto para la
composición visual fiel a Figma. `KNOWN_GENERATORS.react` ya apunta a `@feel-system/feel-react`
(`packages/feel-core/src/lib/assets.js`) pero el paquete no existe.

Requisitos del usuario: SPA sin framework, última versión estable de React, Zustand (estado síncrono), TanStack
Query (estado asíncrono), Tailwind CSS + `@feel-system/ui`, design system centralizado en el tema, arquitectura
escalable por módulos con un módulo `common` para lo compartido, **todo el código en inglés** y **variante antes
que componente nuevo**. Decisiones tomadas: **TanStack Router**, **React Hook Form + Zod**, **catálogo de
mensajes por módulo**.

El modelo de trabajo copia el de los generadores de keel (`keel-system/packages/keel-nest`): CLI determinista
`build`/`check`, scaffolding en `src/scaffold/` (contexto precomputado + template literals), núcleo neutral
compartido en el core (para que `feel-angular` nazca de las mismas decisiones), manifiesto de lo generado,
`--refresh`/`--prune`, y el conocimiento del agente sembrado **en el proyecto generado**, nunca en el workspace.

## Mejoras sobre las consideraciones iniciales

1. **React no tiene LTS**: se fija la última estable con versión exacta en un catálogo (`stack-catalog.js`):
   React 19.3, TanStack Query 5.108, TanStack Router 1.170, Zustand 5.1, Tailwind 4.3, Vite 8, RHF 7.92,
   Zod 4, MSW 3, Vitest 5. **TypeScript 6.0.x, no 7**: `typescript-eslint` 8.73 solo admite `<6.1`.
2. **Tres dueños del estado, sin solaparse** (regla de lint/revisión):
   - servidor → TanStack Query (nunca se copia a Zustand);
   - URL (filtros, paginación, pestaña, orden) → search params de TanStack Router validados con Zod
     (compartible y con back/forward);
   - formulario → React Hook Form;
   - cliente/UI global (sesión, toasts, confirmaciones, tema, sidebar) → stores Zustand pequeños con
     selectores atómicos (`useShallow` para objetos), acciones dentro del store, `persist` solo para sesión y tema.
3. **Variantes con `class-variance-authority` y clases literales de feel-ui** (`btn btn-primary btn-sm`):
   Tailwind solo incluye las clases que *ve* en el código, así que se prohíben las clases construidas
   (`` `btn-${x}` ``). Cada componente expone `variant`/`size`/`tone`…; un caso nuevo es una variante nueva.
4. **"Variante antes que componente" y "promoción a common" se comprueban, no solo se piden**: un script
   `feel:check` del proyecto falla si un componente de `modules/A` se importa desde `modules/B`, si hay
   import entre módulos, o si aparecen colores/medidas fuera del tema (`bg-[#…]`, `style={{ color }}`,
   hex/rgb en TSX). Un catálogo `src/common/components/catalog.json` (generado) lista componentes y variantes
   para que el agente busque antes de crear.
5. **Design system en un solo sitio**: `src/app/theme/theme.css` declara el plugin con los temas de
   `app.feel.yaml` (`theme.default`/`theme.dark`) y un tema de marca de la app (`@plugin
   "@feel-system/ui/theme" { name: "<app>-light"; --color-primary: …; --radius-box: … }`) que el agente
   rellena desde las variables de Figma. Los componentes solo usan tokens semánticos (`bg-primary`,
   `text-base-content`, `rounded-box`), nunca valores crudos.
6. **Fronteras de módulo con ESLint** (`eslint-plugin-boundaries`): `app → modules → common → api`; un
   módulo solo se consume por su `index.ts` (rutas), nunca por rutas internas.
7. **Render-as-you-fetch**: loaders de ruta con `queryClient.ensureQueryData(queryOptions)`, code-splitting
   por ruta (`lazyRouteComponent`), `Suspense` + `ErrorBoundary` por ruta; React Compiler activado (sin
   `useMemo`/`useCallback` manuales).
8. **Contrato → tipos deterministas**: `openapi-typescript` (como librería del generador) emite los tipos; el
   cliente es `openapi-fetch`; cada operación usada tiene su `queryOptions`/`mutationOptions` y una fábrica de
   query keys por servicio. MSW 3 sirve mocks derivados de los `examples` del contrato (o de su schema) para
   que todos los flujos funcionen sin backend.
8b. **HTTP: `fetch` nativo vía `openapi-fetch`, sin axios.** ~6 kB frente a ~13 kB de axios, tipos
   derivados del contrato (axios obligaría a duplicarlos), middleware para auth/errores/correlación, y la
   `signal` de TanStack Query cancela peticiones al desmontar o cambiar de clave. Lo que `fetch` no hace solo
   lo resuelve `common/lib/http.ts`: convertir `{ error }` y 4xx/5xx en un `ApiError` tipado que se lanza
   (Query lo necesita para su estado de error), timeout con `AbortSignal.any([querySignal,
   AbortSignal.timeout(ms)])`, base URL desde `env.ts`, refresh de sesión en 401. Única excepción: el progreso
   de subida (`widget: file`) usa un helper XHR aislado en `common/lib/upload.ts`, solo si el spec lo pide.
8c. **Carga perezosa por módulo** (un chunk por módulo, el shell no arrastra páginas):
   - `app/router.gen.tsx` solo contiene la parte crítica de cada ruta (path, `validateSearch`, `beforeLoad`
     de guardas, loader); componente, `pendingComponent` y `errorComponent` van en `*.lazy.tsx` cargados con
     `route.lazy(() => import(...))` de TanStack Router.
   - Un módulo **nunca importa otro**: se navega por rutas tipadas (`<Link to="/catalog/$id">`), así que no
     hay arista estática que fusione chunks; lo vigilan `eslint-plugin-boundaries` y `feel:check`.
   - Lo del módulo (páginas, componentes, `messages.ts`, slice Zustand, layouts propios) solo se importa
     desde sus `*.lazy.tsx`; los stores de módulo se crean en su chunk, no hay store global combinado.
   - Shell inicial = providers + router + layouts de app + stores globales + `common` ligero. Componentes
     pesados de `common` (chart, editor, file upload) se exportan con `React.lazy`.
   - Precarga: `defaultPreload: 'intent'` (hover/focus de un enlace descarga el chunk y ejecuta el loader) y
     `defaultPreloadStaleTime: 0` para que la caché la gobierne Query.
   - Vendors separados en chunks estables (react, tanstack, zod/rhf) para caché a largo plazo.
9. **Lógica separada de la vista**: por página, un hook generado (`use-<page>.gen.ts`: queries, mutaciones,
   params, outcomes `on.success/error`, schema Zod) y una vista que es del agente (`<page>-page.tsx`, se
   siembra una vez y no se pisa). Regla de keel-go: lo que escribe el agente vive solo en archivos sin
   cabecera `@generated`.
10. Accesibilidad (`eslint-plugin-jsx-a11y`), entorno tipado (`import.meta.env` con Zod) y tests (Vitest +
    Testing Library + MSW) desde el primer incremento.

## Arquitectura del proyecto generado (`apps/<app>-react/`)

```
src/
  main.tsx                         bootstrap (MSW en dev si VITE_API_MOCKS=true)
  app/                             composición; único que importa módulos
    providers.tsx                  QueryClientProvider, RouterProvider, Toaster
    router.gen.tsx                 árbol de rutas: layouts, guardas (access/roles), home, login, notFound
    query-client.ts
    theme/theme.css                ← ÚNICA fuente del design system
    env.ts
  common/                          lo compartido por ≥2 módulos
    components/                    Button, Card, DataTable, FormField, Modal, ConfirmDialog, EmptyState,
      button/button.tsx            AsyncBoundary, StatGrid, ItemList, CardGrid, DetailView, Tabs, Toaster…
      button/button.variants.ts    cva con clases feel-ui literales
      catalog.json                 (generado) componentes + variantes
    sections/                      un renderer por tipo de sección del DSL (form, table, list, cards,
                                   detail, stats, chart, hero, content, tabs) que compone components/
    layouts/<layout>-layout.tsx    layouts de la app (regiones; `source: navigation`)
    stores/                        session.store.ts, toast.store.ts, confirm.store.ts, ui.store.ts
    hooks/ lib/ (cn, format, http)  messages.ts
  api/<service>/                   schema.gen.d.ts, client.gen.ts, keys.gen.ts, queries.gen.ts,
                                   mutations.gen.ts, mocks.gen.ts
  modules/<module>/
    index.ts                       API pública: sus rutas
    routes.gen.tsx                 rutas del módulo (basePath, params, search schema, loader)
    pages/<page>/
      use-<page>.gen.ts            lógica generada (regenerable)
      <page>-page.tsx              vista (del agente, sembrada una vez)
    components/                    propios del módulo (secciones custom, variantes locales)
    layouts/                       layouts propios del módulo
    stores/                        slice Zustand del módulo, solo si hace falta
    messages.ts                    textos del spec (labels, títulos, toasts, empty)
docs/feel/                         architecture.md, conventions/*.md, ui-classes.md (solo prosa leída por ruta)
.claude/ .opencode/                skill /feel-generate-react, skills de la pila y agentes (emitHarnessFiles)
feel-stack.json  feel-generated.json  eslint.config.js  vite.config.ts  tsconfig.json  package.json
```

Convenciones: archivos y carpetas en kebab-case, componentes en PascalCase, hooks `use-*`, stores
`*.store.ts`, generados `*.gen.ts(x)` con cabecera `// @generated by feel-react — do not edit`.

## Implementación por incrementos

### I0 — Núcleo neutral en feel-core (`packages/feel-core/src/gen/`)
Exportado como `@feel-system/feel-core/gen` (añadir a `exports` de `packages/feel-core/package.json`).
- `model.js` — `buildAppModel(appDir, root)`: sobre `loadApp`, `fullRoute`, `effectiveLayout`, `walkSections`,
  `sectionActions` (`src/lib/app.js`) y `loadContract`/`requestBodyShape` (`src/lib/contracts.js`): árbol de
  rutas, layouts efectivos, guardas, navegación ordenada, operaciones resueltas (método, path, params), campos
  con reglas de validación como datos, columnas, acciones y outcomes, y **uso de componentes por módulo**
  (para decidir qué va a `common`).
- `naming.js` — kebab → Pascal/camel, nombres de archivo e identificadores.
- `gate.js` — `gateDesign`: `validateApp(..., { ready: true })`; se niega si no está listo salvo `--accept-unready`
  (estampado en el manifiesto).
- `materialize.js` — escribir/refrescar/podar con `feel-generated.json` (hash por archivo; los no generados
  no se tocan), sobre `src/lib/write.js` (`writeFiles`, `diffGenerated`).
- `stack.js` — leer/escribir/preguntar `feel-stack.json` (guardado en el proyecto, nunca en el spec).
- Test `gen-neutral.test.js`: nada de `gen/` nombra React/Angular/Tailwind.

### I1 — Paquete y proyecto que arranca
`packages/feel-react/`: `package.json` (bin `feel-react`, deps `@feel-system/feel-core`, `commander`,
`picocolors`, `openapi-typescript`), `src/cli.js` (`build`, `check`; flags `--refresh --prune --force
--defaults --accept-unready`), `src/commands/{build,check}.js`, `src/lib/stack-catalog.js` (versiones exactas
+ SPDX), `src/scaffold/render.js` (mapa único de rutas de archivo) y `src/scaffold/project.js`, `app.js`,
`theme.js`, `router.js`, `layouts.js`, `modules.js`. Resultado: proyecto con Vite 8 + React 19.3 + TS 6 strict
+ Tailwind 4 + feel-ui, router con layouts, guardas, home/login/404 y una página vacía por spec.

### I2 — Capa de API
`src/scaffold/api.js`, `mocks.js`: tipos con openapi-typescript, `openapi-fetch` con interceptores (auth desde
`session.store`, errores normalizados), `keys`/`queries`/`mutations` por operación usada, opciones de `select`
de campos, handlers MSW desde `examples`.

### I3 — `common`: componentes con variantes y renderers de sección
`src/scaffold/common.js`, `sections.js`: los componentes base sobre feel-ui con cva, el `AsyncBoundary`
(loading/error/empty del DSL), Toaster y ConfirmDialog (stores Zustand), y un renderer por tipo de sección.
`style` de una acción del DSL (`btn-primary btn-ghost`) se traduce a la variante equivalente; `component`
sugerido elige variante, no componente nuevo. `catalog.json` se genera de aquí.

### I4 — Páginas
`src/scaffold/pages.js`: `use-<page>.gen.ts` (params de ruta/search con Zod, loader con `ensureQueryData`,
mutaciones con outcomes: toast, alert, navigate, reload → `invalidateQueries`, close; `confirm` vía
ConfirmDialog; schema Zod del form desde `fields.validation` + requestBody, `match` con `refine`) y
`<page>-page.tsx` sembrada con las secciones compuestas; `custom` → stub en `modules/<m>/components/` con la
`description`/`notes` del spec como TODO para el agente. `messages.ts` por módulo.

### I5 — Evolución
`--refresh` reescribe solo los `*.gen.*` y lo que el manifiesto marca como generado e intacto; `--prune` borra
generados huérfanos; `EVOLUTION.md` con lo que cambió en el spec y qué vistas del agente tocar.

### I6 — Payload del agente y puertas de calidad
`packages/feel-react/assets/`: skill neutral `feel-generate-react` (sintetizada y parametrizada por app, como
`skillMd()` de keel), agentes `feel-react-builder` (vista fiel a Figma con Figma MCP, tokens → `theme.css`) y
`feel-react-code-reviewer` (variantes, common, tokens, fronteras), `docs/feel/architecture.md` y
`conventions/{components,state,styling,data,forms}.md`. Proyección con `emitHarnessFiles`
(`packages/feel-core/src/lib/harness.js`; tokens `{{feel:…}}`, sin literales `.claude/`). En el proyecto:
`eslint.config.js` (typescript-eslint, react-hooks 7, jsx-a11y, boundaries) y `scripts/feel-check.js`
(cross-módulo, promoción a common, colores/valores fuera del tema). La skill no termina hasta que
`npm run typecheck && npm run lint && npm run feel:check && npm test` están en verde y cada flujo funciona
contra MSW.

### I7 — Fixture y red de verificación
Workspace de prueba en `packages/feel-react/fixtures/` (fuera de `test/`) con una app de 2–3 módulos que use
todos los tipos de sección, reutilizando `packages/feel-core/test/fixtures/catalog.openapi.yaml`.

Además: `README.md` raíz (tabla de paquetes: feel-react → 0.1.0), `packages/feel-core/src/commands/list.js`
sin cambios (ya lo lista).

### I8 — Aceptación derivada del spec y fase de verificación
El oráculo de la funcionalidad no lo escribe el agente que compone. `feel-core/src/gen/acceptance.js` deriva de
cada página sus casos (carga con datos, vacío y error de cada lectura, filtros a la URL, navegación, modales,
formularios válidos / con error / sin obligatorios, operaciones con confirmación, acceso anónimo) y los emite
como pruebas de Playwright que solo usan rol, etiqueta, texto del spec y URL: valen para cualquier generador.
Las expectativas de datos salen del mismo servidor de mocks con estado (`gen/mock-server.js`, Node sin
dependencias, copiado a `accept/mock-server.mjs`), que atiende igual al navegador y al servidor de la app
(SSR, islas) y expone `/__feel/reset` y `/__feel/scenario`. Cada generador aporta `accept/adapter.ts`
(`ready`, `signIn`, `labels`) y la configuración que construye su app contra ese servidor. En feel-react:
`npm run accept` (Playwright, `vite build` en `dist-accept/` + `vite preview`); la skill añade la fase de
verificación con arbitraje (vista → relanzar su unidad; generado → bug de feel-react; spec → design gap; 3
ciclos como máximo). Contrato de accesibilidad de las vistas en `feel-react-builder.md`. I9: verificación
visual contra Figma con un agente distinto del que compone.

### I9 — Verificación visual contra Figma
La fidelidad no se mide en píxeles: Figma enseña datos de ejemplo y la app los del mock. La juzga
`feel-react-design-reviewer`, un agente distinto del que compone. Sus pasos:
1. Lee el frame (`get_metadata` para el ancho, `get_screenshot`).
2. Captura la pantalla a ese ancho con `npm run design:screens -- -g "<id>"`, con los mismos datos y la misma sesión
   que la aceptación.
3. Compara con una rúbrica fija: estructura, jerarquía, componentes, layout, espaciado, color, tipografía y
   estados. Ignora datos, antialiasing y diferencias de pocos píxeles.

Los hallazgos `blocking` relanzan la unidad con las dos imágenes. Tras cada arreglo se repite la aceptación.
Hay como máximo 2 ciclos visuales; lo que siga distinto va al informe. Sin Figma ni imagen, la unidad queda
`unverifiable`. Las capturas y el índice salen de feel-core: son neutrales, como la aceptación.

### I10 — Orquestación por módulo, en secuencia
Para bajar el consumo de tokens: un único agente constructor por módulo (y uno para el shell: tema, layouts de
la app y `common`), en secuencia y en el orden de la navegación, en lugar de uno por página en paralelo.
`review` y `verify` siguen siendo agentes independientes, uno por unidad: nadie se juzga a sí mismo. En la
fixture `store` son 10 agentes (antes, unos 17 y la ronda `common`). Al ir en secuencia, el constructor toca
`src/common` directamente: desaparecen `commonRequests` y sus relanzados. La aceptación completa del final es la
red de seguridad cuando un módulo cambia `common` bajo otro ya terminado.

### I11 — Contratos provisionales
Cuando el endpoint no existe pero el front no puede esperar, `/feel-design` ofrece «Contrato provisional (fake)»:
`feel contract fake <servicio>` deriva de las demandas (`needs`) de ese servicio un `openapi.yaml` marcado
(`info.x-feel-provisional`), con una operación por demanda (colección → GET, form → POST/PUT, borrado con
confirmación → DELETE, acción → POST) y los campos que la sección envía y muestra, y cambia cada `needs` por su
`operation`. La app pasa `--ready` con el aviso `CHK-CONTRACT-PROVISIONAL`, el front se genera contra mocks y el
contrato viaja al backend como propuesta en `API-NEEDS.md`. Cuando llega el real, `feel contract add` lo compara
operación a operación (igual / movida / sin equivalente) y guarda la copia del provisional; `/feel-sync-contract`
remapea con el diseñador; `feel-react build --refresh` anota en `EVOLUTION.md` los contratos que cambiaron y las
páginas a revisar, aunque el spec no cambie.

### I12 — Skills de la pila
`feel-react build` siembra, además de `/feel-generate-react`, una skill por pieza de la pila que el harness carga
sola cuando la tarea encaja (también fuera de la orquestación): `feel-ui`, `feel-react-data`,
`feel-react-routing`, `feel-react-forms` y `feel-react-state` (`assets/skills/`, solo las de las opciones de
`feel-stack.json`). Llevan las decisiones del proyecto y la versión instalada de cada librería (tokens
`{{feel:v_<paquete>}}` de `stack-catalog.js`), no su documentación. `docs/feel/ui-classes.md` lista las clases de
`@feel-system/ui` leídas de su CSS, con el componente de common que las envuelve: la librería no está en npm y el
agente no tiene otro sitio donde consultarla.

### I13 — Fidelidad medida: contenido del diseño en los mocks y puerta de fidelidad
Lo destapó `ecomerce`: la app salía muy lejos del frame y nada lo paraba. Las causas eran del generador. Los mocks
eran relleno («Name 1», imágenes rotas). El builder dejaba lo estático del frame (logo, fotos, cabecera, pie) como
*designGap*. El revisor ignoraba las imágenes. Y I9 no medía nada porque los datos diferían.
1. **Contenido del diseño en el contrato**: `feel contract examples <servicio>` (feel-core) lee de Figma cada
   colección con `reference.figma` y escribe el `example` del provisional, con las imágenes en
   `contracts/<servicio>/media/`. El modelo las publica en `/feel-media/<servicio>/` y el generador las copia a
   `public/`. Los campos de imagen sin ejemplo dan un SVG de relleno, no una URL rota.
2. **Recursos estáticos**: `feel figma export` (también `feel-react figma export`) renderiza nodos a archivos. El
   builder dibuja lo estático del frame con ellos y solo es *designGap* lo que implica datos o comportamiento.
3. **Puerta de fidelidad** (`npm run design:fidelity`): la build lee de Figma (con caché) el render de cada frame
   y la caja e imágenes de cada sección y región con nodo propio. El runner neutral de feel-core captura la
   página al ancho del frame y mide cada ancla (`data-feel-section` / `data-feel-region`, sembradas en las
   vistas): presencia y orden, geometría, imágenes, similitud (SSIM a 64 px + color medio) y tipografía (tamaño,
   peso y color de cada texto del nodo que se ve en pantalla, con los estilos calculados del navegador). Mide
   también cada modal con nodo propio (abierto como en la aceptación, contra su nodo, con sus secciones dentro) y
   cada sección de una pestaña con nodo propio (con la pestaña activa, contra su propio render). Los umbrales son
   del diseñador: `fidelity` en `app.feel.yaml` (nivel `loose` | `default` | `strict` y valores sueltos
   encima), fuera del alcance del agente. Las excepciones las escribe el agente, con su motivo, y las valida el
   revisor. Es el paso d de cada unidad y una puerta final. El revisor de diseño parte de su informe.

### I14 — Robustez: lo que destapó la primera app generada con I13
`feel-test/ecomerce` salió muy fiel: similitud de página 0,956, secciones entre 0,93 y 1,0, y 95 textos comparados
con 1 desviado. Pero destapó atajos y huecos que en otro diseño saldrían peor:
1. **Diseño**: tres bloques estáticos se habían declarado `content` con una nota de autoría como texto («Logos de
   marcas (estáticos).»). La skill `/feel-design` y la referencia dicen ahora que lo visual sin texto propio es
   `custom`, y que `title`, `content` y `label` son el texto de la pantalla. Además, `feel preview --figma` avisa
   (`CHK-FIGMA-TEXT`) del texto del spec que no está en su nodo, también si el nodo no tiene texto.
2. **Agentes**: el agente escondió esas notas en el DOM (`sr-only` y `aria-hidden` a la vez) para aprobar la
   aceptación. `feel:check` las rechaza (`hidden-text`) y el builder y el revisor de código lo prohíben.
3. **Puerta**: la tipografía emparejaba sin distinguir mayúsculas («ABOUT US» con «About Us»). Ahora empareja por cómo
   se lee (`textCase` de Figma) y, entre varios candidatos, por posición. Además mide el desbordamiento
   (`overflow`) a 1280, 768 y 390 px y nombra a los culpables: en ecomerce, a 390 px se salen la cabecera,
   «Filter» y «Show All».
4. **Build**: las imágenes de los mocks iban a producción (`dist/feel-media`, 2,2 MB). Ahora van a
   `mocks/feel-media/` y las sirve `vite.feel-media.ts` en dev y en preview. `--prune` borra también las carpetas
   que deja vacías.
5. **Recursos**: pesaban 3,9 MB. `feel figma export` elige formato y escala por nodo y dice el peso, y `feel:check`
   avisa de lo que pasa de 400 KB.

### I15 — Un solo tema si el diseño no tiene modo oscuro, y todo modal con disparador
`feel-test/data-client` salió fiel (página 0,945; header 0,998; footer 0,993; formulario 0,894; sin desbordamiento),
pero destapó dos huecos:
1. **Modo oscuro que nadie diseñó**: la plantilla de `feel new` sembraba `theme.dark` y el modelo caía en `feel-dark`
   sin él, así que toda app salía con dos temas. El agente inventó tokens oscuros, montó placas tras los logos y forzó
   `prefersdark` a mano. Ahora `theme.dark` es opcional y solo se declara si el Figma tiene modo oscuro
   (`/feel-design`). Sin él, `theme.css` tiene un tema, que no cambia con el sistema, y `themes.gen.ts` solo `light`.
   El payload del agente deja de pedir revisar el modo oscuro y prohíbe inventarlo. En feel-expo, lo mismo.
2. **Un modal que nada abre**: el de inactividad no tenía acción `kind: open` ni nada en el spec que dijera qué lo
   abre, así que quedó montado sin abrirse. El modal admite `notes` con su disparador, `feel validate` avisa
   (`CHK-MODAL-OPENER`) y los builders implementan lo que dicen esas notas.

### I16 — La puerta de fidelidad mide lo que antes excusaba
`feel-test/offering` salió casi idéntica a su frame (página 0,994; header 1; footer 0,998; `products` 0,984), pero el
agente necesitó cuatro excepciones, y las cuatro eran huecos de la herramienta. Además, la puerta no medía la mitad
de la pantalla:
1. **Nodos de instancia**: `gen/fidelity.js` leía el `node-id` con su propia expresión y perdía `I…%3B…`, así que
   las secciones de pestaña citadas así no se medían. Ahora usa `parseFigmaUrl`.
2. **Textos con varios tramos**: `visibleTexts` leía el estilo base del nodo, que en una instancia puede no tocar
   ninguna letra. Ahora toma el del tramo más largo, con `runs` si hay más de uno, y la puerta acepta cualquiera de
   ellos. La caché de frames sube a v4.
3. **Modales con dirección que no abre ninguna acción** (los abre un enlace de la vista): no tenían captura ni
   medida. `screensPlan` los abre por su dirección (`open.goto`), con los parámetros de la primera fila de la
   colección que leen.
4. **Un panel que se desplaza**: el frame dibuja todo el contenido. La altura suma lo que queda por desplazar y la
   similitud compara solo la parte visible.
5. **Un estado modelado como sección** (el menú abierto de un select): `CHK-FIGMA-STATE` en `feel preview --figma`,
   y `/feel-design` lo lleva a las `notes` de su sección.
6. **Un modal que cita la pantalla con él abierto** en lugar de su panel: la puerta comparaba un drawer de 500 px
   con 1440. `CHK-FIGMA-MODAL` en `feel preview --figma` (el preview lee ya el nodo de cada modal).

## Robustez: sondear, medir, clasificar, arreglar y controlar (R1–R7)

Hasta I16, feel-react se robusteció a golpe de diseño real, evaluado a mano. Este ciclo lo convierte en algo medido y
repetible, siguiendo la skill `harden-generators` de keel-system. Tiene dos tipos de caso. Las **sondas sintéticas**
son deterministas, no necesitan Figma ni gastan tokens, y corren en la red. La **app real** es una por ciclo, generada
por el agente en un sandbox de la nube. La métrica es **huecos del generador por corrida** (`F<n>`): una puerta en
verde puede llevar defectos rodeados.

```
elegir (coverage) → redes (sin tokens) → corrida (tokens) → scorecard → clasificador → registrar F<n>
  → arreglar uno a uno desde main (reproducción, arreglo, sabotaje, redes, commit) → control: la misma corrida
```

- **R1 — medir.** `react-check --app/--workspace/--report` escribe en JSON los pasos, las medidas y los `TODO(feel)`
  emitidos, por tipo. `src/lib/todos.js` tiene una fila por cada sitio del generador que los emite.
  `npm run coverage` cruza dos cosas:
  - los rasgos del DSL (enums del JSON Schema y propiedades de nombre único) con las specs de cada app;
  - los tipos de TODO con lo que emite cada app.
- **R2 — sondas sintéticas** en `fixtures/workspace`, creadas con la CLI y sin golden completo; un test fija el inventario de TODOs de cada una:
  - `forms-edge`: widgets, tipos, validaciones y formatos;
  - `contract-edge`: un contrato sin sort, page, search ni colección, que ejerce los caminos TODO;
  - `shell-edge`: acceso y layout por página, `sheet`, `link` y `custom`, `notFound`, `errors` y `token.storage`.
- **R3 — redes en sandboxes de la nube.** `scripts/cloud-runs/nets.js`, un port reducido del de keel-system. Corre `feel-core:test`, `feel-react:test`, `feel-expo:test` y un `react-check --app <a>` por app, en paralelo y sin tokens.
- **R4 — corrida de agente en la nube.** `cloud-runs.js launch --workspace --app` ejecuta `feel-react build` y `/feel-generate-react`. Después, `scorecard.json` reúne:
  - gates y aceptación;
  - fidelidad y excepciones;
  - TODOs que quedan;
  - designGaps;
  - huella del agente;
  - tokens.

  Figma entra con un secreto personalizado de `sbx` en `api.figma.com` (cabecera `X-Figma-Token`), sin el MCP.
- **R5 — clasificar y registrar.** El agente `feel-run-classifier` lee la corrida con contexto limpio y pone cada hallazgo en una clase:
  - TODO legítimo;
  - hueco del diseño;
  - hueco del generador;
  - hueco de la puerta;
  - decisión del agente.

  Cada corrida se registra en `docs/corridas/`.
- **R6 — la skill `harden-feel-react`.** Recoge el ciclo y `references/fix-loop.md`.
- **R7 — primer ciclo.** Control sobre `offering`, cuyas 4 excepciones eran los huecos de I16, y un diseño nuevo con varias páginas: las tres apps reales tienen una sola.

| Incremento | Estado | Notas |
|---|---|---|
| R1 — medir | hecho | `src/lib/todos.js` (29 tipos, `test/todos.test.js`), `scripts/coverage.js` (`npm run coverage`), `react-check --app/--workspace/--report`, `fixtureWorkspace({ source, app })` en `test/helpers.js`. Línea base sobre `store`: 152 de 242 rasgos con sonda y 1 de 28 tipos de TODO emitidos (`custom-section`) |
| R2 — sondas sintéticas | hecho | `forms-edge`, `contract-edge` y `shell-edge` en `fixtures/workspace` (scripts de montaje con la CLI). `test/probes.test.js` fija el inventario de TODOs y lo emitido que las hace compilar; `test/probes.accept-known.json` lista los casos de aceptación que dependen de un TODO, y `react-check` falla si aparece otro o si uno de ellos pasa. Cobertura: 197 de 242 rasgos y 19 de 29 tipos de TODO. Los 10 tipos que faltan son de `needs`, que no pasa `--ready`, o de diseños que el validador ya para. Huecos F1–F14, abajo |
| R3 — redes en la nube | hecho | `scripts/cloud-runs/` (port reducido de keel-system): `nets.js` con catálogo derivado del repo (`unit`, `react` por app de la fixture, `expo`), `provision-sandbox.sh` (Node 24, Chromium, EAS CLI) y `run-net.sh`; tests en `scripts/cloud-runs/test/`; guía en `CORRIDAS-EN-LA-NUBE.md`. La tanda completa (8 redes) tarda unos 6 min, frente a más de una hora en serie en local. Destapó un test que suponía `@feel-system/ui` compilada, que `expo-check` pide EAS CLI global y la API de Expo (dominios añadidos a la política), y F15 |
| R4 — corrida en la nube | se retoma en `PLAN-FEEL-ASTRO.md` (N1–N3, 2026-12-26) | **Decisión del usuario (2026-12-17): los sandboxes solo para checks y tests; nada de corridas del agente en la nube.** Una corrida real se genera en local con MCP y se clasifica su proyecto. Queda en el repo, sin usar: `scripts/cloud-runs/cloud-runs.js` (launch/status/watch/fetch/score/remove), `provision-run.sh`, `judge-run.sh` (las puertas sin el agente y la huella con git) y `lib/scorecard.js`. Figma por el secreto `api-figma-com` de sbx (`api.figma.com` en la política). Primera corrida: `offering` |
| R5 — clasificar y registrar | hecho | agente `.claude/agents/feel-run-classifier.md` (contexto limpio, rúbrica de cinco clases) y `docs/corridas/README.md` (etiquetas fijas) |
| R6 — skill | hecho | `.claude/skills/harden-feel-react/` (el ciclo, sus tres reglas y `references/fix-loop.md`) |
| R7 — primer ciclo | en curso | Ciclo de `offering` cerrado en local con MCP (`docs/corridas/2026-12-17-offering-control.md`): puertas en verde sin el agente, página 0,991, sin huecos nuevos tras F16–F20. Falta un diseño nuevo de varias páginas (navegación, layouts compartidos, rutas con parámetros) |

**Huecos del generador (F<n>)**, con la sonda que los destapó. Todos dejaban un proyecto «listo» que no compilaba, no
pasaba sus puertas o no pasaba la aceptación con las vistas sembradas, salvo F1. Cada uno tiene su prueba y su sabotaje.
- **F1** (`contract-edge`): un `TODO(feel)` dentro de un objeto literal salía con una coma colgando. Lo arregla `literalEntry` en `pages.js`; lo prueba `probes.test.js`.
- **F2** (`shell-edge`, feel-core): `feel contract fake` escribía el cuerpo plano.
  - Un fragmento con `prefix` daba `"shipping.street"` en lugar de `{ shipping: { street } }`.
  - `group`, `repeater`, `multiselect` y `daterange` salían como texto.
  - El formulario y su contrato no casaban (`CHK-FORM-FIELD`).
  - Lo prueba `provisional.test.js`.
- **F3** (`forms-edge`, `contract-edge`): un campo obligatorio en el contrato y condicional en el formulario (`required` o `visible` con condición) no compilaba.
  - `fake` además lo hacía obligatorio en el contrato.
  - Ahora `fake` solo marca obligatorio lo que lo es siempre.
  - El generador envía el cuerpo tipado como el contrato, con el TODO `body-required`.
  - `CHK-FORM-FIELD` avisa.
- **F4** (`forms-edge`): `feel:check` tomaba por color crudo el `default` de un campo `type: color` de un archivo generado. La regla `theme` ya no mira los colores de los `@generated`; feel-expo, igual.
- **F5** (`contract-edge`, feel-core): una colección en un sobre con el array opcional (`data?`) no compilaba. `successResponse` da los `required` de primer nivel (`responseRequired` en el modelo), y las filas llevan `?? []` solo si hace falta.
- **F6** (`contract-edge`): unas opciones de select cuya lectura no trae colección dejaban la query sin leer. Ya no se emite.
- **F7** (`shell-edge`): con `routing.notFound`, el router importaba `NotFoundView` sin usarla.
- **F8** (`shell-edge`): con `token.storage: cookie`, el login y el refresh guardaban `data` sin leerla.
- **F9** (`shell-edge`): con varios idiomas, una entrada de navegación con feature perdía el tipo de `to`. Ahora lleva `satisfies NavigationItem`.
- **F10** (`forms-edge`): el test de humo de una página usaba `findByText`, y fallaba si dos secciones pintan el mismo dato. Ahora usa `findAllByText`.
- **F11** (`forms-edge`): el `RadioGroup` sembrado no tenía nombre accesible y la aceptación no encontraba el campo. Ahora lleva `role="radiogroup"` con `aria-label`, como `Rating` y como en feel-expo.
- **F12** (`forms-edge`, feel-core): la aceptación escribía texto en un `input type="color"`. `color` es ahora un tipo de valor (`fieldRules`) y la aceptación le da un hex.
- **F13** (`shell-edge`, feel-core): las capturas y la puerta de fidelidad abrían sin sus flags una página con `feature` apagada por defecto.
  - La captura retrataba el «no encontrado», y la de su modal no encontraba el botón.
  - Ahora el plan de cada página lleva sus `features`, y `design:screens` y `design:fidelity` las fijan antes de cargar, como la aceptación.
- **F14** (`forms-edge`, feel-core): `chooseFirst` y `chooseNext` de la aceptación web solo sabían de `<select>`, y un grupo de radios no se podía elegir. Ahora marcan su radio, como el dialecto de feel-expo.
- **F15** (red `expo-check` en la nube, feel-expo): el proyecto Expo no tenía `preaccept`. En un equipo sin Chromium en caché, la aceptación no arrancaba: en local pasaba porque feel-react ya lo había descargado. Ahora lleva `preaccept` y `predesign:screens`, como feel-react.
- **F20** (corrida local de `offering`, feel-core): un éxito sin nada a la vista (`on.success: {}`, o un `reload` sin colección que mirar) pasaba `--ready`, el generador no emitía nada y la aceptación esperaba un aviso genérico que ningún generador emite. Ahora el servidor de mocks registra lo pedido (`GET /__feel/requests`) y la aceptación comprueba que la operación llegó (`mocks.sent`). Lo ejerce la sección `newsletter` de `forms-edge`; con el arreglo, la app real pasa 7 de 7.
- **F16** (corridas de `offering`): un campo `array<string>` se pintaba con `JSON.stringify`. Ahora `formatValue` lo lee como lista («a, b, c») y `FormattedValue`, sembrado, pinta un elemento por línea. Lo prueba `common.test.js`, y también el test del proyecto generado.
- **F17** (corridas de `offering`): las opciones de un select que vienen de una operación solo conservaban `value` y `label`, y el agente volvía a pedir la prima y el icono. Ahora cada opción lleva su fila (`row`), y la vista lee de ella lo que muestre. El golden lo fija.
- **F18** (corridas de `offering`): el agente añadía la fuente a `package.json`, que es del generador, y cada `--refresh` daba conflicto. Ahora las convenciones, el builder y el revisor de código dicen que la fuente se carga desde `theme.css` y que una dependencia nueva es `blocking`. Lo prueba `agent.test.js`.
- **F19** (corridas de `offering`): el menú abierto de un select, con nodo en el frame, nunca estaba en pantalla, y la puerta lo daba por ausente. Ahora, si un ancla no está, la puerta abre uno a uno los controles desplegables de la página (`aria-haspopup`, `role="combobox"`) hasta que aparece, y lo mide. Sobre la copia de `offering` mide el menú y destapa diferencias que la excepción escondía (184 px de ancho frente a 324). El builder pone el ancla en el propio menú.
- **F21** (`contract-edge`): una sección `custom` con `operation` no tenía hook. El componente sembrado era `null`, y la aceptación ya le pedía el aviso de error, el vacío y sus acciones: no podía pasar. Ahora su hook se genera (`data`, y `rows` si es una colección), la ruta la precarga y el componente sembrado lo usa con su título, acciones, vacío y `visible`. La ejerce la página `stock/board`.
- **F22** (revisión del código): un `custom` podía quedarse como se sembró sin que fallara ninguna puerta. Ahora `feel:check` avisa y `feel:check -- --complete [módulo]` falla. Lo usan la puerta de cada módulo, las finales y el juez de las corridas. A secas solo avisa: un proyecto recién generado tiene sus stubs, y al construir un módulo los demás aún no están dibujados.

## El visor como plano (V1–V5)

El desarrollador tiene que ver en el visor las decisiones con las que quedará el proyecto, y la implementación tiene
que reflejarlas. El visor leía el YAML por su cuenta y callaba campos, reglas, condiciones, accesos y todo lo del
proyecto; nada ligaba lo visto con lo generado.

| Incremento | Estado | Notas |
|---|---|---|
| V1 — plano | hecho | `feel-core/src/gen/blueprint.js` (`appBlueprint`: decisiones con su motivo, de `buildAppModel`), `feel-react/src/lib/plan.js` (`projectPlan`, de los archivos de `scaffoldApp`), `feel-core/src/lib/plans.js` (`.preview/plan/<generador>.json` con la huella del diseño), `feel-react plan`; `build` también lo deja |
| V2 — visor | hecho | `feel-core/src/lib/preview-project.js`: vista **Proyecto** y panel «Cómo se construye» de cada página. `feel-react/test/plan.test.js`, sobre las 4 apps de la fixture: todo valor del spec sale en el visor, y los archivos previstos y sus dueños son los generados |
| V3 — aprobación | hecho | `feel approve` (`feel-core/src/gen/approval.js`) guarda las decisiones en `specs/<app>/approval.json`; `gateDesign` avisa si nunca se aprobó y se detiene si cambiaron (`--accept-unapproved`), en feel-react y feel-expo; el visor lista los cambios |
| V4 — puerta de estructura | hecho | Anclas en todos los layouts, regiones y secciones, con o sin Figma. `accept/structure.gen.json` + regla `structure` de `feel:check` (archivos, anclas, hooks, nada fuera del plano) y un caso por página y modal en `npm run accept` (`feel-core/src/gen/structure.js`: layout, lado del outlet, presencia, orden, anidación, pestañas, secciones vacías) |
| V5 — vuelta al visor | pendiente | cada nodo: cumplido, desviado o pendiente, con su captura y su prueba |

- **El plan no se describe aparte:** sale de los mismos archivos que `build` escribe. Una segunda lista se desviaría.
- **Una clave que el visor no conoce sale en crudo**, con su nombre del DSL. Así el visor no puede callar una novedad.
- **La huella es del texto del diseño** (YAML y contratos): un comentario también caduca el plan. Repetirlo cuesta segundos.
- **Se aprueban las decisiones, no una huella:** así se dice qué cambió. Se compara el significado (ni comentarios, ni
  orden de claves, ni `status`). Subir `BLUEPRINT_VERSION` si cambia la forma de lo aprobado: la aprobación vieja avisa,
  no bloquea.
- **Sin excepciones en la puerta de estructura:** si el frame pide otro orden, se corrige el diseño y se aprueba. En
  las regiones solo se exige su lado del outlet (una barra lateral puede ir antes o después de la cabecera).
- **Lo que la puerta no ve:** el contenido de una sección `custom` o `content` (puede quedarse vacía: es su `TODO(feel)`),
  una sección con `visible` o `feature` que no aparece, y los modales que no abre una acción de la página ni tienen
  `route` (de esos, solo la parte estática).
- feel-expo comparte la aprobación, pero no la puerta de estructura: sus vistas no llevan anclas.
- feel-expo aún no tiene `plan`; el visor ya admite varios.

## Verificación

- `npm test -w @feel-system/feel-core` y `npm test -w @feel-system/feel-react` (node:test): modelo neutral,
  gate, materialize/refresh/prune, snapshot (golden) de lo emitido para la fixture, ausencia de clases
  dinámicas y de colores crudos en lo emitido, test de harness sin `.claude/` literal.
- `npm run react-check -w @feel-system/feel-react` (con red): genera la fixture en una carpeta temporal,
  `npm install`, `tsc --noEmit`, `eslint`, `feel:check`, `vitest run`, `vite build`, y una prueba Playwright de
  humo contra MSW (navegar, ver tabla, enviar formulario, confirmar borrado, toast).
- Carga perezosa comprobada sobre el `dist/` (manifiesto de Vite): un chunk por módulo, el chunk de entrada no
  contiene código de `modules/`, ningún chunk de módulo importa otro, y presupuesto de tamaño del shell.
- Cancelación HTTP: test con MSW de respuesta lenta que verifica que cambiar de página aborta la petición.
- Manual: `feel-react build specs/<app>` en un workspace real → `cd apps/<app>-react && npm run dev` y
  revisar en el navegador que solo el tema define colores (y, si el diseño tiene modo oscuro, el cambio de tema).

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| I0 — núcleo neutral `feel-core/src/gen/` | hecho | `model.js`, `gate.js`, `materialize.js`, `stack.js`, `naming.js`; tests en `packages/feel-core/test/gen.test.js` |
| I1 — paquete y proyecto que arranca | hecho | `packages/feel-react`: CLI `build`/`check`, scaffold de proyecto, shell, tema, router, layouts y páginas sembradas; `npm run react-check` en verde (typecheck, lint, test, build, carga perezosa) |
| I2 — capa de API | hecho | `src/scaffold/api.js` (+ `common/lib/http.ts`) y `mocks.js`; muestras neutrales en `feel-core/src/gen/samples.js`; contrato de prueba en `packages/feel-react/fixtures/`; `react-check` comprueba además worker en `dist/` y MSW fuera del shell |
| I3 — `common`: componentes y secciones | hecho | `src/scaffold/common.js` (`COMPONENTS` → `*.variants.ts` + `catalog.json`; `styleToVariants`, `resolveComponent`), `sections.js` (un renderer por tipo); stores toast/confirm montados en providers; tests en `test/common.test.js` y `src/test/common.test.tsx` del proyecto |
| I4 — páginas | hecho | `src/scaffold/pages.js`: `use-<page>.gen.ts` (un hook por sección), vista sembrada que compone `common/sections`, `messages.gen.ts` con todos los textos, stubs `custom`, `common/lib/form-schema.ts`; router con `validateSearch` (filtros, página, pestaña) y `loader` con `ensureQueryData`; test de humo `src/test/pages.test.tsx`; fixture con detalle + pestañas + filtros |
| I5 — evolución | hecho | `feel-core/src/gen/evolution.js` (`designSnapshot` en el manifiesto, `diffDesign`); `materialize.js` refresca semillas intactas, avisa de semillas cambiadas (`reseeded`) y poda huérfanos intactos de cualquier dueño; `feel-react/src/lib/evolution.js` añade entradas a `EVOLUTION.md`; `check` las muestra; tests en `test/evolution.test.js` |
| I6 — payload del agente y puertas | hecho | `src/scaffold/agent.js` (skill sintetizada con la tabla de unidades, contexto por harness, docs en `docs/feel/`), `assets/agents/feel-react-{builder,code-reviewer}.md`, `assets/docs/`, `assets/project/feel-check.js` → `npm run feel:check` / `feel:catalog`; `src/test/render-route.tsx` compartido; `react-check` pasa `feel:check`; tests en `test/agent.test.js` |
| I7 — fixture y red de verificación | hecho | `fixtures/workspace` (`store`, 3 módulos) y `npm run react-check` |
| I8 — aceptación derivada del spec | hecho | `feel-core/src/gen/{acceptance,mock-server}.js`, `feel-react/src/scaffold/accept.js`; `react-check` ejecuta `npm run accept` (33 casos en la fixture) en lugar del humo; fase de verificación y arbitraje en la skill |
| I9 — verificación visual contra Figma | hecho | `screensPlan` en `feel-core/src/gen/acceptance.js` → `accept/design-screens.gen.ts` + `design-screens.gen.json` (unidad → frame → captura), `npm run design:screens` (proyecto Playwright `screens`, ancho `FEEL_SCREEN_WIDTH`); agente `feel-react-design-reviewer` con rúbrica; fase 7 de la skill (2 ciclos visuales); `react-check` comprueba que salen las capturas |
| I10 — orquestación por módulo | hecho | `workUnits` en `feel-react/src/scaffold/agent.js` (shell + módulos en orden de navegación, tandas de 6 páginas); skill secuencial: constructor → revisión de código → puertas del módulo → revisión de diseño, por unidad; el constructor sin `commonRequests` (`commonChanges`); `design-screens.gen.json` con `module` |
| I11 — contratos provisionales | hecho | `feel contract fake` (feel-core `src/lib/provisional.js`): contrato derivado de las demandas, marcado `x-feel-provisional`; `CHK-CONTRACT-PROVISIONAL` (aviso, no bloquea `--ready`); `feel needs` lo deja como propuesta en `API-NEEDS.md`; `feel contract add` sobre él compara y guarda `provisional.openapi.yaml`; `/feel-sync-contract` remapea; la foto del diseño sigue los contratos y `EVOLUTION.md` gana "Contracts"; la fixture `store` usa un servicio provisional (`reviews`) |
| I14 — robustez | hecho | `CHK-FIGMA-TEXT` (`feel-core/src/lib/figma-texts.js`, compartido con la tipografía de la puerta), guía de `custom` en `/feel-design`, regla `hidden-text` y aviso de peso en `feel-check.js`, emparejado por `textCase` y posición y métrica `overflow` (`fidelity.widths`) en `gen/fidelity-runner.ts.txt`, `vite.feel-media.ts` + `mocks/feel-media/`, poda de carpetas vacías en `gen/materialize.js`, `exportChoice` en `commands/figma.js`. Probado sobre una copia de `feel-test`: el preview avisa de las tres notas, `feel:check` marca los tres escondites y los tres recursos pesados, el pie pasa sin la excepción y `overflow` falla a 390 px nombrando la cabecera, «Filter» y «Show All» |
| I15 — tema único y disparador de modales | hecho | `theme.dark` opcional (`gen/model.js`, plantilla de `feel new`, `/feel-design`), `scaffold/theme.js` con un solo tema, payload del agente condicionado al modo oscuro (también en feel-expo: `tokens.ts`, `ThemeProvider`, `userInterfaceStyle`, splash), `CHK-MODAL-OPENER` y `notes` de modal en `validate-app.js`. Probado sobre una copia de `feel-test/data-client` sin `theme.dark`: un solo tema, typecheck, lint, build y `feel:check` en verde |
| I16 — la puerta mide lo que excusaba | hecho | `gen/fidelity.js` con `parseFigmaUrl`, tramos de estilo en `lib/figma-texts.js` (`runs`, caché v4) y en la tipografía del runner, `open.goto` en `screensPlan` (capturas y puerta), altura y similitud de un modal desplazable en `gen/fidelity-runner.ts.txt`, `CHK-FIGMA-STATE` y `CHK-FIGMA-MODAL` en `lib/preview.js`. Probado sobre una copia de `feel-test/offering`: el preview avisa del menú abierto y del drawer que cita la pantalla, y el plan mide los tres drawers, el aviso y el formulario con los pesos reales |
| I13 — fidelidad medida | hecho | `feel contract examples` (`feel-core/src/lib/design-examples.js`), `/feel-media` en `gen/model.js` + `mediaFiles` (react y expo), `feel figma export` (`commands/figma.js`), puerta en `lib/design-frames.js` + `gen/fidelity.js` + `gen/fidelity-runner.ts.txt`, anclas en `pages.js`/`layouts.js`, regla `fidelity` de `feel-check.js`; guía de builder, revisor y skill; tests en `feel-core/test/{design-examples,fidelity}.test.js` y `feel-react/test/fidelity.test.js`. Probada sobre `ecomerce`: suspende hero, cabecera, marcas, banner, Instagram y pie (similitud 0,30–0,56) y aprueba las rejillas con las fotos del diseño (0,74–0,78) |
| I12 — skills de la pila | hecho | `assets/skills/{feel-ui,feel-react-data,feel-react-routing,feel-react-forms,feel-react-state}`, `STACK_SKILLS`/`stackSkills` y tokens de versión en `src/scaffold/agent.js`; `src/scaffold/ui-classes.js` → `docs/feel/ui-classes.md`; builder y revisores aplican «clase de feel-ui antes que utilidades»; tests en `test/agent.test.js` |

## Decisiones tomadas durante la implementación

- **ESLint 9.39, no 10**: `eslint-plugin-jsx-a11y` 6.10 no admite ESLint 10.
- **TypeScript 6.0.3, no 7**: `typescript-eslint` 8.73 exige `<6.1`.
- **React Compiler en Vite 8**: `@vitejs/plugin-react` 6 + `@rolldown/plugin-babel` con `reactCompilerPreset()`.
- **Split por ruta con `lazyRouteComponent`** (opción `component` de `createRoute`) en vez de `createLazyRoute(id)`:
  mismo corte de chunk sin depender de los ids de ruta bajo layouts sin path. El código de un módulo solo se importa
  desde esos `import()`; la verificación es "el chunk de entrada no contiene código de `modules/`".
- **Rutas centralizadas** en `src/app/router.gen.tsx` (no un `routes.gen.tsx` por módulo): TanStack Router necesita
  el árbol entero para tipar `Link`; las páginas siguen en chunks propios vía `lazyRouteComponent`.
- **Nombres de los temas** en `src/common/lib/themes.gen.ts` (no en `app/`): `common` no puede importar `app`.
- `src/main.tsx` no es un elemento de `eslint-plugin-boundaries` (los elementos son carpetas, no archivos).
- **`env.ts` en `src/common/lib/`**, no en `app/`: `api` y `common` lo necesitan (base URL) y no pueden importar `app`.
- **Solo se emiten las operaciones que el diseño usa** (queries, mutaciones, claves, mocks); el contrato entero
  queda en `schema.gen.d.ts`. Tipos de cada operación en `types.gen.ts` (evita el ciclo keys ↔ queries).
- **`openapi-typescript` 7.13 en el generador con `typescript` 5.9** (su peer exige `^5`); el proyecto usa TS 6.
- **MSW 3**: imports por entrada (`msw/http`, `msw/utils/delay`), `onUnhandledFrame` en vez de `onUnhandledRequest`,
  y el plugin `msw/vite` + `virtual:msw` en `main.tsx`: sirve el worker en dev y lo emite en el build (no hay
  `public/mockServiceWorker.js` ni `msw init`). `msw` es dependencia de runtime: un build con `VITE_API_MOCKS=true`
  sirve mocks.
- **`fetch` resuelto en cada llamada** (`createApiClient`): los clientes se crean al cargar el módulo y MSW parchea
  `fetch` después; el timeout se combina con la señal de Query (`AbortSignal.any`).
- Pendiente: `select` de campos por sección. Los mocks con estado (crear → aparece en la lista) llegaron con I8
  (`gen/mock-server.js`).
- Vendors en chunks separados (`scaffold/project.js`: react, tanstack, zod y forms); `react-check` comprueba que los
  tres primeros están en el shell y forms solo en las páginas.
- **Variantes y vistas de `common` son del agente (sembradas)**; stores, `format.ts`, `record.ts`, `section-types.ts`,
  `AsyncBoundary` y `catalog.json`, del generador. `catalog.json` refleja las variantes iniciales: una vez editados, los
  `*.variants.ts` mandan (I6: `feel:check` compara catálogo y variantes reales; ver más abajo).
- **`COMPONENTS` (en `common.js`) es la única fuente** de variantes y catálogo; un test comprueba que toda clase de
  feel-ui usada existe en `packages/feel-ui/src`.
- Claves de variantes con nombre (`columns: two|three`), no numéricas: cva tiparía `"2"` y el default `2` no casaría.
- Controles con `ComponentProps<'input'>` (no `InputHTMLAttributes`): el `ref` de `register()` llega al elemento nativo.
  `Rating` usa `stars`, no `max` (choca con el `max` de `register()`).
- `FormSection<Values, Output>` recibe `UseFormReturn<Values, unknown, Output>` (entrada ≠ salida con Zod `coerce`) y lee
  errores con `useFormState` (no `formState` directo: React Compiler).
- `chart` es un `BarChart` SVG sin dependencias (colores con `fill-primary`…); si el diseño pide más, librería perezosa.
- `react-hook-form` 7.92.0 entra ya en el catálogo (lo usa `FormSection`).
- **I4: un hook por sección, no uno por página**: cada sección con datos lee con `useSuspenseQuery` dentro de su
  `AsyncBoundary`, así una sección que carga o falla no bloquea el resto. Las secciones de un modal reciben
  `{ close }`; las de pestañas, igual que las de la página.
- **Loader y hook comparten la expresión de la query**: el generador emite el mismo texto (`listProductsQuery({ query:
  { q: search.q } })`) en `router.gen.tsx` y en el hook, así la clave de caché coincide. El router importa por ello
  `api/<servicio>/queries.gen` (y zod) en el shell; los módulos siguen fuera. Si un parámetro no se puede resolver,
  la página no tiene loader y el hook lleva un `TODO(feel)`.
- **Hooks de ruta sin importar `app/`**: `getRouteApi('<routeId>')` (id con el layout sin path delante,
  `/layout-app-main/catalog`) da `useParams`/`useSearch`/`useNavigate` tipados respetando las fronteras.
- **Search params de la página** = `params` `in: query` + referencias `query.<x>` + filtros (`z.string().optional()`) +
  `<sección>Page` (`z.number().int().positive().optional().catch(undefined)`) + `<sección>Tab`. Los filtros se
  aplican al enviar su formulario (no en cada tecla) y reinician la página.
- **Parámetros implícitos**: si un `params` no lo declara, un path param se toma de la ruta (`:id`) o de la fila
  (`item.id`), un query param de un search param con el mismo nombre y `page`/`pageNumber` de la paginación. Los
  valores de texto (ruta, URL) se convierten al tipo del contrato (`valueKind` en el modelo neutral).
- **Colecciones en la respuesta** (`collectionOf`, neutral): array entero o la propiedad array de un sobre
  (`items`, `data`, `results`…); `totalPages`/`pageCount` da el total; si no lo hay, "siguiente" queda activo mientras
  la página traiga filas (TODO). `pagination: infinite` se genera por páginas con TODO.
- **Formularios**: `zodResolver` infiere entrada/salida (`useForm` sin genéricos); helpers `text()`, `number(rules)`,
  `choice(enum)`, `optional(schema)` en `common/lib/form-schema.ts` (un input vacío es `undefined`, nunca `''`). Enum
  del contrato → `choice`; entero → `.int()`; `match` → `refine`. Mensajes por defecto en `common/messages.ts`
  (`required`, `invalid`, `mismatch`); los de longitud/rango son los de Zod (localizables con `z.config`). `file` queda
  como `z.any()` con TODO. `@hookform/resolvers` 7.0.4.
- **Outcomes**: orden reload → toast → alert → close → navigate; un error sin `on.error` muestra el toast genérico.
  `confirm` de un `DELETE` usa tono `error`. Una acción con `access` devuelve `visible` por roles.
- **Claves de acción** en inglés aunque el `label` sea de la app: `id`, si no `operationId` (`deleteProduct`),
  `go<Página>`, `open<Modal>`, `submit`.
- **Intermitencia vista una vez** (Vitest 5.1 + jest-dom 7.0): en un `react-check` limpio, `toBeInTheDocument` no
  estaba registrado ("Invalid Chai property") pese a `import '@testing-library/jest-dom/vitest'` en el setup; no se
  reprodujo en 7 ejecuciones más (también con caché fría). Los tests generados no dependen de matchers de jest-dom;
  si vuelve, registrar los matchers explícitamente (`expect.extend(matchers)`) o quitar jest-dom.
- **I5: la foto del diseño vive en `feel-generated.json`** (`snapshot`: hash por módulo, layout, página y sección,
  con ruta, acceso y layout en claro), no en el spec. El hash de una sección excluye las secciones de sus pestañas:
  cambiar una pestaña no marca a su contenedor. Un manifiesto sin foto (anterior a I5) solo da cambios por archivo.
- **Semillas intactas = del generador**: un archivo del agente idéntico a su semilla se actualiza con `--refresh` y
  `--prune` lo borra si queda huérfano. El manifiesto guarda `seed` (hash de la última semilla propuesta) aparte de
  `sha256`, así una semilla cambiada bajo el trabajo del agente se avisa una sola vez (`reseeded`).
- **Huérfanos editados** siguen en el manifiesto mientras existan (antes se olvidaban tras el primer `--prune`).
- **`EVOLUTION.md` es del agente y acumulativo**: no está en el manifiesto; cada refresh con algo que revisar añade
  `## Refresh <fecha> — feel-react <versión>` al final; un refresh sin cambios no escribe. Lo borra el agente.
- **I6: `feel-react-builder` con `tools: all`** (nuevo en `harness.js` de feel-core): el nombre de las herramientas del
  MCP de Figma depende de cómo se instaló, así que una lista cerrada lo dejaría sin ellas. En Claude Code se omite
  `tools`; en opencode no se emite el mapa. Sigue siendo hoja (`spawns: false`).
- **Unidades con columna de archivos**: tema, layout, página o `common`. Las páginas y layouts corren en paralelo y no
  tocan `src/common`; lo que necesitan de ahí lo piden en `commonRequests` y una unidad `common` lo aplica en serie.
- **`catalog.json` pasa a ser del agente**: `npm run feel:catalog` lo reescribe desde los `*.variants.ts` reales
  (parser de literales sin dependencias: `scripts/feel-check.js` corre con `node` a secas, también en los tests);
  `feel:check` falla si discrepan o si falta un componente de `common`.
- **`feel:check` solo vigila los generados con cabecera `@generated`**: `package.json` y las configuraciones son del
  generador pero `npm install <pkg>` los edita; un refresh los reporta como conflicto.
- **Tests de página del agente en `src/test/pages/<módulo>/<página>.test.tsx`** con `renderAt(path, { user })` de
  `src/test/render-route.tsx` (generado): un módulo no puede importar `src/test` por las fronteras.
- **I8: los loaders usan `prefetchQuery`, no `ensureQueryData`**: lo destapó la aceptación. Con `ensureQueryData` una
  lectura que fallaba tumbaba la ruta entera (las pruebas de error pasaban por la alerta de la ruta, no por la de
  la sección); ahora el error queda en el `AsyncBoundary` de su sección, como decidió I4.
- **I8: el servidor de mocks de aceptación es HTTP y no MSW**: así atiende también peticiones hechas en el servidor
  (SSR, islas de Astro) y la misma prueba vale para cualquier generador. MSW sigue para `npm run dev` y vitest.
- **I8: localizar un campo por su label sin la marca de obligatorio** (`field()` en `accept/feel.gen.ts`): el `*`
  va en un `span aria-hidden`, pero `getByLabel` lee el texto del label.
- **I9: el `BarChart` sembrado tenía la altura atada al ancho** (`viewBox` 100 × filas con `h-auto`): a 1280 px cada barra
  medía ~250 px. Lo destapó la primera captura de `npm run design:screens`; ahora la altura es fija (`height` del SVG, 28 px
  por barra) y solo se estira el ancho. La aceptación funcional no podía verlo: el título y los datos estaban.
- **I10: secuencial por módulo y no en paralelo por página**: lanzar en paralelo no cambia el coste, cambia el tiempo.
  Lo que cuesta es el número de agentes (cada uno relee docs, catálogo y Figma). Un módulo comparte componentes y
  sección de Figma; el contexto se acota partiendo los módulos de más de 6 páginas.
- **Nombres de los agentes por su rol**: `feel-react-builder` (constructor, el único que escribe código),
  `feel-react-code-reviewer` (revisión de código, contra las convenciones) y `feel-react-design-reviewer` (revisión
  de diseño, contra Figma); antes `compose`, `review` y `verify`, que se confundían con la aceptación. Las capturas
  son `npm run design:screens` (`accept/design-screens.gen.*`, proyecto Playwright `design-screens`).
- Docs y payload del proyecto **en inglés**, como el código; la skill y los agentes se leen dentro del proyecto.
- **I12: las convenciones siguen en `docs/feel/`, y las skills las enlazan.** Moverlas dentro de las skills las habría
  repartido entre `.claude/` y `.opencode/` y habría obligado a `architecture.md` a citar rutas de harness. La skill
  aporta lo que una doc no puede: que se cargue sola. El detalle se queda en una sola fuente neutral.
- **I12: las clases sin wrapper se escriben directas en la vista** (`navbar`, `footer`, `menu`, `collapse`, `join`…):
  no tienen variantes ni estado que justifiquen un componente. La causa de que `ecomerce-react` las rehiciera con
  utilidades era que el agente solo conocía feel-ui a través de `catalog.json`.
- **I12: `ui-classes.md` sale del CSS fuente de feel-ui** (`src/components/*.css` en este repo; las hojas compiladas
  en un paquete instalado) y no de `class.json`: este se queda fuera del paquete publicado y mezcla clases de otros
  componentes (`btn` dentro de `menu`).
- **I13: la fidelidad se mide además de juzgarse** (matiza I9). Con los mocks llevando el contenido del frame, la
  captura y el render son comparables. Se mide por sección (geometría, imágenes, SSIM en grises a 64 px de ancho
  + color medio), no píxel a píxel: tolera fuentes y antialiasing. Umbrales por defecto calibrados en `ecomerce`:
  similitud ≥ 0,6 por ancla y ≥ 0,55 la página, geometría ±max(24 px, 10 %), altura de página ±15 %. El orden
  solo se compara entre anclas que no se solapan en el frame (un hero que envuelve la cabecera).
- **I13: anclas `display: contents`** en las vistas sembradas: marcan la sección sin crear caja; el runner mide la
  unión de las cajas de sus hijos.
- **I13: `feel contract examples` solo en provisionales**: los ejemplos de un contrato real son del backend. El
  reparto de textos es genérico (enum, números con el tachado al precio anterior, el texto que cambia entre
  registros como nombre; los ocultos solo si no hay visibles), sin nombres de dominio.
- **I13: el render de los frames se cachea en `specs/<app>/.preview/fidelity/`** (no se versiona): `check` y una
  build sin token usan lo guardado, o lo de `feel preview --figma`; sin nada, la página queda sin frame y la
  puerta la salta diciéndolo.
- **I13: tipografía por texto, no por sección**: se comparan solo los textos del nodo que la pantalla enseña igual
  (sin distinguir mayúsculas; un texto que el spec corrigió no se compara). El color se mezcla sobre blanco con su
  opacidad a los dos lados: en Figma, la del relleno y la de las capas que lo contienen; en el navegador, con un
  canvas, que convierte también `oklch()` y los colores translúcidos del tema. Así, un negro al 60 % y un gris del
  tema se comparan por cómo se ven.
- **I13: umbrales en el spec, no en `feel-stack.json`**: `feel-stack.json` vive en el proyecto, al alcance del agente
  que la puerta juzga, y `app.feel.yaml` es del diseñador.
- **I13: modales y pestañas contra su propio nodo**: el frame de la página enseña la primera pestaña y ningún modal,
  así que cada estado se compara con el render de su nodo (un modal también con sus secciones dentro, y una sección
  de pestaña sin su posición x, porque su nodo no tiene contexto de página).
- **I14: `overflow` sin comparar con el frame**: el diseño suele traer solo escritorio. A otros anchos no hay
  referencia, pero sí un mínimo objetivo: nada se sale de la ventana. Los anchos los decide el diseñador
  (`fidelity.widths`).
- **I14: `hidden-text` solo para `sr-only` con `aria-hidden`**: `sr-only` a secas es texto para lectores de pantalla y
  es legítimo. Con `aria-hidden` no lo percibe nadie, así que solo puede servir para engañar a un test.
- **I14: las imágenes de los mocks, fuera de `public/`**: `public/` se copia entero a `dist/`. Un plugin de Vite las
  sirve donde hacen falta (dev y `vite preview`, que es donde corren la aceptación y la puerta) y solo un build con
  mocks las emite.
- **I15: sin `theme.dark`, un solo tema**: un modo oscuro que el diseño no tiene obliga al agente a inventar colores y
  a dibujar lo que nadie ha revisado. Es una decisión de diseño: se declara en `app.feel.yaml` cuando el Figma la trae.
  Cambia el valor por defecto (antes `feel-dark`); los workspaces creados antes lo tienen declarado y no cambian.
- **I16: una excepción de la puerta es una pista sobre la herramienta**: si el agente excusa una medida porque la
  puerta lee mal el frame (estilo base, scroll, un estado), se arregla la lectura, no se relaja el umbral. Un modal
  sin acción se mide por su dirección, en lugar de pedirle al spec una acción que no existe en la pantalla.
- **F21: qué lee un `custom` es neutral** (`customReadOf`, en `feel-core/src/gen`): `@feel-system/ui` tiene que servir en
  cualquier framework, también en Angular, así que sigue siendo solo CSS y cada generador escribe su componente sobre la
  misma regla. Sin operación de lectura, `custom` sigue siendo un stub vacío: el generador no tiene nada que deducir.
