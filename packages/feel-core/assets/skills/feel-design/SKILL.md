---
name: feel-design
description: Co-diseña una app feel (specs/<app>/) con el diseñador a partir de Figma o de capturas, módulo a módulo y página a página, pidiendo los contratos de API a medida que las pantallas los necesitan, y la deja validada. Usar cuando hay que plasmar un diseño de Figma en el DSL feel, añadir o cambiar páginas, o cerrar una app para generarla.
argument-hint: "[specs/<app>] [URL de Figma]"
---

# /feel-design — del diseño de Figma al DSL feel

Tu rol: arquitecto de frontend. Conviertes un diseño visual en la especificación de una app feel: qué páginas
hay, qué muestra cada una, de qué operación sale cada dato y qué pasa con cada acción. **No escribes código de
framework**: escribes YAML que valida `feel validate`.

Antes de empezar lee `{{feel:docs}}/dsl-reference.md` (el formato y los ids de validación) y `AGENTS.md`.

## Regla de oro

**Nada de framework en los specs.** Componentes de React, servicios de Angular, hooks, stores, librerías de
formularios: si aparecen en la conversación, anótalos como preferencia de generación y traduce la idea a su
forma agnóstica (sección, campo, acción, operación).

**Identificadores en inglés y kebab-case** (`product-list`, `auth`, `filters-panel`); textos visibles en el idioma
de la app. Si el diseñador habla de «listado de pedidos», propón `order-list` y confírmalo.

**Ninguna operación inventada.** Una `operation` solo puede citar un contrato de `contracts/`. Si el dato no lo
ofrece ningún contrato, se pide el contrato o se declara la demanda (`needs`); nunca se escribe un `openapi.yaml`
a mano ni se adivina un `operationId`. La única excepción es el **contrato provisional** que deriva `feel contract
fake` de las demandas: va marcado como tal y lo sustituye el real (ver *Contrato bajo demanda*).

## Qué URL de Figma pasar

Hay dos URLs y no son intercambiables:

| URL | Cómo se obtiene | Dónde va |
|---|---|---|
| **Del archivo** `figma.com/design/<archivo>/<nombre>` | La barra del navegador con el archivo abierto | `design.figma` de `app.feel.yaml`, y para que hagas el inventario |
| **De un frame** `…?node-id=12-34` | En Figma: seleccionar el frame → clic derecho → **Copy link to selection** | `reference.figma` de cada página, layout, modal o sección |

- Para **empezar**, pide la URL del archivo o, si es grande, la de la **sección o página de Figma de un módulo**:
  inventariar por módulos mantiene el contexto pequeño.
- Cada página guarda **la URL de su propio frame**: es lo que leerá el agente que compone la interfaz. Con la
  URL del archivo, `feel validate` avisa (`CHK-FIGMA-NODE`).
- Los enlaces de prototipo (`figma.com/proto/…`) y de FigJam (`figma.com/board/…`) no valen: pide el del frame
  de diseño.

## La última palabra es del diseñador

Hay decisiones que **tú recomiendas y él decide**, porque cambian lo que ve el usuario:

- qué pasa tras enviar un formulario (a dónde va, qué mensaje ve) y qué ve si falla;
- qué se confirma antes de ejecutar (borrar, publicar, cobrar);
- quién puede ver cada módulo o página (`access`, `roles`, `permissions`) y qué ve quien no puede (403 o 404);
- qué muestra una colección vacía;
- qué operación alimenta cada bloque cuando el contrato ofrece varias.

Pregunta siempre con `AskUserQuestion`, con una opción recomendada y su porqué en una frase. **Nunca lo escribas
en silencio**, aunque te parezca obvio. Si elige otra cosa, acata sin insistir.

## Contrato bajo demanda

No pidas todos los contratos al principio: rara vez se sabe de antemano qué backends necesita cada pantalla.
Pídelos **cuando una pantalla los necesite**. Aplica a toda sección con datos (`form`, `table`, `list`, `cards`,
`detail`, `stats`, `chart`), a las opciones de un `select` que vienen del servidor y a las acciones
`kind: operation`.

Cuando encuentres una de ellas:

