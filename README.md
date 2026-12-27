# feel-system

**Diseña una aplicación web una vez. Genérala en React o en Angular.**

feel es el gemelo frontend de [keel](../keel-system). La aplicación se diseña sin framework, en un DSL YAML que
se valida con exit code, a partir de Figma y de los contratos `openapi.yaml` de sus backends. Un generador la
convierte en un proyecto que arranca. Después, unos agentes componen las vistas fieles a Figma y otros, distintos,
las revisan. Unas pruebas derivadas del diseño deciden si la app hace lo que dice el spec.

```
Figma ──┐
        ├─► ① Diseñar     specs/<app>/*.feel.yaml            /feel-design · feel validate --ready
backend ┘                 contracts/<servicio>/openapi.yaml  (real, pedido con needs o provisional)
                  │
                  ▼
            ② Generar     feel-react build specs/<app>  →  apps/<app>-react/        (determinista)
                          feel-angular build specs/<app> → apps/<app>-angular/
                          feel-astro build specs/<app>   → apps/<app>-astro/      (en construcción)
                  │
                  ▼
            ③ Completar   /feel-generate-react (o -angular, -astro)   constructor por módulo + revisión de código + de diseño
                  │
                  ▼
            ④ Verificar   typecheck · lint · feel:check · test · build · accept (desde el spec)
                  │
                  └─► el diseño o un contrato cambian → --refresh → EVOLUTION.md → ③
```

¿React o Angular? El mismo diseño da una app equivalente en cualquiera de los dos: en esta guía, cambia `feel-react` por
`feel-angular` y `apps/<app>-react/` por `apps/<app>-angular/`. La equivalencia se mide con `parity-check`: la misma
aceptación en las dos apps, y sus pantallas comparadas a tres anchos. Qué lleva cada una:
[`packages/feel-angular/README.md`](packages/feel-angular/README.md). Para una web servida página a página, `feel-astro`:
[`packages/feel-astro/README.md`](packages/feel-astro/README.md).

¿Una app móvil (Android + iOS) desde el mismo diseño? Sigue [GUIA-FEEL-EXPO.md](GUIA-FEEL-EXPO.md): de `feel-expo build`
a la app en el teléfono y en las tiendas, con Expo y EAS.

## Quién hace qué

| Rol | Trabaja en | Con |
|---|---|---|
| **Diseñador** | El workspace de diseño (`specs/`, `contracts/`) | `/feel-design`, `feel validate`, `feel preview`, Figma |
| **Desarrollador front** | El proyecto generado (`apps/<app>-react/`) | `feel-react build`, `/feel-generate-react`, `npm run …` |
| **Backend** | Sus servicios | Recibe `API-NEEDS.md` (lo que falta y los contratos provisionales) y entrega `openapi.yaml` |
| **Agentes** | Workspace o proyecto | Diseñan con el diseñador; construyen, revisan y verifican en el proyecto |

## Instalación

Los paquetes aún no están publicados en npm: se usan desde este repo. Requisitos: Node ≥ 20.12, npm y git; para
completar la interfaz, un agente (Claude Code u opencode) con el **servidor MCP de Figma**.

```bash
git clone <este repo> feel-system && cd feel-system
npm install
npm run build                                          # compila @feel-system/ui
npm link -w packages/feel-core -w packages/feel-react -w packages/feel-angular -w packages/feel-astro  # comandos globales
```

En Git Bash sobre Windows, `export MSYS_NO_PATHCONV=1`: si no, `--route /` se convierte en una ruta de Windows.

## Guía paso a paso

### 1. Crear el workspace de diseño

```bash
mkdir mi-producto-web && cd mi-producto-web
feel init
```

Siembra `AGENTS.md`/`CLAUDE.md`, las skills (`.claude/`, `.opencode/`), `schema/`, `templates/`, `docs/`, y un
`.env` (ignorado por git) a partir de `.env.example`. Si quieres ver el diseño sobre los frames reales de Figma,
pon tu token en `FIGMA_TOKEN` de `.env` (Figma → Settings → Security → Personal access tokens).

### 2. Diseñar la app

```bash
feel new tienda --figma https://www.figma.com/design/<archivo>/<nombre>
```

Abre el agente en el workspace y ejecuta **`/feel-design specs/tienda`**. Con el diseñador, el agente hace el
inventario de Figma, propone el mapa (módulos, páginas, layouts) y, al confirmarlo, crea el esqueleto
(`feel add module|page|layout`). Después diseña cada página: secciones, campos, acciones y resultados.

