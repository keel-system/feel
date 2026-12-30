# feel-system — guía para agentes

Monorepo de feel: diseñar una app web sin framework (DSL YAML validado) y generarla en un framework. Este
archivo es para trabajar **en el repo**; los workspaces que siembra `feel init` y los proyectos que genera
`feel-react` llevan su propio `CLAUDE.md`/`AGENTS.md`. Uso de punta a punta: [`README.md`](README.md). Estado de
los incrementos del generador React: [`PLAN-FEEL-REACT.md`](PLAN-FEEL-REACT.md). Plan del DSL 0.2 (características
de SPA que faltan, cada una con su soporte en feel-react): [`completed_plans/PLAN-DSL.md`](completed_plans/PLAN-DSL.md). Plan del DSL 0.3 (lo que
una corrida real dejó sin poder declarar): [`PLAN-DSL-0.3.md`](PLAN-DSL-0.3.md). Plan para robustecer el visor (`feel preview` y el `plan` de
cada generador): [`PLAN-VISOR.md`](PLAN-VISOR.md). Plan y estado del
generador Angular: [`PLAN-FEEL-ANGULAR.md`](PLAN-FEEL-ANGULAR.md). Plan y estado del
generador móvil (Expo, Android + iOS, servicios EAS): [`PLAN-FEEL-EXPO.md`](PLAN-FEEL-EXPO.md); su recorrido para un
desarrollador, de punta a punta: [`GUIA-FEEL-EXPO.md`](GUIA-FEEL-EXPO.md). Plan y estado del
generador Astro y de las corridas de agentes en la nube: [`PLAN-FEEL-ASTRO.md`](PLAN-FEEL-ASTRO.md). Plan (cerrado, con huecos abiertos) para robustecer
las SPA de React y Angular: [`PLAN-ROBUSTEZ-SPA.md`](PLAN-ROBUSTEZ-SPA.md).

## Mapa

| Ruta | Qué es |
|---|---|
| `packages/feel-core/` | CLI `feel` y el DSL: `src/commands/` (comandos), `src/lib/` (modelo de la app, contratos, validación, provisionales), `src/gen/` (núcleo **neutral** de los generadores: modelo, aceptación, mocks, flujos de Maestro), `assets/core/` (lo que siembra `feel init`), `assets/skills/` (`/feel-design`, `/feel-motion`, `/feel-sync-contract`) |
| `packages/feel-react/` | Generador React: `src/scaffold/` (un renderizador por artefacto; `render.js` es el mapa de rutas y nombres), `assets/` (payload del proyecto generado: agentes, skills de la pila, docs, `feel-check.js`), `fixtures/workspace/` (app `store`), `test/golden/store-react/` (lo que se emite para ella) |
| `packages/feel-angular/` | Generador Angular (22, zoneless, signals), equivalente a feel-react: `src/scaffold/` (un renderizador por artefacto; `logic.js` es el dialecto de `gen/code/section.js`, `router.js` las rutas), `assets/src/common/` (componentes, secciones y librerías que se siembran tal cual), `assets/` (agentes, skills, docs y `feel-check.js` del proyecto generado), `scripts/angular-check.js` y `scripts/parity-check.js` (la misma app en React y en Angular, comparadas), `test/golden/store-angular/`. La fixture es la de feel-react |
| `packages/feel-astro/` | Generador Astro (7, servido página a página con islas de React), en construcción: `src/scaffold/` (`session.js`: sesión, guardas y proxy; `libs.js`: lo que depende de la petición; `router.js`: la API de TanStack Router entre documentos; `layouts.js`, `pages.js`; `data.js`: lo que lee el servidor; `blocks.js`: qué bloque es isla; `check.js`: el `feel:check` de feel-react adaptado; `budget.js`: JavaScript por página; `agent.js`: el payload del agente, con la orquestación de feel-react), `assets/` (docs y skills propias de Astro; el resto se adapta de feel-react al generar), `scripts/server-check.mjs` (sonda del servidor compilado), `test/golden/store-astro/`. Componentes, secciones y API son los de feel-react (`/shared` y `/web`). **Un proceso atiende a todos los visitantes: nada de la petición en variables de módulo** |
| `packages/feel-expo/` | Generador móvil (Expo SDK 58): `src/scaffold/` (un renderizador por artefacto; `render.js` es el mapa de rutas de Expo Router), `src/lib/stack-catalog.js` (versiones medidas), `src/lib/color.js` (tokens de feel-ui a RGB), `src/scaffold/common.js` (variantes y catálogo de `common`), `assets/common/` (vistas de los componentes y secciones), `src/scaffold/router.js` (superficie de TanStack Router sobre Expo Router para los hooks de página compartidos), `src/scaffold/pages.js` + `view.js` (hooks y vistas de página con la plataforma Expo), `src/scaffold/accept.js` (aceptación web: dialecto móvil, adaptador y Playwright) y `maestro.js` (flujos de `.maestro/`), `src/scaffold/store.js` + `src/lib/png.js` (iconos y splash de partida, ficha de EAS Metadata y lista de cumplimiento de las tiendas), `src/scaffold/push.js` (notificaciones push de `mobile.push`), `src/scaffold/workflows.js` (EAS Workflows de `.eas/workflows/`), `observabilityFiles` en `app.js` (Sentry), `assets/docs/expo/` (ruta de aprendizaje del proyecto generado),
`src/scaffold/agent.js` + `assets/{agents,skills,docs/feel}/` y `assets/project/feel-check.js` (payload del agente:
`/feel-generate-expo`, skills de la pila y de EAS, `.mcp.json` y el plugin oficial de Expo), `src/scaffold/evolution.js`
(rutas de `EVOLUTION.md`, con el `evolution.js` compartido de feel-react), `scripts/dump-store.mjs` (vuelca el proyecto de la fixture para iterar). Reutiliza `@feel-system/feel-react/shared`. **Builds nativos solo en EAS (nube)** |
| `packages/feel-ui/` | `@feel-system/ui`: fork-snapshot de daisyUI. Reglas de cambio en [`UPSTREAM.md`](UPSTREAM.md), en la raíz |
| `apps/playground/`, `examples/` | Banco de trabajo y ejemplo de `@feel-system/ui` |

