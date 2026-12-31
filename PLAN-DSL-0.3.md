# Plan: DSL 0.3, lo que la corrida de `offering` dejó sin poder declarar

## Contexto

La corrida de `/feel-generate-angular` sobre `offering` terminó en verde, pero con 6 excepciones de fidelidad y varios
arreglos a mano en `common`. Tres causas eran fallos del generador y ya están corregidas (`dc75be1`). Las demás son cosas
que el diseñador sabía y el DSL no le dejaba decir. Este plan las añade de forma general: nada aquí nombra `offering`.

## Principios

- **Aditivo.** Un spec 0.2 sigue valiendo sin cambios; `feel migrate` sube la versión.
- **Cada clave se genera en React y en Angular** y pasa `parity-check`; en Expo cuando aplique.
- **Lo que hoy va en `notes` y es medible pasa a ser una clave.** Las notas quedan para lo que solo el agente puede leer.
- **Sin respuesta, no hay `--ready`:** una decisión nueva que el diseño deja abierta es un pendiente que bloquea.

## Incrementos

### D12 — Frames por ancho
- `reference.variants`: lista de `{ width, figma }` en páginas, layouts, secciones y modales (hoy tablet y móvil van en notas).
- La puerta de fidelidad compara cada ancho declarado con su frame; sin variante, sigue comprobando solo el desbordamiento.
- `design:screens` captura esos anchos, y el revisor de diseño los recibe en su lista de pantallas.
- **Hecho cuando:** una página con frame de móvil falla la puerta si la vista no se adapta, en los dos generadores.

### D13 — Estados con frame
- `reference.states`: lista de `{ id, figma, when }` para estados que el diseño dibuja (menú abierto, 3 elegidos, aviso activado).
- `when` usa lo que la aceptación ya sabe hacer: abrir un control, rellenar campos, pulsar una acción.
- Sustituye a las secciones `custom` que solo existen para colgar un frame (como el menú de un select).
- **Hecho cuando:** un estado declarado se abre solo en la puerta y se compara con su nodo.

### D14 — El frame de un modal es el modal
- `feel validate`: aviso `CHK-FIGMA-MODAL` si el nodo de un modal mide como la pantalla entera.
- La puerta, ante un nodo así, localiza el panel dentro de la pantalla en vez de exigir una excepción.
- **Hecho cuando:** un modal con la pantalla completa por referencia se mide sin excepciones, o `validate` lo avisa.

### D15 — Mocks que responden a sus parámetros
- `feel contract fake` y `feel contract examples` guardan ejemplos por valor de parámetro, no uno por operación.
- El servidor de mocks elige el ejemplo que casa con los parámetros de la petición; sin coincidencia, el general.
- `options` acepta `default: <campo>`: la opción marcada por los datos llega seleccionada, sin ensuciar el formulario.
- **Hecho cuando:** dos selects de la misma operación con parámetros distintos enseñan opciones distintas.

### D16 — Textos y confirmaciones declarables
- `unsaved` acepta el objeto de `confirm` (título, mensaje, botones, tono), además de `confirm` a secas.
- `texts` en una sección: textos sueltos de la vista con su id, que van a `messages` como los demás.
- `tabs[].detail`: segunda línea de una pestaña (texto o campo de una lectura).
- **Hecho cuando:** ninguna de las tres cosas obliga a editar `common/messages` ni a crear un archivo de textos propio.

### D17 — Proceso del agente (los tres generadores)
- Tras el último ciclo de arreglos, el orquestador vuelve a pasar las puertas y una revisión de código del delta.
- El informe final separa «verificado» de «cambiado después de la última revisión».
- La guía de estilos pide alojar las fuentes en el proyecto: el build no debe depender de la red.

## Orden y verificación

