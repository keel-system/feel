# Plan: robustecer feel para SPA en React y Angular

**Objetivo:** que un diseño de varias páginas salga usable en React y en Angular, también en móvil, sin arreglos a mano.
**Mientras dure:** Astro y Expo no reciben funciones nuevas; solo se comprueba que nada los rompe.

## De dónde partimos
- Las redes de React, Angular y paridad pasan, y `tienda` recién generada pasa 48 de 48 en ambos.
- **Angular nunca ha tenido una corrida real con agente.** React solo con `offering`, de una página.
- 55 de 269 rasgos del DSL y 10 de 29 tipos de `TODO(feel)` no los ejerce ninguna app de prueba.
- Las corridas de `tienda` en Astro dejaron defectos a la vista con todas las puertas en verde.

## Incrementos
1. **P1. Cerrar los huecos de prueba.** Sondas nuevas para lo que usa una SPA: scroll infinito, tiempo real, subida múltiple, cambios optimistas, token en `localStorage`, avisos sin conexión. Lo que quede fuera, con su motivo.
   - Hecho: ningún rasgo sin sonda o sin motivo, y un test que falla si aparece otro.
2. **P2. Cerrar los huecos conocidos.** Etiquetas y enlaces que el diseño no dibuja (F32, F33), similitud injusta en listas finas (F31) y modal abierto con otro producto que el del frame.
   - Hecho: cada uno con su prueba, y React y Angular iguales en `parity-check`.
3. **P3. Móvil declarado.** El DSL dice cómo se pliega la cabecera; la puerta mide su alto y si lo elegido se ve marcado.
   - Hecho: la app de la cuarta corrida falla por ambas cosas, y la recién generada no.
4. **P4. Uso real de una SPA.** Pruebas de atrás/adelante, recarga en una ruta interna, doble envío, respuesta lenta o fuera de orden, sesión caducada a mitad, teclado y foco.
   - Hecho: pasan en los dos generadores; cada fallo se arregla en el generador, no en la app.
5. **P5. Corridas reales.** `tienda` en React y en Angular; se clasifican los fallos, se arreglan y se repite cada una como control.
   - Hecho: los dos controles sin huecos nuevos y probados en el navegador a 1280, 768 y 390 px.
6. **P6. Regenerar sin perder trabajo.** Cambiar el diseño de una app ya terminada y hacer `--refresh` en los dos.
   - Hecho: lo del agente se conserva y `EVOLUTION.md` nombra todo lo que hay que revisar.

**Orden:** P1 y P2 a la vez, luego P3 y P4, después P5 y P6. Solo P5 gasta tokens. Las redes de la nube se pasan al cerrar cada incremento.

## Decisiones tuyas
- **Corridas:** quedan 4 de 8, justo las de P5. Propongo dejar sin hacer la quinta de Astro; cada una costaría unos 14 USD, según las de Astro, y una autorización de Figma.
- **Cabecera en móvil y primer color marcado:** P3 da por bueno el sí a las dos, en la copia de `tienda`.
- **¿Otro diseño real?** `tienda` no tiene login ni formularios largos. Si tienes uno que sí, sustituiría a los controles o pediría ampliar el tope.