## Comandos

```bash
npm test                                            # todo (node --test por paquete)
npm test -w @feel-system/feel-core                  # ~1 min
npm test -w @feel-system/feel-react                 # ~2 min, incluye el golden
npm test -w @feel-system/feel-angular               # ~30 s, incluye su golden (test/golden/store-angular/)
npm test -w @feel-system/feel-expo                  # ~1 min, incluye su golden (test/golden/store-expo/)
npm test -w @feel-system/feel-astro                 # ~30 s, incluye su golden (test/golden/store-astro/)
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-react # regenera el golden: revisa su diff como código (igual en feel-expo)
npm run react-check -w @feel-system/feel-react      # con red, ~6 min: genera store, instala, puertas,
                                                    # aceptación en Chromium y capturas
npm run react-check -w @feel-system/feel-react -- --keep   # conserva el proyecto temporal para iterar
npm run react-check -w @feel-system/feel-react -- --app <app> --report out.json   # otra app; informe JSON
npm run angular-check -w @feel-system/feel-angular -- --node-modules <proyecto>/node_modules   # ~2,5 min sin
                                                    # instalar; mismas opciones que react-check
npm run parity-check -w @feel-system/feel-angular -- --app store   # React y Angular del mismo diseño: aceptación,
                                                    # píxeles, cajas y árbol de accesibilidad a 1280/768/390
                                                    # (--angular-modules y --react-modules, sin instalar)
npm run astro-check -w @feel-system/feel-astro -- --node-modules <proyecto>/node_modules   # ~3 min sin instalar;
                                                    # mismas opciones que react-check
npm run parity-check -w @feel-system/feel-astro -- --app store   # React y Astro del mismo diseño (--astro-modules)
npm run coverage -w @feel-system/feel-react         # rasgos del DSL y tipos de TODO(feel) sin sonda (~20 s)
npm run nets -- run --group all --max-parallel 8    # todas las redes en sandboxes de la nube, en paralelo (sin
                                                    # tokens; CORRIDAS-EN-LA-NUBE.md)
npm run expo-check -w @feel-system/feel-expo        # con red, ~30 min en Windows (~20 de npm install): lockfile
                                                    # de npm ci, expo-doctor, puertas, jest, export web,
                                                    # aceptación, capturas y expo prebuild
npm run expo-check -w @feel-system/feel-expo -- --node-modules <proyecto>/node_modules   # sin instalar (~10 min;
                                                    # sin lockfile ni prebuild)
```