D14 y D15 primero (quitan excepciones hoy); después D12, D13, D16 y D17. Por incremento: fixture `store` cambiada con la
CLI, los tres goldens, `react-check`, `angular-check`, `parity-check` y `expo-check`. Al final, regenerar `offering` y
contar excepciones: el objetivo es pasar de 6 a las que sean del diseño (contenido que Figma aún no dibuja).

## Decisiones

- **Versión 0.3** (2026-12-25): todo es aditivo, pero un generador anterior debe poder decir «este diseño pide feel 0.3».
  `feel migrate` solo cambia el número. Subida con `options.default` (D15): `feel new` crea apps 0.3 y los tres generadores la declaran.
- **Los estados con frame conviven con las secciones `custom`:** no hay migración automática; `feel validate` avisa de una
  `custom` que parece solo un estado y sugiere `reference.states`.
- **Orden:** D15, D14, D17, D12, D13, D16.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| Redes en la nube | 17 de 17 (lotes `20261225-1449` y `20261225-1503`, `ef7bd0e`) | Con los seis incrementos, los arreglos de las dos corridas de `offering` y las cuatro mejoras posteriores. En el primer lote dos sandboxes no se crearon (fallo de `sbx`, sin ejecutar nada); esas dos redes pasaron en el segundo |
| Segunda corrida de `offering` | hecha (2026-12-25) | `/feel-generate-angular` en modo evolución sobre el diseño 0.3: 89 min, 7 agentes. Aceptación 11 de 11, 15 tests, fidelidad 16 de 16 (escritorio 0,99; 834 px 0,96; 393 px 0,80, antes 0,55). D17 funcionó: nada quedó sin revisar. Dejó seis arreglos generales del generador: la puerta espera el popup que abre un estado (fallaba a ratos y costó unos 25 min de la corrida), no espera imágenes perezosas que nunca entran en la ventana (la tanda baja de 4 a 1,4 min) y borra los recortes de piezas que el plan ya no tiene; `feel:check` lee variantes con comentarios y acepta `--evolving` mientras se resuelve `EVOLUTION.md`; las pestañas sembradas de Angular usan `ngTabContent`; y `CHK-FIGMA-VARIANT` avisa del ancho que solo dibuja la página |
| Tras la segunda corrida | hecho (2026-12-25) | Cuatro mejoras que la corrida dejó como «sin verificar» o escritas a mano. (1) `--refresh` borra siempre los huérfanos intactos del generador (un frame o un `*.gen.*` de una pieza eliminada); `--prune` queda para las semillas del agente sin tocar. (2) Un estado dibujado lleva sus `variants` y se mide a cada ancho que la página declara; las secciones de pestañas, también. (3) `unsaved.reference` cita el frame del diálogo de «salir con cambios»: la puerta cambia un campo, sale por una acción `navigate` y lo compara (o sigue `reference.when`). (4) `tabs[].detail` puede salir de una lectura (`operation`, `params`, `field`, `format`, `text` con `{value}`), sin retener las pestañas. Sonda `forms-edge` con las cuatro: React y Angular compilan, pasan lint y `parity-check` (18 casos, 9 pantallas). En Expo solo han pasado los tests del paquete |
| Aplicado a `offering` | hecho (2026-12-25) | Diseño en 0.3 con las claves nuevas y proyecto Angular regenerado: aceptación 11 de 11, fidelidad 15 de 16 con 1 excepción (antes 8 de 8 con 6). Falla el detalle de cobertura a 393 px, una diferencia real. Queda el `EVOLUTION.md` para el agente |
| Previos (generador) | hecho (2026-12-25, `dc75be1`) | Puerta de fidelidad: diálogos medidos donde se pintan y render recortado a su nodo; botón de cerrar en modal y drawer sembrados; comando de aceptación por módulo de los constructores |
| D15 — mocks por parámetros | hecho (2026-12-25) | Ejemplos con `x-feel-params`, servidor de mocks, mocks del navegador y `CHK-EXAMPLE-PARAMS`. `options.default` (primera clave de 0.3, con `CHK-OPTIONS-DEFAULT`). La aceptación comprueba lo que ofrece cada select y con qué opción empieza; la sonda `forms-edge` (ya en 0.3) lo ejercita en React y Angular, iguales en `parity-check` |
| D14 — frame de un modal | hecho (2026-12-25) | `CHK-FIGMA-MODAL` ya existía (con `feel preview --figma`). La puerta compara un modal cuyo nodo es la pantalla entera donde la app lo pinta, y no mide por la altura de su frame un panel a toda la altura de la ventana. En `offering`: de 6 excepciones a 1 (la del contenido que el ejemplo no trae) |
| D17 — proceso del agente | hecho (2026-12-25) | Los tres orquestadores: lo que el constructor cambia tras la última revisión pasa por revisión de código y por las puertas antes de cerrar la unidad; el informe lo separa en «unverified». Las guías de estilos piden alojar las fuentes en el proyecto (el `@import` de un CDN rompía el build de Angular sin red). Sin medir todavía en una corrida real |
| D12 — frames por ancho | hecho (2026-12-25) | `reference.variants` en páginas, layouts, secciones y modales; la puerta mide cada ancho contra su frame (`<página> @<ancho>`), `design:screens` deja una captura por ancho y las excepciones llevan `width`. `CHK-FIGMA-VARIANT`. Medido con los frames reales de tablet y móvil de `offering` (copia): las páginas pasan a 834 y 393, y el detalle de cobertura a 393 falla por una diferencia real de márgenes que antes nadie medía |
| D13 — estados con frame | hecho (2026-12-25) | `reference.states` en una sección: nodo, pasos (`open`, `press`, `check`, `fill`) y `part: popup`. La puerta da los pasos (con su pestaña o su modal) y mide la sección o lo que se abre. `CHK-FIGMA-STATES`; `CHK-FIGMA-STATE` ya remite a la clave. Medido en `offering` (copia): el menú abierto del select (0,93) y el formulario con una cobertura elegida (0,97), los dos sin sección `custom` |
| D16 — textos y confirmaciones | hecho (2026-12-25) | `unsaved` con su propia pregunta (título, mensaje, botones, tono), `texts` en una sección y `tabs[].detail` (texto fijo). En React, Angular y Expo; la aceptación pulsa el botón y lee el título declarados. La sonda `forms-edge` usa las tres: iguales en `parity-check`, con 18 casos de aceptación |
| D18 — sumar en la lista | hecho (2026-12-26) | `increment` en un `add` con `key`: suma ese campo al del elemento que ya está. En React, Angular y Expo, con `REF-STATE` y `CHK-DSL-VERSION`; la aceptación lo añade dos veces y lee la cantidad. La fixture `store` pasa a 0.3 para usarlo |
| D19 — movimiento | hecho (2026-12-26) | `motion` en la app (nivel y navegación), en una página (`enter`) y en una sección (`enter`, `shared`), siempre con su `why`; `CHK-MOTION-*`. La skill `/feel-motion` lo propone y el diseñador decide. En React y Angular, una hoja y una función idénticas (`gen/code/motion.js`) sobre View Transitions; regla `motion` en `feel:check` y `accept/motion.accept.gen.ts` con y sin movimiento reducido. En Expo, solo la transición de pantallas. Medido en `store`: 200–310 ms por navegación también con la CPU a un cuarto, sin tareas largas y con CLS 0 |
| D20 — la cabecera se declara | hecho (2026-12-27) | En las acciones de una región de un layout: `menu` (submenú fijo o de una lectura), `kind: search` y `total` (suma de una lista del estado). En React, Angular y Astro, con `CHK-LAYOUT-*` y una aceptación propia por layout (`accept/layouts/`). La sonda `contract-edge` los usa |
| D21 — lo que se pliega y lo que no se dibuja | hecho (2026-12-28) | `collapse` y `kind: open` hacia una región en un layout; `rowLink: { modal, params }`, `item.titleHidden` y `labelHidden` en una página. En React, Angular y Astro, con `CHK-LAYOUT-COLLAPSE`, `CHK-LAYOUT-NARROW` y `CHK-ITEM-NAME`. Sondas: `live-edge` y `contract-edge` |
| D22 — lo que se guarda de la opción elegida | hecho (2026-12-30) | `options.set: { campo: campo de la opción }` en un campo de un formulario. En React, Angular, Astro y Expo, con `CHK-OPTIONS-SET` y la aceptación de lo que se añade a una lista. Sonda: `forms-edge` |
| D24 — vaciar el formulario enviado | hecho (2026-12-30) | `on.success.reset: true` en un formulario con operación (F140). En los cuatro generadores, con `CHK-FORM-RESET` y la aceptación de que vuelve a estar vacío. Sondas: `forms-edge` (se prueba) y `live-edge` (con `unsaved`, solo se genera) |
| D22 — un dato suelto con formato | hecho (2026-12-29) | `item.meta: [stock, { field: price, format: currency }]`, con los formatos de una columna (F77). En los cuatro generadores, con `CHK-DSL-VERSION`. Sonda: `forms-edge` |
| D23 — los textos sueltos de una región | hecho (2026-12-29) | `texts` en una región de un layout, como en una sección: el copyright de un pie, el `alt` de una tira de logos. En React, Angular y Astro, con su traducción, `CHK-LAYOUT-TEXTS` y `spec-texts` de `feel:check`. En Expo no se dibujan, como el resto de la región. Sonda: `live-edge` |
| Ajustes de `tienda` | hecho (2026-12-26) | `pagination.total` en la lógica generada (y en los mocks), la regla `spec-texts` de `feel:check`, y las regiones del layout medidas en el frame de cada página. En una copia de `tienda`: fidelidad 16 de 16 (4 páginas fallaban en falso), el pie de 0,57–0,74 a 0,98–0,99, y añadir una unidad a una línea de 3 deja 4 |