Mientras tanto:

```bash
feel validate tienda --wip      # diseño en curso: las referencias rotas son avisos
feel describe tienda            # módulos, páginas, rutas, estado
feel preview tienda --figma     # HTML con la jerarquía de cada página sobre su frame
```

Cada página y cada layout pasan a `status: ready` cuando el diseñador los aprueba.

### 3. Contratos: tres caminos

Cada sección con datos cita una operación de un contrato (`<servicio>.<operationId>`). Si el contrato no está:

| Situación | Qué hacer |
|---|---|
| El backend ya tiene el contrato | `feel contract add <servicio> --from <openapi.yaml \| carpeta \| workspace keel>` |
| El endpoint aún no existe | La sección declara `needs` (qué envía y qué recibe). `feel needs tienda` deja `specs/tienda/API-NEEDS.md` para el backend. La app no pasa `--ready` hasta tenerlo |
| No existe, pero el front no puede esperar | `feel contract fake <servicio>`: deriva de los `needs` un contrato **provisional** marcado. La app pasa `--ready` con un aviso, el front se genera contra mocks y el contrato va al backend como propuesta en `API-NEEDS.md`. Después, `feel contract examples <servicio>` le lleva el contenido de ejemplo del frame (textos e imágenes de Figma), que es lo que enseñarán los mocks |

El diseño está listo cuando `feel validate tienda --ready` pasa.

### 4. Generar el proyecto React

```bash
feel-react plan specs/tienda --figma --open # sin generar: el visor con todos los frames del diseño, carpetas, dueños, lo que queda
                                            # por resolver, qué medirá la puerta de fidelidad y qué casos de aceptación saldrán
feel approve tienda                         # de acuerdo con el visor: si el diseño cambia después, build se detiene y dice qué cambió
feel-react build specs/tienda --ui vendor   # crea apps/tienda-react/ (pregunta el stack; --defaults no pregunta)
cd apps/tienda-react
npm install                                 # ~4 min la primera vez
npm run dev                                 # http://localhost:5173, contra mocks
```

`@feel-system/ui` aún no está en npm, así que `--ui` dice de dónde lo saca el proyecto. La elección se guarda en
`feel-stack.json` y los `--refresh` la recuerdan:

| `--ui` | `package.json` | Cuándo |
|---|---|---|
| `vendor` | `file:vendor/feel-system-ui-<versión>.tgz`: el generador empaqueta la librería dentro del proyecto | **Ahora**, mientras no esté publicada. Versiona `vendor/` con el proyecto: `npm i` funciona en cualquier máquina |
| `link` | `file:<ruta a feel-system/packages/feel-ui>` | Si estás cambiando la librería: el proyecto ve cada `npm run build` sin reinstalar. La ruta es de tu máquina, no la compartas |
| `registry` (por defecto) | `^<versión>` | Cuando esté publicada en npm. Hoy `npm install` falla con E404 |

`vendor` y `link` necesitan la librería compilada (`npm run build` en feel-system). Para pasar un proyecto de un
modo a otro: `feel-react build specs/tienda --refresh --ui <modo>` y otra vez `npm install`.

Ya arranca: rutas, datos, formularios, estado y textos están generados. Las vistas son funcionales pero
genéricas.

### 5. Completar la interfaz con agentes

Abre el agente **dentro de `apps/tienda-react/`** y ejecuta **`/feel-generate-react`**. El orquestador trabaja
por unidades, en secuencia: primero el **shell** (tema, layouts de la app, componentes comunes) y después cada
**módulo**, en el orden de la navegación.

| Agente | Rol | Escribe código |
|---|---|---|
| `feel-react-builder` | Construye la unidad fiel a su frame de Figma, con los componentes y tokens comunes | Sí, solo el de su unidad |
| `feel-react-code-reviewer` | Revisión de código contra las convenciones (`docs/feel/`) | No |
| `feel-react-design-reviewer` | Revisión de diseño: compara capturas de la app con los frames de Figma | No |

El proyecto trae además unas **skills de la pila** (`feel-ui`, datos, routing, formularios y estado) que el
agente carga solo cuando la tarea encaja, también fuera de `/feel-generate-react`, y la lista de clases de
`@feel-system/ui` en `docs/feel/ui-classes.md`. La regla: componente común si existe; si no, la clase de feel-ui
(`navbar`, `footer`, `menu`, `collapse`…); utilidades de Tailwind solo para el layout.