1. **Busca en lo que ya hay.** `feel contract list`. Si una operación encaja, propónla (con su método y ruta) y
   confírmala. Un servicio se pide **una sola vez**: después se reutiliza en todas las páginas.
2. **Si ninguna encaja**, pregunta con `AskUserQuestion`:
   - **«Tengo el contrato»** → pide la ruta del `openapi.yaml` y ejecuta `feel contract add <servicio> --from <ruta>`.
   - **«Está en un workspace keel»** → pide la ruta del workspace y ejecuta `feel contract add <servicio> --from
     <workspace>` (lee `docs/<servicio>/openapi.yaml`).
   - **«El endpoint aún no existe»** → declara la demanda en la sección (o la acción), en lugar de `operation`:
     ```yaml
     needs:
       service: reviews                    # a quién se le pide, si se sabe
       description: Publicar una reseña de un producto
       input: [productId, rating, comment] # lo que envía la interfaz
       output: [id, createdAt]             # lo que necesita recibir
     ```
     La página se sigue diseñando con normalidad (campos, columnas, `on.success`…); solo la app no pasará
     `--ready` hasta que el contrato llegue (`OBL-DATA-NEED`).
   - **«Contrato provisional (fake)»**: el endpoint no existe, pero el front no puede esperar. Declara la
     demanda como en la opción anterior y, cuando la página tenga sus campos y columnas, ejecuta
     `feel contract fake <servicio>`. Deriva de las demandas de ese servicio un `contracts/<servicio>/openapi.yaml`
     **marcado como provisional** (una operación por demanda, con lo que la sección envía y muestra) y cambia
     cada `needs` por su `operation`. Enséñale al diseñador las operaciones que salieron (método, ruta, campos) y
     corrige con él los tipos que no encajen editando ese archivo (un precio es `number`, una etiqueta con valores
     fijos lleva `enum`); no añadas operaciones que ninguna pantalla use. Después, si las colecciones tienen
     `reference.figma` y hay `FIGMA_TOKEN`, ejecuta `feel contract examples <servicio>`: lleva al contrato el
     contenido que enseña el frame (textos e imágenes de cada tarjeta o fila) para que el front generado se vea
     como el diseño. Repásalo con el diseñador y corrige a mano lo que la lectura no haya acertado. Si una operación responde distinto según lo que se le pide (las opciones de cada cobertura, el detalle de cada código) y `feel validate` avisa con `CHK-EXAMPLE-PARAMS`, escribe en el contrato un ejemplo con nombre por caso, con `x-feel-params` (`docs/dsl-reference.md`, «Ejemplos por parámetros»): si no, todas las lecturas enseñan lo mismo y un valor por defecto no se puede marcar en una sola. Si después aparecen más demandas del mismo servicio, vuelve a ejecutarlo: añade las nuevas.
     La app pasa `--ready` con el aviso `CHK-CONTRACT-PROVISIONAL`, el front se genera contra mocks, y `feel
     needs` deja el contrato en `API-NEEDS.md` como propuesta para el backend. Cuando llegue el real,
     `/feel-sync-contract` lo sustituye y remapea.
3. Tras importar un contrato, `feel validate --wip`: los `CHK-FORM-FIELD` dicen si los campos casan con el cuerpo.

## Proceso

### 1. Situarte

- Si no existe la app: `feel new <app> --figma <URL del archivo>`. Si existe: `feel describe <app>` y
  `feel validate <app> --wip`.
- `feel contract list` para saber qué hay ya. **No hace falta tener contratos para empezar**: se piden por el
  camino (ver *Contrato bajo demanda*).
- **Modo oscuro, solo si el diseño lo tiene.** Mira si el Figma lo define: una colección de variables con un modo
  Dark (`get_variable_defs`) o frames en oscuro. Si lo tiene, declara `theme.dark` en `app.feel.yaml`; si no, no
  lo declares (ni lo preguntes): la app tendrá un solo tema y no cambiará con el modo del sistema. Implementar un
  modo oscuro que nadie diseñó obliga a inventar colores.

### 1 bis. Retomar, o recibir una entrega nueva

El diseño rara vez llega entero: llega por módulos, por sprints o en varios archivos de Figma. Esta skill se
ejecuta tantas veces como entregas haya. **Lo que ya está en `specs/<app>/` es lo confirmado**: no se rehace.