## Decisiones tomadas durante la implementación

### D15

- **Los ejemplos por parámetros son del contrato, no del DSL:** `examples` con nombre de OpenAPI y `x-feel-params` en cada uno.
  El diseño no cambia; el mismo contrato vale para React, Angular y Expo, y para el backend es documentación.
- **No hay comando que los escriba:** `feel contract fake` deriva esquemas, no contenido. `feel validate` detecta el caso
  (`CHK-EXAMPLE-PARAMS`) y la skill `/feel-design` dice qué escribir.
- **Una colección con ejemplo para sus parámetros responde con él;** sin él, con sus filas con estado (altas y borrados), como antes.
- **`options.default` da el valor inicial, no un cambio:** sus opciones se leen antes de crear el formulario (React: la
  lectura va delante de `useForm`; Angular: entra en `defaults` y `ready` de `injectForm`), así que no ensucia el formulario.
  Con parámetros que dependen de otro campo no vale: esas opciones llegan después.
- **Un modal con la pantalla por referencia no necesita otro nodo:** la pantalla comparte los píxeles de la ventana, así que
  el panel se recorta en el frame donde la app lo dibuja y solo cuentan los textos que caen dentro. Su tamaño no se mide.
- **Una variante mide lo que tiene nodo a ese ancho:** la página entera siempre; secciones, regiones y modales solo si declaran
  su variante. Las secciones de las pestañas no se repiten por ancho. Un modal que llena la ventana (en un teléfono) se mide
  entero: es opaco, a diferencia de un fondo oscurecido.
