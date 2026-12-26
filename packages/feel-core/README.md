# @feel-system/feel-core

CLI `feel`: siembra workspaces de diseño de aplicaciones web, crea y valida sus especificaciones y define el
DSL (schemas, plantillas, docs y skills del agente). Es el gemelo frontend de `@keel-system/keel-core`.

```bash
npm link -w packages/feel-core     # desde la raíz del repo: aún no está publicado en npm
mkdir mi-producto-web && cd mi-producto-web
feel init
```

Guía de uso de punta a punta en el [README del repo](../../README.md).

## Comandos

| Comando | Qué hace |
|---|---|
| `feel init [--force] [--check]` | Siembra el workspace: `AGENTS.md`/`CLAUDE.md`, skills (`.claude/`, `.opencode/`), `schema/`, `templates/`, `docs/`. Con `--check`, falla si el payload quedó atrás respecto a la CLI. |
| `feel new <app> [--figma <url>] [--title <título>]` | Crea `specs/<app>/` con su manifiesto (y `design.figma`, la URL del archivo) y el layout principal. |
| `feel add module <módulo>` | `modules/<módulo>/module.feel.yaml` (`--base-path`, `--title`, `--app`). |
| `feel add page <módulo>/<página>` | `modules/<módulo>/pages/<página>.page.feel.yaml` (`--route`, `--figma`, `--image`, `--title`, `--app`). |
| `feel add layout <layout>` | Layout de la app o de un módulo (`--module`, `--figma`, `--image`). |
| `feel add fragment <fragmento>` | `fragments/<fragmento>.fragment.feel.yaml`: campos (o secciones, `--sections`) que varias páginas usan con `use:`. |
| `feel contract add <servicio> --from <origen>` | Copia el `openapi.yaml` (y `INTEGRATION.md`) de un archivo, una carpeta o un workspace keel a `contracts/<servicio>/` y lo registra en la app. |
| `feel contract list` | Contratos y operaciones referenciables (`<servicio>.<operationId>`); marca los provisionales. |
| `feel contract fake <servicio> [--unassigned]` | Deriva de las demandas (`needs`) de un servicio un contrato **provisional** (`x-feel-provisional`) y cambia cada `needs` por su `operation`: el front se genera sin esperar al backend. |
| `feel needs [app]` | Demandas de datos (`needs`) que ningún contrato cubre aún, agrupadas por servicio en `specs/<app>/API-NEEDS.md`. |
| `feel migrate [app]` | Sube `app.feel.yaml` a la última versión del DSL que entiende la CLI y reescribe lo que cambie de forma. |
| `feel i18n extract [app] [--locale <idioma>]` | Deja `specs/<app>/i18n/<locale>.yaml` de cada idioma de `i18n.locales` con las claves de los textos del diseño: conserva lo traducido, deja vacío lo nuevo (con su original como comentario) y quita lo que sobra. |
| `feel validate [app] [--wip \| --ready]` | Schema + referencias cruzadas + obligaciones de cierre, con ids estables (`docs/dsl-reference.md`). |
| `feel describe [app] [--frames]` | Módulos, páginas, rutas, estado, referencias de diseño y operaciones. Con `--frames`, los frames de Figma que el spec ya cita, por archivo. |
| `feel design add <url> [--scope …]` | Registra un archivo de Figma de la app (`design.figma` el primero, `design.files` los demás), cuando el diseño llega por entregas. |
| `feel preview [app] [--all] [--figma] [--open] [--out <dir>]` | La app como HTML estático en `specs/<app>/.preview/`: mapa con el avance y, por página, la jerarquía del diseño (módulo › página, layout, secciones y call to action) dibujada por capas sobre una maqueta del spec. Con `--figma` (y `FIGMA_TOKEN` en el entorno o en `.env`) las capas van sobre el frame real de cada página. Cada página dice cómo se construye y la vista **Proyecto**, cómo queda la app entera; con `feel-react plan`, también sus archivos. Con `--all`, todas las apps y un índice del proyecto en `specs/.preview/`. |
| `feel approve [app] [--check]` | Da por bueno el plano del visor (`specs/<app>/approval.json`). Si el diseño cambia después, `build` se detiene y dice qué cambió. |
| `feel list` | Generadores conocidos. |