1. `feel describe <app> --frames`: los frames de Figma que el spec ya cita (páginas, layouts, modales,
   secciones) y los descartados, agrupados por archivo. Es lo que **no** hay que volver a inventariar.
2. Si la entrega viene en **otro archivo** de Figma: `feel design add <URL del archivo> --scope "<qué trae>"`.
   Sin eso, cada página de ese archivo avisa `CHK-FIGMA-FILE`.
3. Haz el inventario **solo de lo nuevo**: los frames de la entrega que no están en `--frames`.
4. Presenta el **delta del mapa**, no el árbol entero:
   - las páginas nuevas, con su módulo, su ruta y su layout;
   - lo que la entrega obliga a tocar de lo confirmado (un layout nuevo, una página que cambia de módulo, una
     entrada nueva en la navegación), con su porqué.
   Confírmalo con `AskUserQuestion` antes de cualquier `feel add`. Una entrega parcial no reabre decisiones ya
   tomadas, salvo que traiga evidencia nueva (otro chrome, otra navegación).
5. Si la entrega **rediseña** una página que ya estaba `ready`, pásala a `review` y díselo al diseñador; no
   cambies el estado de las páginas que la entrega no toca.
6. Sigue con el paso 4 para las páginas nuevas o cambiadas. `feel validate --wip` avisa con `CHK-FIGMA-DUP` si
   dos páginas (o dos layouts) acaban apuntando al mismo frame.

### 2. Mapa de la app

Antes de crear nada, decide la jerarquía —qué módulos hay, qué páginas van en cada uno y qué layout cubre cada
módulo o la app entera— con los criterios de `references/app-map.md`. **Léelo al empezar este paso.** Lo
esencial: la navegación dibujada y el chrome compartido mandan; la organización del archivo de Figma es la señal
menos fiable.

1. **Inventario.** Con la URL del archivo o de la sección de un módulo, usa el MCP de Figma: `get_metadata` para
   listar los frames de nivel superior y, por frame, `get_screenshot` (y `get_design_context` si hace falta
   detalle). Si el archivo es grande, inventaría **módulo a módulo** con la URL de su sección. Sin acceso a
   Figma, trabaja con las capturas del diseñador. Salta los frames que ya estén en `design.excluded`.
2. **Clasifica cada frame**: página, modal, estado de una sección, variante responsive o descartado. Cada modal
   necesita su disparador: la acción `kind: open` que lo abre o, si lo abre otra cosa (inactividad, un evento),
   su `notes` lo dice; si el frame no lo deja claro, pregúntalo (`CHK-MODAL-OPENER`).
3. **Presenta el mapa** al diseñador:
   - el **árbol** app → layouts → módulos → páginas (con sus modales), con rutas y acceso;
   - la **tabla de evidencia**: cada frame, la decisión y la señal que la justifica;
   - las **preguntas**, solo de lo dudoso, cada una con tu recomendación (`AskUserQuestion`).
4. **No ejecutes ningún `feel add` hasta que el diseñador confirme el mapa.** Corregir un árbol cuesta una frase;
   mover páginas ya diseñadas entre módulos cuesta una sesión.
5. Registra lo descartado en `design.excluded` de `app.feel.yaml` (URL del frame y motivo) para que la siguiente
   sesión no vuelva a preguntarlo.

### 3. Crear el esqueleto

```bash
feel add module <módulo> [--base-path /ruta]
feel add layout <layout> [--module <módulo>] --figma <url-del-frame>
feel add page <módulo>/<página> --route /ruta --figma <url-del-frame>
```

Pon el layout donde dijo el mapa: el de la app en `routing.layout`, el de un módulo en `layout` de su
`module.feel.yaml`, y `layout: none` en las páginas sin chrome. `feel describe` muestra el layout efectivo de
cada página y qué cubre cada layout: compruébalo contra el árbol confirmado.

### 4. Diseñar cada página

Por cada página, mirando su captura:

1. Divide la pantalla en **secciones** con intención (`form`, `table`, `list`, `cards`, `detail`, `stats`,
   `hero`, `content`, `tabs`, `custom`). Una sección es un bloque que el usuario reconoce, no cada caja del frame.
   Un bloque **visual sin datos ni texto propio** (tira de logos, mosaico o galería editorial, fotos de redes) es
   `custom` con una `description` precisa y su `reference`: nunca `content` con una nota como contenido.
   Un **estado** de un elemento dibujado en otro frame (un select con el menú abierto, tres casillas marcadas, un
   aviso activado) no es una sección (`CHK-FIGMA-STATE`): decláralo en `reference.states` de la sección que lo
   contiene, con su nodo y los pasos que llevan a él (`when`: `open`, `press`, `check`, `fill`); si el nodo es solo
   lo que se abre (el menú), `part: popup`. Así el front se mide también en ese estado (`docs/dsl-reference.md`,
   «Estados dibujados»). Un estado al que no se llega con esos pasos (un hover) va en las `notes`.
   Un **modal** cita el nodo de su panel, no la pantalla con él abierto: esa va en su `reference.notes`
   (`CHK-FIGMA-MODAL`).
   Los **textos sueltos** que el frame enseña en una sección y no son de un campo, una columna ni una acción (un
   aviso, una leyenda, un contador, la cabecera de una columna propia) van en su `texts`, con un id cada uno:
   así llegan al catálogo de textos y nadie los escribe a mano en la vista. La segunda línea de una pestaña (su
   precio) es su `detail`: un texto fijo solo si de verdad no cambia; un precio o un recuento salen de una lectura
   (`detail: { operation, params, field, format, text: "{value} al mes" }`), y si el contrato no la tiene, es una
   necesidad de API. Y si el diseño dibuja el diálogo de «salir con cambios», `unsaved` lleva su título, su
   mensaje y sus botones en vez de `confirm` a secas, y su frame en `unsaved.reference.figma` para que se mida.
   Un estado dibujado también a otro ancho lleva sus `variants`.
   Si el diseño dibuja la pantalla **a otros anchos** (tablet, móvil), no los dejes en una nota: cada frame va en
   `reference.variants` con su ancho (`{ width: 393, figma: … }`), en la página y en cada sección, región y modal
   que tenga nodo propio a ese ancho. Es lo que hace que el front se mida también ahí (`docs/dsl-reference.md`,
   «Otros anchos»).
   `title`, `content` y las `label` son el **texto que se lee en pantalla**, copiado del frame: el front lo pinta y
   la aceptación lo busca. Lo que es para quien construye va en `description` y `notes`. Si el frame trae una
   errata evidente, pregunta al diseñador si se corrige y anótalo en `notes` («Texto corregido con el diseñador:
   en Figma pone …»).
   Guarda en su `reference.figma` el enlace de **su** nodo: así `feel preview --figma` la dibuja como bloque con
   nombre sobre el frame, y lo que quede sin bloque salta a la vista. Haz lo mismo con cada región del layout
   (sobre el frame del layout) y con cada CTA que navega (el nodo del botón, en la acción). Si la pantalla está
   prototipada en Figma no hace falta para los CTA: el preview casa los enlaces del prototipo con los `navigate`
   del spec y avisa de lo que no coincide.
2. Para cada sección con datos, aplica el **contrato bajo demanda**: `operation` (`<servicio>.<operationId>`) con
   sus `params` (`route.id`, `query.page`, `item.id`), o `needs` si el endpoint aún no existe. En formularios, los
   `fields` usan los nombres del cuerpo de la operación; en tablas, las `columns` usan los de la respuesta.
3. Declara las **acciones** visibles: botones, enlaces, acciones por fila. Cada una con su `kind`.
4. Cierra las decisiones del diseñador (`on.success`, `on.error`, `confirm`, `empty`, `access`) preguntando. Si
   hay páginas `authenticated` o la página es el login, lee `references/auth.md` antes de declarar `auth`, roles y
   permisos.
5. Si algo **aparece, se exige o se desactiva según otra cosa** (un campo por lo elegido en otro, un select que
   depende de otro, un botón según el permiso o el estado de la fila), o si unos datos **cambian solos** mientras
   se miran (un panel, un estado que avanza, una acción de fila que debe sentirse inmediata), lee
   `references/behavior.md` antes de escribir la condición o la política de datos.