Entre la revisión de código y la de diseño, el orquestador ejecuta la **aceptación** (`npm run accept`). Son
pruebas generadas desde el spec, que el constructor no puede editar: deciden si cada página hace lo que dice el
diseño. Si algo falla, el orquestador decide quién debe arreglarlo: la vista vuelve al constructor, un archivo
generado se anota como bug de feel-react y una contradicción del spec queda como hueco de diseño para el
diseñador.

### 6. Verificar

```bash
npm run typecheck && npm run lint && npm run feel:check && npm test && npm run build && npm run accept   # feel:check y accept comprueban también que está armado como el plano del visor
npm run design:screens          # capturas de cada pantalla (FEEL_SCREEN_WIDTH=<ancho del frame>)
                                # accept y design:screens descargan Chromium la primera vez
```

`feel:check` vigila lo que ESLint no ve: imports entre módulos, colores fuera del tema y archivos generados
editados a mano, entre otras cosas. Avisa de las secciones `custom` que siguen sin dibujar, y con la app terminada
`npm run feel:check -- --complete` falla si queda alguna. Los archivos con cabecera `@generated` no se editan: se cambia el diseño.

### 7. Cuando cambia el diseño

```bash
feel-react build specs/tienda --refresh     # desde el workspace; añade --prune si se borraron páginas
```

Reescribe lo generado y anota en `apps/tienda-react/EVOLUTION.md` qué vistas revisar. Después,
`/feel-generate-react` en el proyecto: en modo evolución solo rehace los módulos afectados y borra
`EVOLUTION.md` al terminar.

### 8. Cuando llega o cambia un contrato

En el workspace, **`/feel-sync-contract <servicio> <origen>`**. Sirve para un servicio nuevo, para el contrato
real que sustituye a uno provisional y para una versión nueva del backend. Hace lo siguiente:
1. importa y compara, operación a operación, diciendo qué páginas y módulos afecta;
2. remapea con el diseñador lo que cambió;
3. cierra las demandas que ya están cubiertas;
4. valida y ejecuta el `--refresh`.

Termina indicando el paso siguiente: `/feel-generate-react` en el proyecto.

### 9. Conectar el backend real

Hasta aquí todo corre contra mocks. En `apps/tienda-react/.env`:

```bash
VITE_API_MOCKS=false
VITE_API_BASE_URL=https://api.mi-dominio.com
```

La aceptación sigue usando su servidor de mocks: comprueba la interfaz, no el backend.

## Referencia rápida

| Dónde | Comando o skill | Para qué |
|---|---|---|
| workspace | `feel init [--force] [--check]` | Sembrar o actualizar el workspace |
| workspace | `feel new <app>` · `feel add module\|page\|layout\|fragment` · `feel migrate` | Esqueleto del diseño y versión del DSL |
| workspace | `feel i18n extract` | Traducciones de los textos (`specs/<app>/i18n/`) |
| workspace | `/feel-design` | Diseñar con el agente a partir de Figma |
| workspace | `feel validate [--wip\|--ready]` · `feel describe` · `feel preview [--figma]` | Validar y ver el diseño |
| workspace | `feel contract add\|list\|fake` · `feel needs` | Contratos y demandas al backend |
| workspace | `/feel-motion [specs/<app>]` | Proponer las animaciones y transiciones de la app, o ninguna |
| workspace | `/feel-sync-contract <servicio> <origen>` | Sincronizar el diseño con un contrato |
| workspace | `feel-react plan <app> [--figma] [--open]` (igual `feel-angular plan`, `feel-astro plan` y `feel-expo plan`) | Ver en el visor cómo quedará el proyecto y qué se comprobará de él, sin generarlo. Con `--figma`, todos los frames del diseño y la cobertura real de la puerta |
| workspace | `feel approve [app] [--check]` | Aprobar el plano del visor |
| workspace | `feel-react check\|build specs/<app> [--refresh] [--prune]` | Generar o actualizar el proyecto |
| proyecto | `/feel-generate-react` | Completar la interfaz (o resolver `EVOLUTION.md`) |
| proyecto | `npm run dev\|typecheck\|lint\|feel:check\|test\|build\|accept\|design:screens` | Ejecutar y verificar |

