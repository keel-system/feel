# Workspace feel

Este repositorio es un **workspace de diseño de aplicaciones web**. Aquí no se escribe código de framework:
se escribe el diseño de cada app en YAML (`specs/<app>/`), sin tecnología dentro, y un generador
(`feel-react build`, `feel-angular build`, `feel-astro build`) lo convierte después en un proyecto en `apps/<app>-<tech>/`.

Es el gemelo frontend de **keel**: keel diseña y genera los servicios de backend; feel consume sus contratos
(`openapi.yaml`) y diseña la interfaz que los usa.

## Las tres fases

1. **Diseñar** (aquí). `/feel-design specs/<app>` recorre la app módulo a módulo y página a página, leyendo el
   diseño de Figma o las capturas de referencia. `feel validate specs/<app> --ready` dice con exit code si está
   lista para generar.
2. **Generar** (aquí, sin agente). `feel-react build specs/<app>` escribe de forma determinista todo lo que se
   deduce del diseño: rutas, layouts, páginas, clientes tipados de cada contrato, formularios y estados.
3. **Completar** (dentro de `apps/<app>-<tech>/`). `/feel-generate-<tech>` compone la interfaz con
   `@feel-system/ui` a partir de las referencias de diseño, hasta que todos los flujos funcionan.

## Mapa del workspace

| Ruta | Qué es |
|---|---|
| `specs/<app>/` | El diseño de cada app: **la fuente de verdad** (ver `specs/README.md`). |
| `specs/<app>/API-NEEDS.md` | Derivado: los datos que la app necesita y ningún contrato ofrece aún (`feel needs`). |
| `specs/<app>/.preview/` | Derivado y sin versionar: la app pintada en HTML para ver cómo va el diseño (`feel preview`). |
| `specs/<app>/approval.json` | Las decisiones que el desarrollador aprobó en el visor (`feel approve`). Se versiona; no se edita a mano. |
| `contracts/<servicio>/` | El `openapi.yaml` de cada backend que consumen las apps (`feel contract add`). |
| `schema/` | Un JSON Schema por tipo de archivo del DSL. |
| `templates/` | Plantillas de app, módulo, layout y página. |
| `docs/` | `methodology.md` (el porqué) y `dsl-reference.md` (el qué, con los ids de validación). |
| `apps/` | Proyectos generados. No se editan desde aquí: cada uno es su propio repo. |

## Qué URL de Figma pasar

| URL | Cómo se obtiene | Dónde va |
|---|---|---|
| **Del archivo** `figma.com/design/<archivo>/<nombre>` | La barra del navegador con el archivo abierto | `design.figma` de `app.feel.yaml` y el inventario inicial de `/feel-design` |
| **De un frame** `…?node-id=12-34` | En Figma: seleccionar el frame → clic derecho → **Copy link to selection** | `reference.figma` de cada página, layout, modal o sección |

Para empezar, pásale al agente la URL del archivo o, si es grande, la de la sección de Figma de un módulo. Los
enlaces de prototipo (`figma.com/proto/…`) y de FigJam (`figma.com/board/…`) no son referencias de diseño.

## Reglas para el agente

- **Nada de framework en los specs.** Si alguien menciona React, Angular, Redux, Tailwind o una librería de
  formularios, anótalo como preferencia de generación y traduce la idea a su forma agnóstica (sección, campo,
  acción, operación).
- **Identificadores en inglés y kebab-case** (módulos, páginas, layouts, ids de sección); textos visibles
  (`title`, `label`, `empty`) en el idioma de la app. Los nombres de campo son los de la API, tal cual.
- **Ninguna operación inventada.** Toda `operation` es `<servicio>.<operationId>` de un contrato de
  `contracts/`. Los contratos se piden **cuando una pantalla los necesita**, no todos al principio. Si el
  endpoint aún no existe, la sección declara su demanda con `needs` (qué necesita, qué envía, qué recibe) y
  `feel needs` la deja en `specs/<app>/API-NEEDS.md` para el backend. Nunca se escribe un contrato a mano.
- **La jerarquía se propone con evidencia.** Módulos, páginas y layouts se infieren de la navegación y el chrome
  dibujados, no de cómo está ordenado el archivo de Figma; el mapa (árbol + evidencia por frame) se confirma
  con el diseñador antes de crear nada, y lo descartado queda en `design.excluded`.
- **El diseñador decide.** Qué pasa tras enviar un formulario, qué se confirma antes de borrar, quién puede ver
  una página: recomienda con su porqué y pregunta. Lo que quede sin decidir, `feel validate --ready` lo bloquea.
- **Valida después de cada cambio**: `feel validate specs/<app>` (o `--wip` mientras se diseña).

## Comandos

```bash
feel new <app> --figma <url-del-archivo>         # specs/<app>/
feel add module <módulo>                         # modules/<módulo>/module.feel.yaml
feel add page <módulo>/<página> --figma <url>    # modules/<módulo>/pages/<página>.page.feel.yaml
feel add layout <layout> [--module <módulo>]
feel add fragment <fragmento> [--sections]       # fragments/<fragmento>.fragment.feel.yaml (use: en las páginas)
feel contract add <servicio> --from <ruta>       # contracts/<servicio>/openapi.yaml
feel contract list                               # operaciones referenciables
feel needs [app]                                 # demandas sin contrato → specs/<app>/API-NEEDS.md
feel validate [app] [--wip | --ready]
feel migrate [app]                               # sube app.feel.yaml a la última versión del DSL
feel i18n extract [app] [--locale <idioma>]      # traducciones al día → specs/<app>/i18n/<locale>.yaml
feel describe [app] [--frames]                   # --frames: lo que ya cita el spec, por archivo de Figma
feel design add <url-del-archivo> [--scope …]    # otro archivo de Figma (entregas)
feel preview [app] [--figma] [--open]            # jerarquía por página (sobre Figma) → specs/<app>/.preview/
feel-react plan <app> [--figma] [--open]         # (o feel-angular, feel-astro) el visor con el plano del proyecto: archivos, dueños, por resolver
feel approve [app] [--check]                     # lo ejecuta el desarrollador: da por bueno el plano del visor
feel preview --all                               # todas las apps + índice → specs/.preview/index.html
```