- **Un estado es de una sección y se alcanza como lo haría una persona:** por las etiquetas del spec, no por selectores. Lo que
  no se alcanza así (un hover) sigue en `notes`. Las secciones `custom` de estado conviven: no se migran.
- **`tabs[].detail` es texto fijo:** el plan preveía también un campo de una lectura; queda fuera hasta que un diseño lo pida
  (en `offering` el precio de cada pestaña es fijo). La pestaña se llama como su `label`; el detalle la describe.
- **`texts` no se comprueba en pantalla:** un texto suelto puede ser condicional (un aviso que aparece después), así que la
  aceptación no lo busca al cargar. Su sitio es el catálogo de textos; la vista decide cuándo enseñarlo. Lo que sí se exige es
  que lo use: `spec-texts` (`feel:check`) avisa mientras falte y falla con `--complete`. En React y Angular mira la vista de la
  sección; en Expo, el código del módulo, porque su proyecto no lleva `structure.gen.json`.
- **`add` con `key` sigue reemplazando:** cambiarlo habría cambiado apps ya generadas; sumar se pide con `increment`.
- **Una región del layout se cita una vez, en el frame de una página.** En las demás se sitúa por su borde vertical más cercano
  (la cabecera arriba, el pie abajo) si su frame tiene el mismo ancho; si ningún frame la contiene, no se mide.