## Skills

| Skill | Para qué |
|---|---|
| `/feel-design` | Del diseño de Figma (o capturas) al DSL: inventario, esqueleto, cada página, contratos bajo demanda (o `needs`) y cierre con `--ready`. |
| `/feel-motion [specs/<app>]` | Proponer animaciones y transiciones con su motivo, y declarar en el spec las aprobadas (`motion`) |
| `/feel-sync-contract <servicio> <origen>` | Sincronizar el diseño (y el front generado) con el contrato de un servicio: nuevo, real en lugar de provisional o versión nueva. Compara, remapea con el diseñador, cierra `needs`, valida y ejecuta el refresh del front. |

## API para generadores

```js
import { loadApp, validateApp, loadContract, fullRoute, walkSections } from '@feel-system/feel-core';
```

`@feel-system/feel-core/gen` es el núcleo **neutral** que comparten todos los generadores, para que el
generador de React y el de Angular partan de las mismas decisiones. Ningún archivo de `src/gen/` puede nombrar
un framework; lo comprueba `test/gen.test.js`.

| Módulo | Qué da |
|---|---|
| `model.js` | `buildAppModel`: rutas completas, guardas (`access`/`roles`), layout efectivo, navegación ordenada, operaciones resueltas contra el contrato (query/mutation, parámetros, cuerpo), reglas de validación de cada campo como datos y qué piezas de interfaz usan varios módulos (`shared`). |
| `blueprint.js` | `appBlueprint`: el plano que pinta el visor, con cada decisión y de dónde sale (acceso, layout, parámetros del contrato…). |
| `approval.js` | `approvalStatus` / `writeApproval`: lo aprobado frente al plano de hoy, cambio a cambio. |
| `gate.js` | `gateDesign`: la puerta de `build` (`feel validate --ready` y el plano aprobado sin cambios, o `--accept-unready` / `--accept-unapproved` a sabiendas). |
| `structure.js` | `pageStructure`: layout, regiones y secciones previstos de cada página, y su comprobación en el navegador por anclas `data-feel-*`. |
| `materialize.js` | `planMaterialize` / `applyMaterialize`: escritura con `feel-generated.json`; archivos del generador (se refrescan si nadie los tocó) y del agente (se siembran una vez). |
| `acceptance.js` | `acceptancePlan` / `acceptanceFiles`: la aceptación derivada del spec (casos como datos y como pruebas de Playwright de caja negra: rol, etiqueta, texto del spec y URL) y el plan de capturas para la revisión de diseño. |
| `mock-server.js` | Servidor HTTP de mocks con estado para la aceptación, autocontenido: los generadores lo copian al proyecto. |
| `evolution.js` | `designSnapshot` / `diffDesign`: la foto del diseño que se guarda en el manifiesto y qué cambió entre dos generaciones. |
| `samples.js` | Datos de ejemplo deterministas de un contrato (sus `example`, o derivados del schema) para los mocks. |
| `stack.js` | `feel-stack.json` del proyecto: lo que no es diseño se pregunta al generar y se guarda allí. |
| `naming.js` | kebab / camel / Pascal. |

## Estructura

```
src/cli.js          entry (commander)
src/commands/       init, new, add, contract, needs, validate, describe, design, preview, list
src/lib/            modelo de la app, contratos OpenAPI, validación, proyección de skills por harness
assets/core/        lo que siembra `feel init` (schema, templates, docs, AGENTS.md…)
assets/skills/      fuente neutral de las skills, proyectada a cada harness
test/               node --test
```
