# @feel-system/feel-react

CLI `feel-react`: genera `apps/<app>-react/` desde un diseño feel validado (`feel validate --ready`). El
proyecto es una SPA que arranca: React 19, TanStack Router y Query, Zustand, React Hook Form + Zod y
`@feel-system/ui` sobre Tailwind CSS 4. Plan e incrementos: [`PLAN-FEEL-REACT.md`](../../PLAN-FEEL-REACT.md).

```bash
feel-react plan specs/<app> --open    # no genera: enseña en el visor cómo quedará el proyecto
feel-react check specs/<app>          # no escribe: ¿es generable? ¿qué cambiaría?
feel-react build specs/<app> --ui vendor   # desde el workspace (vendor: mientras @feel-system/ui no esté en npm)
feel-react build specs/<app> --refresh [--prune]
cd apps/<app>-react && npm install && npm run dev
```

| Opción | Qué hace |
|---|---|
| `--refresh` | Actualiza un proyecto ya generado: reescribe los archivos del generador que nadie tocó. |
| `--prune` | Con `--refresh`: borra también las semillas del agente sin tocar que el diseño ya no produce. Los archivos del generador que ya no produce y nadie tocó se borran siempre. |
| `--force` | Reescribe también los archivos del generador tocados a mano. |
| `--defaults` | No pregunta el stack (`feel-stack.json`). |
| `--accept-unready` | Genera un diseño que no pasa `--ready`; queda estampado en `feel-generated.json`. |
| `--accept-unapproved` | Genera un diseño que cambió después de `feel approve`; también queda estampado. |
| `--ui <modo>` | De dónde sale `@feel-system/ui` (se guarda en `feel-stack.json`): `vendor` lo empaqueta en `vendor/` del proyecto (`file:vendor/…tgz`, mientras no esté en npm); `link`, `file:` a la carpeta local de feel-ui; `registry` (por defecto), `^versión`. |

Cada archivo tiene dueño (`feel-generated.json`): los del **generador** llevan la cabecera `@generated` y se
refrescan; los del **agente** (vistas de páginas y layouts, `theme.css`, `common/messages.ts`) se siembran una
vez y no se vuelven a tocar en cuanto alguien los edita (mientras sigan idénticos a su semilla, se refrescan como
los del generador, y `--prune` los borra si el diseño ya no los produce).

## Evolución

`feel-generated.json` guarda una foto del diseño (páginas, secciones, rutas, layouts, módulos). Cada `build
--refresh` la compara con la nueva y, si hay algo que el agente deba revisar, **añade una entrada a
`EVOLUTION.md`**: secciones nuevas/borradas/cambiadas por página (con el hook generado que la nueva sección usa),
cambios de ruta, layout o acceso, páginas y layouts borrados, vistas del agente cuya semilla cambió, archivos
generados tocados a mano y huérfanos editados. Un proyecto generado antes de la puerta de estructura recibe así las
anclas que le faltan: hasta que el agente las lleve a sus vistas, `feel:check` y la aceptación fallan. `feel-react check` muestra la entrada sin escribirla. El agente
resuelve las entradas, pasa las puertas de calidad y borra el archivo.

## Capa de API

Por cada contrato de `app.feel.yaml` (`contracts/<servicio>/openapi.yaml`), `src/api/<servicio>/`:

| Archivo | Qué |
|---|---|
| `schema.gen.d.ts` | Tipos del contrato entero (openapi-typescript, ejecutado por el generador). |
| `client.gen.ts` | Cliente `openapi-fetch` tipado sobre `common/lib/http.ts` (sesión, timeout, `ApiError`, 401). |
| `types.gen.ts` · `keys.gen.ts` | Params/Body/Variables y claves de caché de cada operación **que el diseño usa**. |
| `queries.gen.ts` · `mutations.gen.ts` | `queryOptions` (con la `signal` de Query: cancelar aborta el `fetch`) y `mutationOptions`. |
| `mocks.gen.ts` | Handlers MSW 3 con los `example` del contrato o datos derivados de su schema. |

`src/app/mocks.gen.ts` junta los handlers: el navegador los carga solo con `VITE_API_MOCKS=true` (vía
`virtual:msw` del plugin `msw/vite`, que emite el worker en el build) y los tests los usan con `msw/node`.

## Payload del agente y puertas de calidad

El conocimiento del agente se siembra **en el proyecto**, nunca en el workspace de diseño:

| En el proyecto | Qué |
|---|---|
| skill `/feel-generate-react` | Orquestador sintetizado por app. Unidades en orden: el **shell** (tema, layouts de la app, `common`) y cada **módulo** según la navegación (más de 6 páginas → tandas). Por unidad, en secuencia: constructor → revisión de código → puertas y aceptación del módulo → revisión de diseño, con arbitraje y límites de ciclos; al final, las puertas completas. Modo evolución con `EVOLUTION.md`. |
| agente `feel-react-builder` | **Constructor** de UNA unidad (shell o módulo), fiel a Figma (MCP de Figma; `tools: all`). Puede tocar `src/common` (no hay otra unidad escribiendo a la vez) y lo reporta en `commonChanges`. |
| agente `feel-react-code-reviewer` | **Revisión de código**, independiente y de solo lectura: variante antes que componente, promoción, tokens, lógica generada, textos, a11y y que un cambio en `common` no rompa otro módulo. |
| agente `feel-react-design-reviewer` | **Revisión de diseño**, independiente: captura cada pantalla de la unidad al ancho de su frame (`npm run design:screens`) y la compara con Figma con una rúbrica. |
| skills de la pila | `feel-ui`, `feel-react-data`, `feel-react-routing`, `feel-react-forms` y `feel-react-state`, solo las del stack elegido. El harness las carga solas cuando la tarea encaja, también fuera de `/feel-generate-react`. Llevan las decisiones del proyecto y la versión instalada de cada librería, no su documentación. |
| `accept/` + `playwright.config.ts` | Aceptación derivada del spec (`npm run accept`, Playwright contra la app construida sobre el servidor de mocks con estado) y capturas (`npm run design:screens`). El oráculo de la funcionalidad: el constructor no la escribe ni la edita. Los dos scripts descargan Chromium la primera vez (`preaccept`, `predesign:screens`). |
| `CLAUDE.md` / `AGENTS.md` | Contexto del repo, proyectado por harness. |
| `docs/feel/` | `architecture.md`, `conventions/{components,styling,state,data,forms}.md` y `ui-classes.md` (las clases de `@feel-system/ui` leídas de su CSS, con el componente de common que las envuelve: la librería no está en npm y el agente no tiene otro sitio donde consultarla). Una sola copia, sin rutas de harness. |
| `scripts/feel-check.js` | `npm run feel:check`: imports entre módulos, promoción a common, colores/valores arbitrarios/`style`, clases construidas, catálogo ≠ variantes reales, generados con cabecera editados, `EVOLUTION.md` pendiente. `npm run feel:catalog` sincroniza el catálogo. |

Fuente neutral en `assets/` (`agents/`, `docs/`, `project/`, `skills/`), proyectada con `emitHarnessFiles` de feel-core.

## Estructura

```
src/cli.js            entry (commander): build, check
src/commands/         build (check es build sin escribir)
src/lib/              assets, stack-catalog (versiones exactas + SPDX), stack (preguntas), evolution (EVOLUTION.md),
                      ui-source (de dónde sale @feel-system/ui: registry, vendor, link)
src/scaffold/         un renderizador por artefacto; render.js es el único mapa de rutas y nombres; agent.js, el payload;
                      ui-classes.js, docs/feel/ui-classes.md desde el CSS de feel-ui
assets/               fuente neutral de agentes, skills y docs, y feel-check.js del proyecto
scripts/react-check.js  red de verificación con red sobre la fixture `store` (ver Desarrollo)
accept (generado)     pruebas de aceptación desde el spec, que lanza react-check con `npm run accept`
fixtures/workspace/   workspace de prueba versionado: contrato `catalog` y app `store` (3 módulos, todos los tipos de sección)
test/                 node --test; test/golden/store-react/ es lo que se emite para la fixture
```

La interpretación del diseño no vive aquí: es `@feel-system/feel-core/gen` (neutral, compartida con el futuro
generador de Angular).

## Desarrollo

```bash
npm test -w @feel-system/feel-react                     # sin red: unidades, golden de la fixture, feel:check
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-react     # regenera el golden: revisa su diff como código
npm run react-check -w @feel-system/feel-react          # con red, ~6 min (-- --keep conserva el proyecto, -- --no-browser sin Playwright)
```

`react-check` genera `store` en una carpeta temporal, instala y pasa typecheck, lint, `feel:check`, tests y
`vite build`. Sobre `dist/` comprueba que el shell no contiene código de `src/modules/`, que hay páginas perezosas
de los tres módulos, que ningún chunk de un módulo importa otro módulo, el presupuesto del shell (160 kB gz), los
vendors en chunks estables (`react`, `tanstack`, `zod` en el shell; `forms` solo en páginas) y MSW fuera del
shell. Termina en Chromium con la aceptación derivada del spec (`npm run accept`: cada página de la fixture
contra la app construida sobre el servidor de mocks con estado) y comprueba que salen las capturas de la
revisión de diseño (`npm run design:screens`).