- **Hallado al aplicarlo a `offering`** (tres arreglos generales): `feel:check` pedía un ancla propia a cada estado declarado;
  la aceptación comprobaba las opciones de un select como si fuera siempre nativo (ahora, con cualquier control: lo abre y
  mira la opción elegida por `aria-selected`); y la puerta leía el color de un texto sin la opacidad de lo que lo contiene.
- **La puerta de fidelidad no usa los límites de render de Figma** (`absoluteRenderBounds`): no coinciden con la imagen exportada.
  El runner localiza el nodo donde la imagen se vuelve opaca.
- **El diálogo de «salir con cambios» es un estado más.** `unsaved.reference` se convierte en un estado `<sección>@unsaved` con `part: popup` (`lib/design-states.js`), así que reutiliza la puerta, los frames y los avisos de `reference.states`. Los pasos se derivan (un campo que cambiar y una acción `navigate`); si la sección no tiene salida, el diseño los declara en `when`. En `offering` no hay salida todavía («Desistir de la venta» está pendiente), y `feel validate` lo dirá al citar el frame.
- **`detail` leído no retiene las pestañas.** La lectura no es de suspense: mientras llega, la pestaña va sin su segunda línea. El texto que envuelve al dato vive en el catálogo con `{value}`; el dato se formatea con `formatValue`, como una columna.
- **Huérfanos:** lo del generador que nadie tocó se borra en cada `--refresh`; una semilla del agente intacta sigue esperando a `--prune`, porque el agente puede contar con ella.

### D19

- **El movimiento vive en una hoja del generador, no en las vistas.** Se apoya en las anclas `data-feel-*`, que `feel:check` ya
  exige: activarlo o cambiarlo no toca un archivo del agente, y por eso no deja entrada en `EVOLUTION.md`.
- **Solo se captura la región de la página.** La raíz queda fuera de la transición: la cabecera y el menú siguen vivos. El
  contenido que entra no recibe clics con el ratón mientras dura (unos 200 ms); es propio de las transiciones de vista.
- **Exige `:active-view-transition-type`.** Sin él, React fundiría la pantalla entera también al buscar o filtrar; en esos
  navegadores se cambia de página sin animar (`MOVES_PAGES`).
- **Cambiar de búsqueda, de pestaña o abrir un modal con dirección no es navegar:** `pageMotion` compara la página, no la URL.
  Angular captura igualmente y descarta la transición (5–30 ms medidos); React ni la empieza.
- **El movimiento de una sección va por su `id`,** porque el ancla no lleva la página: dos usos distintos del mismo `id` son
  `CHK-MOTION-ID` en vez de una animación que aparece donde nadie la pidió.
- **`shared` une secciones, no filas con su detalle.** Nombrar cada fila de una lista captura una imagen por elemento y pide código
  en las vistas del agente. Queda fuera hasta que un diseño lo pida.