**Decidido el 2026-12-28:** el usuario aprueba el plan con las recomendaciones: las 4 corridas que quedan son las de P5, la cabecera se
pliega en móvil y el primer color se ve marcado.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| P1 — huecos de prueba | hecho; redes 20/21 (lote 20261228-1606), la que falló es F67 | Sonda `live-edge` (mesa de ayuda: carga sin fin, tiempo real, cambios al momento, token entre visitas, página de error, sin conexión, subida de varios archivos) y página `loose` en `contract-edge`. 243 de 269 rasgos con sonda y 26 exentos con su motivo; 26 de 29 tipos de TODO emitidos y 3 exentos. Lo exige `feel-react/test/coverage.test.js`. Huecos F62–F65 |
| P2 — huecos conocidos | hecho; redes 20/21 (lote 20261228-1643), la que falló es F68 | F31–F33 y F66 cerrados. `rowLink` abre un modal, `titleHidden`, `labelHidden`; similitud que tolera el desplazamiento de filas finas; el modal se mide con el registro que dibuja su frame |
| P3 — móvil declarado | hecho; redes 26/26 (lote 20261228-1735) | `collapse` y paneles (D21 de `PLAN-DSL-0.3.md`), métricas `height` (cabecera) y `chosen`. La app de la cuarta corrida falla por ambas; `tienda` recién generada, por ninguna, y pasa 49 de 49 en React y Angular |
| P4 — uso real de una SPA | hecho; redes 26/26 (lote 20261228-1844) | Casos nuevos en la aceptación de cada página (`web` en `gen/acceptance.js`): carga lenta, recarga con búsqueda y con sesión, atrás y adelante, respuestas fuera de orden, doble envío, Intro, sesión que caduca a mitad (se renueva o va al login), modal con el teclado y foco en el primer error. `store`: 137 de 137 en React y Angular, 133 de 133 en Astro. Huecos F69–F71. Fuera: llevar el foco al contenido al cambiar de página |
| P5 — corridas reales | hecho; redes 26/26 (lote 20261229-2035) | [React](docs/corridas/2026-12-28-tienda-react.md) (quinta de las 8, en local): 58/58 y dos defectos que las puertas no veían. Huecos F75–F83, hechos; redes 26/26 (lote 20261229-0017). [Angular](docs/corridas/2026-12-29-tienda-angular.md) (sexta, en local): 66/66 y tres defectos que las puertas no veían. Huecos F84–F91, hechos; redes 26/26 (lote 20261229-0935). [Control de React](docs/corridas/2026-12-29-tienda-react-control.md) (séptima, en local): 66/66 y tres defectos que las puertas no veían. Huecos F92–F99, hechos salvo F98; redes 26/26 (lotes 20261229-1431 y 20261229-1454, que repite F100). [Control de Angular](docs/corridas/2026-12-29-tienda-angular-control.md) (octava, en local): 66/66 y cinco defectos que las puertas no veían. Huecos F101–F109, hechos salvo F108; tras F89, F107, F109 y F110, redes 26/26 (lote 20261229-2132) y las 11 de Angular (lote 20261229-2155) |
| P6 — regenerar sin perder trabajo | hecho; redes 26/26 (lote 20261228-1844) | 22 cambios de diseño sobre `store` con sus archivos del agente tocados, en React y Angular: `--refresh --prune` los conserva todos, y `EVOLUTION.md` nombra cada archivo que deja de compilar. Huecos F72 y F73. `feel-react/test/evolution-names.test.js` |

## Huecos encontrados

