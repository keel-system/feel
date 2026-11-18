# Metodología feel

feel aplica a las aplicaciones web la misma idea que keel aplica a los servicios de backend: **el diseño se
escribe una vez, sin tecnología dentro, en un DSL tipado que se valida con exit code**, y un generador por
framework lo convierte en un proyecto que arranca antes de que lo toque ningún agente.

## El problema que resuelve

Una aplicación llega como un archivo de Figma. Entre ese archivo y el código hay decenas de decisiones que hoy
se toman en silencio y se pierden: qué endpoint alimenta esta tabla, qué pasa si el formulario falla, quién
puede ver esta página, qué se confirma antes de borrar. feel las obliga a quedar **escritas, revisables y
versionadas** antes de generar, en un formato que un agente puede leer y completar sin adivinar.

## Las piezas

```
app ─┬─ contratos      (contracts/<servicio>/openapi.yaml: qué ofrece el backend)
     ├─ layouts        (la estructura que envuelve páginas: header, sidebar, outlet…)
     └─ módulos ─┬─ layouts propios
                 └─ páginas ── secciones ── campos, columnas, acciones
```

- **App**: identidad, contratos que consume, tema de `@feel-system/ui` y enrutado global (home, login, 404).
- **Módulo**: una zona funcional con su ruta base, su acceso y su entrada en la navegación.
- **Layout**: regiones; exactamente una `outlet`, donde se pinta la página.
- **Página**: una ruta y sus secciones, con la referencia de diseño de la que salen (Figma o captura).
- **Sección**: un bloque con intención: `form`, `table`, `list`, `cards`, `detail`, `stats`, `chart`, `hero`,
  `content`, `tabs` o `custom`. Las que tienen datos citan la **operación** del contrato que los carga o envía.
- **Acción**: lo que el usuario puede hacer: enviar, navegar, llamar a una operación, abrir un modal.

## Cómo se decide la jerarquía

Qué módulos hay, qué páginas van en cada uno y qué layout cubre cada módulo o la app entera **no se copia de la
organización del archivo de Figma**, que suele ir por sprint, versión o flujo. Se infiere de lo que el diseño
dibuja: la navegación (cada entrada principal suele ser un módulo), el chrome compartido entre pantallas (un
layout por chrome distinto), las fronteras de acceso (público, autenticado, administración) y si una vista
merece URL (si no, es un modal, un estado o una variante). `/feel-design` presenta ese mapa como árbol, con una
tabla de evidencia por frame y preguntas para lo dudoso, y **no crea nada hasta que el diseñador lo confirma**.
Los criterios completos están en la skill (`references/app-map.md`).

## Las tres fases

1. **Diseñar.** `/feel-design` conversa con el diseñador, lee cada frame de Figma y escribe los YAML. Las
   decisiones de comportamiento (qué pasa al enviar, qué se confirma) **las recomienda el agente y las decide la
   persona**. `feel validate --ready` compone el veredicto.
2. **Generar.** `feel-<tech> build specs/<app>` escribe todo lo que se deduce del diseño: proyecto, rutas,
   guardas de acceso, layouts, una página por archivo de página, clientes tipados de cada contrato, formularios
   con su validación, estados de carga/vacío/error y mocks de la API. Pregunta el stack (router, librería de
   formularios, fetching) y lo guarda en el proyecto, nunca en el diseño.
3. **Completar.** Dentro del proyecto, `/feel-generate-<tech>` compone la parte visual con `@feel-system/ui` a
   partir de las referencias de diseño, y no termina hasta que cada flujo del diseño funciona contra los mocks.

## Contratos bajo demanda y el ciclo con keel

Los contratos no se piden todos al principio: rara vez se sabe de antemano qué backends necesita cada pantalla.
`/feel-design` los pide **cuando una sección necesita datos** que ningún contrato de `contracts/` ofrece. Hay tres
salidas:

```
sección con datos ──► ¿lo ofrece un contrato importado? ── sí ──► operation: <servicio>.<operationId>
                              │ no
                              ├─ «tengo el contrato» / «está en keel» ──► feel contract add ──► operation
                              └─ «aún no existe» ──► needs: { service, description, input, output }
                                                        │
                                       feel needs ──► specs/<app>/API-NEEDS.md ──► backend (/keel-design)
                                                        │
                                       contrato nuevo ──► /feel-sync-contract ──► operation
```

Así el frontend no se bloquea esperando al backend ni inventa su API: la **pide por escrito**. Con keel el
círculo se cierra: keel publica `openapi.yaml`, feel lo consume y, cuando falta algo, feel le dice a keel qué
construir. Una app con demandas abiertas es válida pero no está lista (`OBL-DATA-NEED`).

## Principios

- **El diseño es la fuente de verdad.** Un cambio funcional se hace en `specs/` y se regenera.
- **Cero framework en el diseño.** React o Angular se eligen al generar, y se puede cambiar de idea.
- **El contrato manda.** Ninguna operación inventada: cada dato sale de un `openapi.yaml` de `contracts/`. Si el
  backend es keel, ese contrato lo produce `/keel-docs` y feel lo consume tal cual.
- **Ninguna decisión de comportamiento sin respuesta.** Lo que el diseño deja sin decidir aparece como
  pendiente (`OBL-*`, `RDY-*`) y bloquea `--ready` hasta que se declara.
- **Lo derivable no lo escribe un agente.** Rutas, clientes, tipos y formularios salen del generador; el agente
  se ocupa de lo que no se puede deducir: la composición visual fiel al diseño.