- **Un modal no admite `motion`:** ya lo anima la librería, y sus duraciones son fijas en su CSS.
- **En Expo se respeta la transición de cada plataforma,** unida al gesto de volver: `fade` y `slide` de la app no la cambian;
  `none` la quita y una página puede pedir `fade` o `none`. `enter` y `shared` de una sección aún no se generan. Sin probar en
  un dispositivo.

### D24

- **Nace de la corrida de `ecomerce`:** «el formulario se vacía» solo cabía en `notes`, y dependía de cada agente.
- **Es un resultado del envío, no un comportamiento del formulario:** va con `toast` y `alert`, y no se hace si falla.
- **Vuelve a los valores de partida,** así que un formulario prellenado recupera lo prellenado. Lo enviado deja de contar como pendiente.

### D23

- **Nace de dos corridas de `tienda`** (React y Angular): el pie estaba en prosa y el agente escribió su copyright a mano en los dos.
- **Misma forma que `texts` de una sección,** así que el catálogo, la traducción y `feel:check` son los mismos. La vista sembrada los
  pinta en un párrafo; uno que sea un nombre accesible lo coloca el agente en su imagen.
- **No en `outlet` ni en los avisos:** esas regiones las llena la app.

### D22

- **Nace de la novena corrida de `tienda`:** la talla se guardaba vacía en el carrito porque solo la contaban las `notes`.
- **El valor sigue siendo uno;** lo demás va a otros campos del formulario, normalmente `hidden`, y se lee con `form.<campo>`
  como siempre: ni expresiones nuevas ni acciones que lean la opción.
- **Se rellena al cambiar lo elegido, venga de donde venga** (el usuario, `options.default`, `reset`). Sin nada elegido, se vacía; si
  las opciones aún no han llegado o ya no traen ese valor, se queda como está.
- **No cuenta como un cambio sin guardar** lo que sale de la opción que llega elegida.

### D21

- **Nace de la cuarta corrida de `tienda`:** a 390 px la cabecera medía 360 px de alto, el agente la dejó crecer y nada lo vio.
- **`collapse` es de la región y `open` abre una región:** el panel no es una pieza nueva, así que lo que lleva dentro conserva su
  declaración, sus textos y su ancla. `keep` nombra lo que queda a la vista; lo demás se pliega.
- **`popover` nativo, sin librería:** Escape, el clic fuera y el foco son del navegador, igual en React, Angular y Astro. Solo es
  propio cerrarlo al seguir un enlace o al ensanchar la ventana.
- **Lo plegado en otra región se pinta dos veces** (en su sitio y en el panel) y se ve una: el ancho decide cuál.
- **`rowLink: { modal, params }`:** toda la fila abre un modal con dirección propia. `titleHidden` y `labelHidden` dicen que el
  diseño no dibuja un título o una etiqueta; siguen ahí para un lector de pantalla.
- **En Expo no cambia nada:** su navegación no sale de las regiones.

### D20

- **Nace de dos corridas de `tienda`:** los submenús, el buscador y el importe del carrito estaban en prosa y cada corrida los
  resolvió de otra forma, una de ellas sin dos de los tres submenús y con todas las puertas en verde.
- **La entrada sigue siendo un enlace.** El submenú va al lado, en un `details` que se abre sin JavaScript; la aceptación pulsa
  la entrada con el ratón después de pasar por lo que abre el submenú, para que uno que la tape falle.
- **Los elementos fijos de un submenú son acciones de la región,** no una lista nueva: así conservan destino, textos y traducción.
- **`total` multiplica los campos de `sum`** y suma los elementos: cubre el importe de un carrito sin un lenguaje de fórmulas. Se
  ve también con 0, al revés que `badge`, porque así lo dibujan los diseños.
- **Solo en regiones de layout** (`CHK-LAYOUT-ONLY`): una página ya tiene `search`, filtros y secciones.
- **Un destino sin diseñar es `custom` con `disabled: true`:** no deja `TODO(feel)` y se ve deshabilitado.
- **En Expo no se dibujan:** su navegación no sale de las regiones.