Con `--keep`, para iterar sin reinstalar (~4 min de `npm install`): copia al proyecto guardado lo que cambie en
el golden y ejecuta allí `npm run typecheck`, `lint` y `accept`. Su `feel:check` avisará de los archivos
copiados a mano: es esperado. En feel-expo, `scripts/dump-store.mjs` vuelca el proyecto y `--node-modules` enlaza
uno ya instalado con el mismo `package.json`. `expo-check` necesita libres los puertos 4317 y 4318. A `--node-modules`, la ruta larga:
con la corta de Windows (`NOMBRE~1`) vitest se carga dos veces y fallan los tests de Angular (`toBeInTheDocument`).

## Invariantes (los tests los vigilan; no los rodees)

- **`feel-core/src/gen/` no nombra frameworks** (ni React, ni Angular, ni Tailwind…): `test/gen.test.js`. Ahí
  vive lo que comparten los generadores: modelo, aceptación (`acceptance.js`) y servidor de mocks
  (`mock-server.js`). De feel-react solo es `accept/adapter.ts` y `playwright.config.ts`.
- **Cada archivo generado tiene dueño** (`feel-generated.json`): los del generador llevan la cabecera
  `@generated` y se reescriben en cada `--refresh`; las vistas, `theme.css` y las variantes son del agente y se
  siembran una vez. No muevas lógica a un archivo del agente ni vistas a uno del generador.
- **Las vistas sembradas pasan la aceptación tal cual.** Si un cambio del generador la rompe, el fallo es del
  generador.
- **React y Angular son equivalentes:** lo que decide la lógica del diseño vive en `feel-core/src/gen/code/` y cada
  generador solo pone su dialecto (`scaffold/logic.js`). Un rasgo nuevo del DSL se genera en los dos y pasa `parity-check`;
  si una pantalla difiere, se arregla el generador que se desvía, no el umbral.
- **La fixture `store` se cambia con la CLI** (`feel add`, `feel contract fake`… en un workspace temporal con
  `feel init`, copiando después lo que cambie), no editando a ciegas; lo que no tiene comando (el bloque `mobile`)
  se edita allí y pasa `feel validate store --ready`. Después, regenera los cuatro goldens y pasa `react-check`,
  `angular-check`, `astro-check`, `parity-check` (Angular y Astro) y `expo-check`.
- **El visor no calla nada y no inventa nada:** `feel preview` pinta `gen/blueprint.js` y el plan de cada generador
  (`feel-react plan`), que sale de los archivos de `scaffoldApp`. Lo vigila `feel-react/test/plan.test.js`.
- **Lo generado está armado como el visor lo enseña:** cada layout, región y sección que siembra feel-react lleva su ancla
  (`data-feel-*`); lo exigen la regla `structure` de `feel:check` y la aceptación (`gen/structure.js`). Lo aprobado con
  `feel approve` no cambia sin que `build` se detenga (`gen/approval.js`).
- **Idiomas:** el código, los comentarios y los mensajes de la CLI del repo, en español; el payload del proyecto
  generado (agentes, docs, comentarios del código emitido), en inglés.
- **`@feel-system/ui` no está publicado:** `feel-react build --ui vendor` lo empaqueta en `<proyecto>/vendor/`
  (`src/lib/ui-source.js`) y `react-check` usa ese mismo camino. Los tests de `--ui` se saltan si la librería
  no está compilada.

## Convenciones de trabajo

- **Un commit por cambio**, en `main`, con mensaje convencional en español (`feat(feel-core): …`,
  `fix(feel-react): …`) y la línea `Co-Authored-By`. No hagas push sin que te lo pidan.
- **Windows:** no escribas archivos con Python en modo texto (mete CRLF y rompe, por ejemplo, la cabecera de
  `feel-check.js`); usa las herramientas de edición, o Python en modo binario. `git ls-files --eol | grep w/crlf`
  los delata. En Git Bash, `MSYS_NO_PATHCONV=1` para que `--route /` no se convierta en una ruta de Windows.
- **Golden:** regenéralo solo después de entender por qué cambia, y commitéalo junto con el cambio que lo causa.
- **Al cerrar un incremento** del generador, actualiza la tabla *Estado* y las decisiones de
  `PLAN-FEEL-REACT.md`; al cerrar uno del DSL (`D0`…`D11`), las de `completed_plans/PLAN-DSL.md`.
- **Al renombrar algo del payload** (agentes, scripts, skills), busca el nombre viejo en todo el repo
  (`git grep`), incluidos los docs sembrados, la fixture y el golden.