| # | Qué | Dónde se vio | Arreglo |
|---|---|---|---|
| F62 | Con `errors.5xx: error` y nada más, la app no compilaba: parámetros sin leer en la política de errores | `live-edge`, React y Angular | `scaffold/errors.js` de los dos |
| F63 | La aceptación esperaba la primera fila del ejemplo, no la del orden por defecto | `live-edge` | `firstRow` en `gen/acceptance.js` |
| F64 | La aceptación buscaba la fila devuelta en una página de la que `5xx: error` ya había salido | `live-edge` | comprueba que la fila se va antes de salir |
| F65 | Una acción sin su id llamaba a `/items/{id}/touch` y el servidor de mocks la daba por buena: un TODO sin resolver pasaba en verde en React | `contract-edge` | el servidor no reconoce un parámetro sin rellenar |
| F66 | El modal se medía con otro producto que el que dibuja su frame | `tienda` | `drawnRow` en `gen/acceptance.js` |
| F67 | La paridad daba por distinto el mismo diálogo en otro sitio del árbol | `live-edge`, Astro | los diálogos se comparan aparte (`scripts/lib/parity.js`) |
| F68 | En una red, 13 casos de React fallaron solo esa vez. Causa probable, sin confirmar: dos partes recibieron el mismo puerto | `contract-edge`, red de Astro | un puerto dado no se repite (`scripts/lib/shards.js`) |
| F69 | Un doble clic en «Guardar» creaba dos registros: el botón se deshabilita cuando el segundo clic ya ha llegado | `store`, React y Angular | `once()` en `common/lib/once.ts`, en los cuatro generadores |
| F70 | Con cambios sin guardar, una sesión caducada no llevaba al login: preguntaba si salir | `store`, Angular | `sessionExpired` y `confirmLeave` |
| F71 | Un asistente no llevaba el foco al campo con error (React), o lo llevaba a otro (Angular, si el primero se comprueba en el servidor) | `store` | `form.trigger` en los dos |
| F74 | La paridad de Astro fallaba por un caso que en una app servida no existe (la carga, si la página ya llega con los datos) | redes de P4 | `acceptanceGap` en `scripts/lib/parity.js`: descuenta ese caso y ningún otro |
| F72 | Renombrar una página, una sección o un layout salía en `EVOLUTION.md` como «nuevo» y «borrado», con la orden de borrar el archivo donde seguía el trabajo del agente | `store`, 22 cambios de diseño | `renamed` en `gen/evolution.js`: se reconoce si solo hay un candidato, y se dice de dónde a dónde moverlo |
| F73 | El orden de las secciones, el título, el frame de Figma y los modales de una página salían como «cambió el spec», o no salían si además cambiaba una sección | ídem | `order` y `facets` en `gen/evolution.js` |
| F75 | La `description` de una sección, que es para quien compone, salía como texto de la pantalla | `tienda`, React | `gen/texts.js` ya no la emite; el visor la sigue enseñando |
| F76 | Un filtro `multiselect` se sembraba como un campo de texto | ídem | `filtersSlot` en los generadores: una lista con sus opciones; los valores viajan separados por comas |
| F77 | `item.meta` no admitía formato: el precio salía sin moneda | ídem | `{ field, format }` (D22 de `PLAN-DSL-0.3.md`) |
| F78 | Con la fuente sustituida y declarada, la puerta seguía exigiendo el tamaño del original | ídem | compara el ancho del texto |
| F79 | Un peso que dibuja el frame y nadie carga pasaba en verde | ídem | `fontWeights` en el plan; métrica `font` |
| F80 | Los textos fuera de toda sección con nodo no se medían (resto de F47) | ídem | `texts` de cada página en el plan |
| F81 | La aceptación no probaba los filtros de opciones ni el carrito que llena un formulario | ídem | `pickFilter` y los casos «añade lo elegido» y «quita la fila guardada» |
| F82 | «Quitar» fuera de la vista a 768 px, tras el desplazamiento de la tabla | ídem, navegador | `collisions` |
| F83 | El buscador se abría con 30 px y cortaba el importe del carrito | ídem, navegador | `menusOut` |
| F84 | Entre 1024 y 1100 px el carrito tapaba el buscador y «Sobre nosotros»: la puerta no medía nada entre 1280 y 768 | `tienda`, Angular, navegador | `widths` incluye 1024, y el ancho al que se despliega cada `collapse` (`folds`) |
| F85 | Un anillo de 1 px al 30 % pasaba por «elegido»: bastaba cualquier diferencia de estilo | ídem | `unmarked` fotografía la opción elegida y sin elegir: han de cambiar píxeles con contraste 3:1 |
| F86 | Los deshabilitados parecían activos: el revisor de diseño los pedía como en el frame, y la puerta no miraba enlaces, ni menús, ni los comparaba con sus vecinos | ídem | `liveLooking`, `menusOut` y las reglas de constructor y revisor |
| F87 | Una sección `custom` que solo declara `texts` salía sin lógica y sin decir que los tenía | ídem; también React | `hasLogic` en `gen/code/expressions.js` |
| F88 | Un deshabilitado del layout pedía una excepción por página | ídem | se mide en la primera página que usa ese layout |
| F89 | El enlace y el botón de su submenú se llaman igual, porque la aceptación lo exige | ídem; también React | se llama «Submenú de <entrada>» (`submenu` en la lógica, en el idioma de la app), y la aceptación lo busca así |
| F90 | Tres revisores cerraron todos los Node del equipo (`taskkill /IM node.exe`) | ídem, corrida local | `scripts/cloud-runs/lib/guard.js`, un hook que lo bloquea, y las reglas de los agentes |
| F91 | Iconos dibujados de memoria, imágenes retocadas y estados escritos a mano | las dos corridas | reglas de constructor y revisor de código |
| F92 | Una banda `absolute` tapaba otra sección al apilarse en estrecho, y la puerta descarta lo que está fuera del flujo | `tienda`, control de React, navegador | `sectionsOver`: solo cubre lo que ya cubre en la ventana más ancha; regla del constructor |
| F93 | Un icono recortado por la clase de la foto de su tarjeta: solo se ve al pasar el ratón | ídem | `stretched` mide las proporciones de cada imagen, se vea o no; regla del constructor |
| F94 | El buscador de la cabecera no se cerraba con nada; la regla estaba, y nada la comprobaba | ídem | métrica `closing` en `menusOut` |
| F95 | La puerta pedía quitar una excepción de fuente que ella misma usaba, y exigía repetirla en otra página | ídem | vale por el nombre de la familia, una vez para toda la app |
| F96 | Un texto cuyo elemento es el propio ancla no se medía (resto de F80) | ídem | `measure` se incluye a sí mismo |
| F97 | Una fuente sustituta más estrecha pasaba en verde (resto de F78) | ídem | `widthOff` en los dos sentidos, salvo si la caja de Figma es de ancho fijo |
| F98 | Nadie mide dónde está una imagen dentro de su región: logos a 66 px de su sitio | ídem | `images` compara cada foto y cada dibujo grande del frame con el de su tamaño más cercano: sitio, tamaño, recorte y giro. Otra foto (los datos de los mocks) no dice nada; un dibujo, sí. Señala las dos flores de `ecomerce` en React y la cabeza cortada en Angular; ninguna alarma en dos apps de `offering`. Pide volver a leer Figma en lo guardado antes; una imagen que falta solo consta en el informe |
| F99 | La cabecera se sembraba con «Cerrar sesión» en una app sin sesión | ídem | `hasSession` en `gen/code/layout.js`, en React, Angular y Astro |
| F100 | Una red falló 64 casos por azar: si los mocks recibían un puerto que empieza por 4317, el reparto lo reescribía (`localhost:338037`) | `store`, red de Angular | `movePorts` en `scripts/lib/shards.js`: una sola pasada |
| F101 | La puerta no veía el texto que cuelga de un host con `display: contents`: en Angular, el de todas las celdas. Un nombre 48 px fuera de la suya pasaba en verde | `tienda`, control de Angular, capturas | `boxed`: se pregunta por quien tiene caja |
| F102 | La cabecera se parte en dos filas con el primer producto: se medía con el carrito a cero (resto de F84) | ídem, navegador | `grown` mide la cabecera con cifras más largas; regla del constructor |
| F103 | Un botón de icono encogido a cero junto a uno ancho: el corazón de la ficha no existía a 390 px | ídem | `squeezed`, en la página y en sus modales; regla del constructor (`shrink-0`) |
| F104 | El buscador solo se cerraba con Escape (resto de F94) | ídem | `pressedOutside` |
| F105 | Un botón colocado en px sobre una foto sale cortado en estrecho | ídem, capturas | `clipped`: solo lo que no está ya cortado en la ventana más ancha |
| F106 | `closing` tomaba por menú flotante un grupo que se despliega en su sitio, por la casilla `absolute` de dentro; y el revisor no abría 1024 px | ídem, transcripción | `menusOut` mira de quién cuelga; `overflow-1024.png` en los dos revisores |
| F107 | En Angular cada prueba recompila la app: unos 35 min de la corrida | ídem | `accept/serve.mjs` compila solo si cambió algo de lo que sale la app: con `tienda` recién generada, 13 s por orden en vez de 22 |
| F108 | La similitud de una sección de una línea (la miga) pide ajustar píxeles con posición y tipografía ya bien; y la excepción de una fuente puede contar algo que ya no es cierto | ídem | **abierto** |
| F109 | Lo deshabilitado al 80 % de la tinta pasa la puerta, y la regla pide la mitad | ídem | decidido por el usuario: la mitad. `strength` compara su tinta deshabilitado y habilitado (admite hasta el 60 %) |
| F110 | Angular no generaba la app si la descripción de una acción o sección a medida llevaba acentos graves | `tienda`, al declarar el carrusel | `quietComments` en `render.js`: la prosa va en comentarios de la plantilla |
| F111 | Las `notes` de una sección que no es `custom` no llegaban a la vista: la talla no se guardaba y las miniaturas no hacían nada, en verde | `tienda`, [novena corrida](docs/corridas/2026-12-30-tienda-angular-2.md), navegador | `notesTodo`: quedan sobre la vista como `TODO(feel)`, en React, Angular y Astro; regla del constructor y del revisor |
| F112 | `feel:catalog` no escribía los `defaults` ni avisaba si no cuadraban | ídem | salen de los `defaultVariants`, y `feel:check` los compara |
| F113 | Lo que se guarda de la opción elegida (la etiqueta de la talla) no se puede declarar, y la aceptación solo mira que el carrito no esté vacío | ídem | decidido por el usuario: `options.set` (D22 de `PLAN-DSL-0.3.md`). La aceptación busca en la lista lo elegido (nombre, color y talla), también en un modal con dirección propia |
| F114 | La X de una ventana queda sobre la foto al apilarse en estrecho | ídem | `overlaid`: solo lo que no está ya encima en la ventana más ancha; redes 26/26 (lote 20261230-0246) |
| F115 | Un texto dibujado con el peso 400 en vez de 500 pasa la puerta | ídem | decidido por el usuario: `weight` baja de 100 a 50. En las cinco apps locales señala cinco textos distintos, todos 500 dibujados en 400, y ninguno de más; en cuatro apps de otros tres diseños (`offering` en React y Angular, `ecomerce`, `data-client`), solo uno nuevo, un 700 dibujado en 600. Redes 26/26 (lote 20261230-0453) |
| F116 | Dos constructores a la vez chocan en el puerto 4318 | ídem | **abierto**: la skill lo prohíbe y nada lo impide |
| F117 | Un diseño con desplegables obligatorios sin opciones (`options: []`) pasaba `--ready`, y su formulario no se podía enviar | `data-client`, generada sin agente | `OBL-FIELD-OPTIONS`: no está listo, y dice en qué campos |
| F118 | Con cambios sin enviar, abrir un modal con ruta de la misma página pregunta si se quiere salir (React y Expo; Angular, si la página pide sesión) | `offering`, [corrida en React](docs/corridas/2026-12-30-offering-react.md), navegador | `pageAddresses` (núcleo) y `keepsPage` (Angular): no es salir de la página. Lo prueba la aceptación |
| F119 | Cambiar de pestaña borra lo escrito en su formulario, sin avisar (los cuatro generadores) | ídem | `keep`: una pestaña con formulario sigue montada. Lo prueba la aceptación (sonda `live-edge`) |
| F120 | Los importes salen «30.500$» donde el diseño dibuja «$30.500», en verde | ídem | `amountOff` en la puerta de fidelidad; `CHK-I18N-REGION` avisa de `es` con `COP`, y `/feel-design` pregunta el país. Con F118 y F119, redes 26/26 (lote 20261230-0703) |
| F121 | Una sección cuyo nodo de Figma contiene el de otra se compara con las dos, y obliga a exceptuarla | ídem | `holds` en el plan: la puerta compara el panel entero. En la app de esa corrida, sin excepciones, el formulario pasa de 734 a 936 px (los del frame) y de 0,464 a 0,983 |
| F122 | El máximo de un `multiselect` (`validation.max`) no llega a la vista: el agente lo escribe a mano | ídem | `min` y `max` van en el campo que recibe la vista |
| F123 | Los tests generados de React no desmontan la página: sigue viva en el siguiente, y puede fallar al cerrar («window is not defined») | red `react-check forms-edge`, lote 20261230-0754 (las otras 25, OK) | `cleanup` tras cada test y un turno de espera antes de cerrar, en `src/test/setup.ts` |
| F124 | En un modal cuyo nodo es la pantalla entera, los 40 textos guardados son los de la página de detrás; y un `sr-only` dentro de un texto impide emparejarlo: pasa sin medir | [offering en Angular](docs/corridas/2026-12-30-offering-angular.md) | Hasta 300 textos por nodo, lo que solo oye un lector de pantalla no cuenta, y la puerta dice qué modal queda sin tipografía. Hay que volver a leer Figma para tener los que faltan |
| F125 | No se mide dónde cae cada texto ni su salto de línea | ídem | Métrica `spacing`: el borde al que se alinea cada texto, el hueco con el de encima y su salto de línea, con 10 px de margen. En las dos apps de `offering`, el ruido llega a 9 px y los defectos empiezan en 11; en dos de `tienda` no da falsas alarmas |
| F126 | Un `fidelity.json` guardado antes de F42 no trae fuentes, y la puerta no las exige sin decirlo | ídem | `build` avisa de lo que falta en lo guardado |
| F127 | Un tramo de una o dos letras de otro tamaño en el frame obliga a exceptuar el texto si la app lo parte en elementos | ídem | No se exigen los tramos de una o dos letras (con lo leído desde ahora) |
| F128 | Las líneas y los bordes finos no se miden | ídem | Métrica `lines`: color y grosor de cada separador que la app dibuja cerca del suyo. Uno que falta no falla (puede ir dentro de una imagen). La posición de las imágenes (F98) sigue abierta |
| F129 | Nada comprueba que la página enlace a un modal con ruta que no abre ninguna acción | ídem | Regla `links` de `feel:check -- --complete`; antes, solo avisa |
| F130 | `format: currency` escribe «$ 30.500» en `es-CO` y el diseño «$30.500»: el agente rehace el formato y el texto no se emparejaba | ídem | La puerta los empareja. El formato del generador es el del idioma (`Intl`) y se queda; el constructor sabe que no tiene que rehacerlo |
| F131 | Cada arreglo repite la fidelidad del módulo entero | ídem | El constructor itera solo con la pantalla que falla y pasa el módulo una vez al final |
| F132 | Un texto con dos palabras pegadas no se empareja con el del frame y pasa sin medir | [offering en Angular, control](docs/corridas/2026-12-30-offering-angular-control.md) | La puerta lo dice («without a space»); medida en cuatro apps, sin falsas alarmas |
| F133 | Nadie compara el color de los iconos: el regalo del aviso activado sale azul y no verde | ídem | Métrica `icons`: el color de cada icono de hasta 64 px, leído en las dos imágenes, con margen 0,2. En las tres apps de `offering`, lo correcto llega a 0,18 y los defectos empiezan en 0,27: el regalo azul y tres iconos sin atenuar en la primera de Angular. Un icono que falta no falla. Pide volver a leer Figma (`build` lo avisa) |
| F134 | Los desvíos verticales de menos de 10 px se acumulan, y el primer texto no tiene otro encima con que medirse | ídem | `spacing` suma los desvíos de una misma columna y falla si pasan del doble del margen de un hueco (20 px). Señala las filas a 24 px en vez de 16 de una copia de `data-client` y, en siete apps, solo un filtro de `tienda` con las filas más sueltas que en Figma. El primer texto de cada columna se mide desde el borde o el centro de su sección que le quede más cerca, con el mismo margen de 20 px: en siete apps todos quedan a 7 px o menos, salvo cuatro del pie de `ecomerce` en React, a 56 |
| F135 | De un separador no se juzga la posición ni la longitud | ídem | **abierto** |
| F136 | Una casilla deshabilitada dentro de una tarjeta atenuada se atenúa dos veces y casi no se ve | ídem | La métrica `disabled` rechaza un control atenuado dos veces que queda por debajo del 30 %, también en los estados y los modales. En `offering`, las casillas al 10 % (20 % × 50 %) de React y del control de Angular |
| F137 | No se miden el fondo tras un drawer, las esquinas ni las sombras | ídem | **abierto** |
| F138 | Un icono dibujado con una fuente de iconos (Font Awesome) contaba como texto: la puerta exigía cargar esa fuente y no medía el icono | `ecomerce`, al leer sus frames, antes de su corrida | Un texto de solo caracteres de uso privado es un icono: se mide con `icons` y su familia no se pide |
| F139 | Dos secciones con un filtro que se llama igual comparten el search param: filtrar una filtra la otra | [`ecomerce` en React](docs/corridas/2026-12-30-ecomerce-react.md), navegador | `filterKey`: cada una el suyo (`newArrivalsCategory`), salvo que el diseño use el nombre como `param`, `query.<x>` o en un enlace. La aceptación comprueba que la otra no cambia |
| F140 | La vista no sabe si un envío fue bien: no puede vaciar el formulario, como piden las `notes` | ídem | `submit` devuelve si se envió; `form.clear()` en Angular. Probado en el navegador en React y Angular. Desde D24 se declara con `on.success.reset` |
| F141 | Un filtro `radio` se siembra como caja de texto y la aceptación no lo prueba | ídem | se siembra como desplegable, con sus opciones, y entra en la aceptación |
| F142 | La puerta toma por icono el elemento que lo contiene y da por habilitado un icono deshabilitado | ídem | cuenta el de más adentro |
| F143 | El nodo de un hero que empieza arriba de la página incluye la cabecera y la puerta le exige esa altura | ídem | `holdsRegions`: se compara con los dos juntos. Sin el margen negativo del agente, el hero pasa |
| F144 | El contenido pegado al borde de la ventana (1280 px, columna de 1320) pasa en verde | ídem, navegador | la puerta rechaza el texto a menos de 4 px del borde si el frame no lo dibuja así. Señala las seis piezas de esta app; ninguna falsa alarma en dos de `offering` y dos de `tienda` |
| F145 | Una entrada del menú queda escondida en un contenedor con scroll, sin ninguna señal (1024 px) | ídem | la puerta (`outOfSight`) pide que se vea todo o una señal de que hay más (una entrada cortada, un degradado o flechas). En esta app señala también 390 px. Queda sin medir un logo suelto en una fila |
| F146 | Nadie mide las flechas de un carrusel sin nada que mover ni las del teclado en unas pestañas hechas a mano | ídem, navegador | la puerta pulsa las flechas (`idleArrows`) y recorre las pestañas con el teclado (`stuckTabs`, métrica `keyboard`). Las tres medidas, sin falsas alarmas en dos apps de `offering` y dos de `tienda` |
| F147 | El orquestador espera a los constructores con `sleep` fijos: unos 7 minutos perdidos | ídem | `Waiting` en las instrucciones de React, Angular, Astro y Expo: cierra el turno y el aviso lo despierta. Eran seis `sleep`, 1.850 s; las otras diez corridas locales casi no los usan. Confirmado en [`ecomerce` en Angular](docs/corridas/2026-12-30-ecomerce-angular.md): ninguno |
| F148 | Las pestañas que siembra React (y Astro) se quedan en la segunda al recorrerlas con las flechas: el foco no se mueve | al preparar F146 | el foco va con la elección, y la aceptación recorre las pestañas con el teclado. Angular ya lo hacía bien |
| F149 | En Astro, una pestaña con dirección propia abre otro documento: la flecha cambia de pestaña, pero el foco se pierde y hay que volver a él con el tabulador | red de paridad de `store` | **abierto**: es de servir página a página; las pestañas sin ruta van bien |
| F150 | Nadie mide el espacio entre una sección y la de encima: faltan 100 px bajo «Best Sellers», en verde | [`ecomerce` en Angular](docs/corridas/2026-12-30-ecomerce-angular.md), navegador | métrica `spacing` entre anclas seguidas: falla si cambian a la vez el hueco y la distancia entre comienzos (una sección que lleva el hueco como relleno propio pasa) |
| F151 | El icono de un control deshabilitado, si es un archivo, sigue a plena tinta: la puerta solo mira la letra | ídem | `liveLooking` lee los píxeles del icono. Señala los siete |
| F152 | Un enlace sin destino escrito como `span aria-disabled` parece activo, y el revisor de diseño pidió ese color | ídem | cuenta cualquier `aria-disabled`, comparado con la letra más fuerte de su pieza; el revisor ya no puede pedir el color del frame. Señala los quince |
| F153 | El nodo de la cabecera incluye el menú, que es otra región sin nodo: la puerta compara el nodo entero con una sola y obliga a una excepción (0,352) | ídem | `holdsRegions` también en regiones, si el nodo dibuja todas las etiquetas de la otra; y el relleno no cuenta. Pasa con 0,768 |
| F154 | La aceptación no reconoce un filtro dibujado como pestañas (`role="tab"`) | ídem | `pickFilter` lo admite |
| F155 | El nodo del formulario dibuja también «Volver», otra sección sin nodo: la puerta compara recortes distintos y obliga a dos excepciones (0,58) | [`data-client` en React](docs/corridas/2026-12-31-data-client-react.md) | `drawnInside`: si un texto del nodo que nadie empareja lo muestra una sección sin nodo, se comparan juntas. Pasa con 0,947 y sobran las dos |
| F156 | Las `notes` piden el envío desactivado hasta completar lo obligatorio, y la aceptación lo pulsa con el formulario vacío: el agente lo deja solo en gris | ídem | «no se envía sin…» da por bueno un envío desactivado; el constructor sabe que lo que parece desactivado tiene que estarlo, y la puerta lo exige (`deadLooking`: letra que apenas se distingue de un relleno gris). Señala «Continuar»; ninguna falsa alarma en otras siete apps |
| F157 | `reset` se genera con `form.watch`, que el lint avisa que React Compiler no optimiza | ídem | `form.subscribe` |
| F158 | Un diseño en español que no declara `i18n` saca en inglés los textos de la herramienta («Required», «Close»), y nadie avisa | ídem, navegador | aviso `CHK-I18N-DEFAULT` |
| F159 | Un modal de `content` pone sus acciones encima del texto | ídem, navegador | sin título ni descripción, van debajo (React, Astro, Angular y Expo) |
| F160 | La posición de un texto con un icono delante se mide desde el icono: falsa alarma al arreglar F155 | ídem | cuentan solo las letras |
| F161 | Con el formulario relleno, una etiqueta flotante larga parte en dos líneas y cae sobre el valor: el frame lo dibuja vacío y nadie mira ese estado | [`data-client` en Angular](docs/corridas/2026-12-31-data-client-angular.md), navegador | métrica `filled`: rellena los campos y los mira a cada ancho. Señala «Cupo disponible» en las dos apps |
| F162 | Un diseño que declara `theme.dark` sin dibujarlo: en modo oscuro los logos desaparecen, en verde | ídem | métrica `dark`: lo que se ve en claro se ve en oscuro. Señala los logos de las dos apps y las marcas de `ecomerce` en React. No juzga lo que sigue viéndose, pero feo |
| F163 | Lo obligatorio no se dice a un lector de pantalla: el asterisco va con `aria-hidden` | ídem | `aria-required` en todos los controles, también grupos de opciones, buscador y archivos (React, Astro y Angular). **Abierto:** Expo, donde React Native no tiene ese atributo |
| F164 | `feel:catalog` escribe `[]` si los valores de un eje están en una constante, y `feel:check` lo da por bueno | ídem | lee la constante del mismo archivo (React, Astro, Angular y Expo) |
| F165 | La puerta pasa en verde sin ninguno de los diez iconos del frame | ídem | falla si el frame dibuja tres o más y no hay ninguno. Que falte uno sigue solo en el informe |
| F166 | Restos de F155: la flecha de «Volver» no se compara, y con el formulario demasiado alto la puerta no une las dos secciones y culpa al sitio | ídem | iconos e imágenes se buscan en las dos; si un texto del nodo está en la otra, se miden siempre juntas |
| F167 | Las opciones de un desplegable cerrado cuentan como textos a la vista | ídem | solo cuenta la elegida |
| F168 | «No se envía sin X» se prueba con todo vacío: con el envío desactivado, no dice nada de X | ídem | rellena lo demás antes, salvo si otro campo depende de X |
| F169 | La puerta exige que la fuente esté cargada, no que cada texto use la suya: un texto en Open Sans donde el frame pide Roboto pasa en verde | [segunda de `ecomerce` en React](docs/corridas/2026-12-31-ecomerce-react.md), navegador | `typography` compara la familia de cada texto. Señala el banner de Zara y, en la de Angular, «See Collection» |
| F170 | Restos de F162: la pasada oscura no espera a las imágenes `lazy`, ni juzga un adorno colocado encima o de tinta traslúcida | ídem | las carga antes; un adorno sin otra imagen debajo tiene la sección detrás. Señala las flores del hero en las tres apps |
| F171 | El texto de ejemplo de un campo vacío no se mide | ídem | se mide como un texto más: fuente, tamaño, color y sitio. Señala «Email Address…» en las tres apps |
| F172 | Un párrafo que acaba donde empieza la columna de al lado pasa: no se pisan | ídem, a 1280 px | `overflow` pide hueco entre un párrafo y el texto de al lado |
| F173 | Un botón deshabilitado de la librería deja su letra al 20 %: contraste 1,4, casi ilegible, y la regla (F109) pide la mitad | ídem | decidido por el usuario: la mitad, también en `@feel-system/ui`, en todos los controles y en los iconos que son un archivo. Quedan como estaban el calendario y los textos de ejemplo |
| F174 | Con espacio entre párrafos, Figma da un interlineado menor que el dibujado: la puerta cuenta mal las líneas y no mide ese texto | ídem | se guarda el paso de línea a línea (`pitch`) si cada línea es un párrafo. Señala el hero en las dos primeras `ecomerce`: 56 px donde el frame dibuja 64 |
| F175 | Un adorno cruza un botón en estrecho; el icono de un botón deshabilitado sigue a plena tinta en oscuro; el color de fondo de una región no se compara | ídem | el revisor abre también las capturas a 1280 px y en oscuro, y dice cuáles abrió; la librería atenúa el icono; métrica `background`: el color que llena la sección. **Abierto:** el adorno que cruza un botón |

**Avisos nuevos de `feel validate`:** `CHK-PATH-PARAM` (una ruta pide un parámetro que nadie da) y `CHK-DATA-SOURCE` (una sección de datos sin
lectura). Antes pasaban `--ready` en silencio y le llegaban al agente como `TODO(feel)`.