| Archivo | Qué es |
|---|---|
| `specs/<app>/API-NEEDS.md` | Lo que el front necesita del backend: demandas y contratos provisionales |
| `contracts/<servicio>/openapi.yaml` | Contrato de un servicio (`x-feel-provisional` si es provisional) |
| `apps/<app>-react/feel-generated.json` | Dueño y huella de cada archivo generado, y la foto del diseño |
| `apps/<app>-react/EVOLUTION.md` | Qué revisar tras un `--refresh` (lo resuelve y borra `/feel-generate-react`) |
| `apps/<app>-react/accept/` | Pruebas de aceptación y servidor de mocks generados desde el spec |

## Paquetes

| Paquete | CLI | Estado | Qué hace |
|---|---|---|---|
| [`@feel-system/feel-core`](packages/feel-core/README.md) | `feel` | 0.1.0 | Workspaces, DSL, validación, contratos (reales y provisionales), núcleo neutral de los generadores |
| [`@feel-system/ui`](packages/feel-ui/README.md) | — | 0.1.0 | Librería de componentes CSS (fork-snapshot de daisyUI 5.8.1, ver [UPSTREAM.md](UPSTREAM.md)): CSS plano o plugin de Tailwind v4 |
| [`@feel-system/feel-react`](packages/feel-react/README.md) | `feel-react` | 0.1.0 ([plan](PLAN-FEEL-REACT.md)) | Generador React y agentes que completan el proyecto |
| `@feel-system/feel-expo` | `feel-expo` | 0.1.0 ([plan](PLAN-FEEL-EXPO.md)) | Generador móvil (Expo, Android + iOS) y servicios EAS para publicar en las tiendas. Paso a paso: [GUIA-FEEL-EXPO.md](GUIA-FEEL-EXPO.md) |
| [`@feel-system/feel-angular`](packages/feel-angular/README.md) | `feel-angular` | 0.1.0 ([plan](PLAN-FEEL-ANGULAR.md)) | Generador Angular (22, zoneless), equivalente al de React, y sus agentes |
| [`@feel-system/feel-astro`](packages/feel-astro/README.md) | `feel-astro` | en construcción ([plan](PLAN-FEEL-ASTRO.md)) | Generador Astro: servido página a página, con islas de React y la sesión en el servidor |

Además: `apps/playground` (banco de trabajo de `@feel-system/ui`, Vite + Tailwind v4) y `examples/plain-html`
(la librería sin Tailwind).

## Desarrollo del repo

Las reglas para cambiar el repo (invariantes, golden, convenciones) están en [`CLAUDE.md`](CLAUDE.md). Lo que
viene en el DSL (0.2: autenticación, lógica condicional, formularios y colecciones avanzados, i18n…) está en
[`PLAN-DSL.md`](PLAN-DSL.md).

```bash
npm test                                         # tests de todos los paquetes (node --test)
npm run build                                    # compila @feel-system/ui
npm run dev                                      # compila @feel-system/ui y abre el playground
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-react   # regenera lo que se emite para la fixture
npm run react-check -w @feel-system/feel-react   # con red, ~6 min: genera, instala, puertas, aceptación
npm run angular-check -w @feel-system/feel-angular   # lo mismo para Angular
npm run parity-check -w @feel-system/feel-angular    # la misma app en React y en Angular, comparadas
npm run astro-check -w @feel-system/feel-astro      # lo mismo para Astro
npm run parity-check -w @feel-system/feel-astro      # la misma app en React y en Astro, comparadas
```

### @feel-system/ui y Tailwind

| Momento | Rol de Tailwind | ¿Obligatorio? |
|---|---|---|
| Autoría de componentes | `@apply` y escala dentro de `packages/feel-ui/src/components/*.css` | Sí (dev) |
| Build de la librería | Compila el CSS fuente a CSS plano + plugin | Sí (dev) |
| App con Tailwind v4 | `@plugin "@feel-system/ui"` → solo las clases usadas, utilidades y variantes | Opcional |
| App sin Tailwind | `<link href="feel.css">` | No |

Para customizar: primero los tokens del tema (`packages/feel-ui/src/themes/feel-light.css`, `feel-dark.css`);
después el CSS de un componente, marcando el cambio con `/* feel: … */`; los componentes nuevos, como archivos
nuevos en `src/components/` registrados en `UPSTREAM.md`.