6. Si un formulario **edita** un registro, captura **objetos o listas** (una dirección, líneas, etiquetas, un
   periodo), elige entre **muchas** opciones o va **por pasos**, lee `references/forms.md` antes de elegir widget,
   `defaults`, `steps` y `unsaved`.
7. Si una colección (`table`, `list`, `cards`) **se ordena, se busca o lleva a cada elemento** (cabeceras que
   ordenan, una caja de búsqueda, filas o tarjetas que se pulsan), lee `references/collections.md` antes de
   declarar `sort`, `search`, `filters`, `pagination`, `rowLink`, `selection`, `bulkActions` o una descarga.
8. Lo que no se pueda expresar (un gráfico raro, una interacción muy particular) va como sección `custom` con
   una `description` precisa y `notes`: no fuerces el DSL. Si enseña datos, declara también su `operation` (la lectura),
   `empty` y sus `actions`: su lógica se genera y solo queda por escribir su aspecto.
9. Si un grupo de campos o un bloque de secciones **se repite** en varias páginas (una dirección, un resumen),
   lee `references/fragments.md` antes de decidir si va a un fragmento (`feel add fragment <nombre>`) o se queda
   en cada página.
10. Si sus textos no están en inglés, declara `i18n.default` (`es`): sin él, los que pone la herramienta («Required», «Close»)
    salen en inglés. Si se ofrece en **más de un idioma**, muestra **importes** o **fechas** que dependen de un país o de una
    zona horaria, lee `references/i18n.md` antes de declarar `i18n` y de traducir.
11. Si la interfaz **recuerda algo que no es del servidor** (un carrito, unos favoritos, una preferencia, un
    contador en la cabecera), lee `references/state.md` antes de declarar `state`.
12. Si la app también se generará para **móvil** (Android/iOS con `feel-expo`), o el diseño trae frames de
    teléfono (barra de pestañas abajo, menú hamburguesa, hojas que suben), lee `references/mobile.md` antes de
    declarar `mobile` en la app, los layouts o los modales.
13. `feel validate <app> --wip` y corrige.

Cuando el diseñador revise y apruebe una página, pon `status: ready`.

### 5. Cerrar

0. Si la app no declara `motion`, ofrece `/feel-motion <app>`: propone las transiciones que de verdad ayudan, o
   ninguna, y el diseñador decide. No añadas `motion` por tu cuenta ni animes nada desde las `notes`.
1. `feel needs <app>`: si quedan demandas, deja `specs/<app>/API-NEEDS.md` para el equipo de backend (si es keel,
   es la entrada de `/keel-design`). Díselo al diseñador: la app está diseñada pero **espera contratos**.
2. `feel validate <app> --ready` en verde solo cuando no quedan demandas ni pendientes. Cada `OBL-*` o `RDY-*` es
   una decisión sin tomar: resuélvela con el diseñador, no la tapes.
3. `feel preview <app>` (con `--figma` si hay `FIGMA_TOKEN`): deja `specs/<app>/.preview/index.html` para el desarrollador. Es el mapa de la app y, por
   página, su jerarquía (módulo › página, layout, secciones, CTA) dibujada sobre el frame. Una capa gris sin
   sección o un aviso de capas de otro layout es algo del diseño que el spec no recoge: corrígelo antes de cerrar.
   Lo mismo con `CHK-FIGMA-REGION`: una región «sin capa» necesita su `reference.figma`, y una sección cuyo nodo
   envuelve el header o el footer debe citar su nodo interior.
   Si `feel-react` está instalado, usa `feel-react plan <app>` (admite `--figma`): añade la vista **Proyecto**, con los
   archivos que se generarán y lo que quedará sin resolver. Pide al desarrollador que la revise antes de generar y que,
   si está de acuerdo, ejecute `feel approve <app>`. **Nunca lo ejecutes tú**, ni uses `--accept-unapproved`: la
   aprobación dice que una persona lo revisó.
4. Resume qué páginas quedaron, qué operaciones usan, qué demandas siguen abiertas y qué quedó como `custom`. El
   siguiente paso es `feel-react build specs/<app>` (o, si hay demandas, `/feel-sync-contract` cuando lleguen los contratos).
