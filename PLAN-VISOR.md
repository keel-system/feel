# Plan para robustecer el visor (`feel preview` y `plan` de cada generador)

## Qué evalué

Ejecuté `feel-angular plan specs/offering --figma` sobre una copia del diseño de `offering` y abrí las tres vistas (mapa, proyecto, página) en un navegador. Tarda 9 s y no da errores.

## Qué hace bien

- Pinta el frame de Figma de la página con cada layout, sección y acción recuadrada encima, y avisa de lo que el prototipo enlaza y el spec no declara.
- La vista «Proyecto» enseña carpetas, dueño de cada archivo, lo que queda por resolver y el orden de trabajo del agente, calculado con los mismos archivos que escribe `build`.
- Avisa cuando el plan es anterior a los últimos cambios del diseño.

## Dónde se queda corto

- **Solo se ve un frame por página.** En `offering` leyó 1 frame; los 3 modales, los anchos 834 y 393, los 3 estados dibujados y las secciones de pestañas salen como texto o enlace. `build` ya descarga esos renders, pero el visor no los usa.
- **Dice qué archivos habrá, no qué se va a comprobar.** No enseña qué piezas medirá la puerta de fidelidad y a qué ancho, ni qué casos de aceptación saldrán del spec.
- **No anticipa los desajustes que costaron tokens en `offering`:** el ejemplo del contrato con 3 grupos frente a 7 en el frame, importes de ejemplo distintos de los dibujados, una pestaña sin dibujar.
- **No separa lo que sale terminado de lo que dibuja el agente.** «3 por resolver» no dice cuánto trabajo es.
- **`feel-expo plan` no existe.**
- **Etiquetas que se pisan:** seis rótulos «checkbox → frame… solo en Figma» superpuestos sobre el frame.

## Incrementos

- **V1 — Todos los frames a la vista.** Con `--figma`, cada modal, ancho, estado dibujado, sección de pestaña y diálogo de «salir con cambios» se pinta con su render y sus recuadros, reutilizando la caché de la puerta. Hecho: en `offering` se ven todos los renders que hoy descarga `build`.
- **V2 — Qué se medirá.** Una tarjeta por página con la cobertura de la puerta: cada pieza, a qué anchos tiene frame y cuáles quedan solo con parecido global o sin medir. Sale del mismo plan que emite la puerta. Hecho: coincide con `design-fidelity.gen.json`.
- **V3 — Qué se comprobará.** La lista de casos de aceptación que el spec genera por página, y lo que no llega a tener caso (un `unsaved` sin salida, una acción pendiente). Hecho: coincide con los `*.accept.gen.ts`.
- **V4 — Datos frente a diseño.** Con `--figma`, comparar los ejemplos del contrato con los textos del frame de cada sección: número de filas o grupos e importes que el frame dibuja y el ejemplo no trae. Hecho: en `offering` avisa de los 3 grupos frente a 7 y de los importes.
- **V5 — Trabajo del agente.** Por unidad: secciones que salen terminadas, las `custom` que hay que dibujar, modales y anchos que revisar. Hecho: el recuento coincide con lo que la corrida real tuvo que construir.
- **V6 — `feel-expo plan`** con el mismo contrato que React y Angular.
- **V7 — Legibilidad.** Agrupar rótulos repetidos y evitar que se pisen; avisos de validación junto a la pieza a la que se refieren.

## Orden y verificación

- Orden: V1, V2, V4, V5, V3, V6, V7. V1 y V2 primero porque son lo que evita una generación defectuosa.
- Cada incremento lleva tests en `feel-core` y mantiene el invariante «el visor no calla nada y no inventa nada».
- Una prueba nueva abre el visor de `store` y de una sonda en Chromium y comprueba que no hay errores ni rótulos fuera de su frame; entra en las redes de la nube.
- Al cerrar, repetir sobre `offering` y comparar lo que el visor anticipa con lo que pasó en las dos corridas reales.

## Decisiones

- **`feel preview --figma` descarga todos los renders.** El usuario pidió empezar sin contestar a esta pregunta y dijo que `--figma` es fundamental para el visor: se piden todos en la misma lectura (con caché: solo la primera vez tarda más).
- **V5 se queda en recuentos.** Dos corridas medidas (80 y 89 min) no dan para estimar minutos.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| V1 — todos los frames a la vista | hecho (2026-12-25) | `lib/preview-frames.js`: cada modal, ancho, sección de pestaña que no es la primera, estado dibujado y diálogo de «salir con cambios» se pide a Figma y se pinta en miniatura con sus piezas recuadradas, su enlace a tamaño real y lo que impide medirlo (un modal que cita la pantalla entera, un nodo que no llegó). En `offering`, de 1 frame a 13; a la vista quedó que los drawers de 834 px también citan la pantalla entera |
| V2 — qué se medirá | hecho (2026-12-25) | `gen/checks.js` (`checksPlan`): del plan que emite la puerta sale, por página, a qué anchos tiene frame y qué piezas (regiones, secciones, modales, estados) se miden en cada uno. El plan de React y de Angular lo llevan en `checks` y la página lo enseña en «Qué se comprobará», con aviso del ancho que solo compara el parecido global. Con `--figma`, `plan` baja los renders de la puerta para decirlo de verdad. En `offering` coincide con las 16 pruebas de la puerta |
| V3 — qué se comprobará | hecho (2026-12-25) | En la misma tarjeta, los casos de aceptación de la página, leídos de los `*.accept.gen.ts` que escribiría `build` (11 en `offering`). También dice lo declarado que se queda sin caso, con su motivo (`gaps` de `acceptancePlan`, en `checks.uncovered`): una acción `custom`, con roles o que depende de una condición, una acción de fila sin filas de ejemplo, un `unsaved` sin salida o en un modal, un formulario que la prueba no sabe rellenar, los formularios y acciones de las pestañas que no son la primera, un modal que ninguna acción abre y las acciones dentro de un modal. En `offering`, 5 |
| V4 — datos frente a diseño | hecho (2026-12-25) | `CHK-FIGMA-DATA` (`lib/figma-data.js`, con `--figma`): por cada sección con lectura y nodo (o modal cuyas secciones no citan el suyo), los textos del frame frente a los del spec y los del ejemplo del contrato. Avisa si ningún dato del ejemplo está en el frame o si el frame dibuja textos que no vienen de ninguno de los dos. En `offering` avisa de las asistencias de viaje que el ejemplo no trae. Compara además los importes registro a registro: el resumen de cada nodo guarda dónde está cada texto en su árbol (`paths`), cada registro se sitúa por su nombre y sus importes son los de su contenedor; un campo que lee sus opciones con parámetros fijos se compara con el ejemplo que le responde, solo si el frame dibuja una opción elegida. Por valor, no por cifras («$30,50» no es 3050). En `offering` encontró que el frame de escritorio dibuja «$0» de prima en «Muerte por cualquier causa» y los de tablet y móvil «$30.500» |
| V5 — trabajo del agente | hecho (2026-12-25) | Tarjeta «Trabajo del agente» en la vista Proyecto, por unidad: secciones que salen resueltas, las `custom` que hay que dibujar, frames a comparar, lo marcado por resolver y vistas sembradas. Recuentos, no minutos |
| V6 — `feel-expo plan` | hecho (2026-12-25) | `feel-expo plan <app> [--figma] [--open]` con el mismo contrato de plan: archivos y dueños, sitio de cada página, unidades del agente, por resolver y casos de aceptación (sin puerta de fidelidad: el móvil no se compara con el frame). El visor lo sugiere junto a los otros dos. La evaluación decía que el visor sugería mal el comando: no era cierto, `plan <app>` y `plan specs/<app>` valen los dos |
| V7 — legibilidad | hecho (2026-12-25) | Un enlace del prototipo repetido (seis casillas iguales) lleva su rótulo una vez. `scripts/viewer-check.cjs` abre el visor en Chromium (sin errores de script, vistas con contenido, imágenes cargadas, rótulos que no se pisan) y `react-check` lo ejecuta, así que entra en las redes. Cada hallazgo va junto a su pieza (`lib/preview-issues.js`: la sección o el modal sale de la ruta con la que empieza el mensaje, por id o por posición): marca «⚠ n» en su rótulo del lienzo, lista bajo ella en la jerarquía y, en la lista de la página, la pieza a la que señala |
| V8 — los nombres del código | hecho (2026-12-26) | El visor rotulaba módulos y páginas con su título («Productos») cuando el proyecto los llama `catalog` y `product-list`. Ahora toda pieza va por su nombre del código y el título, detrás y entre comillas (`named`, `lib/preview-html.js`). El plan añade la carpeta de cada módulo (`modules`) y, en Angular, el componente de cada sección; el de Expo, que los dejaba vacíos, lleva ya layouts, estado y el archivo de ruta de cada página, y las mismas unidades que reparte su skill. El recuento de «Trabajo del agente» entiende los módulos partidos en tandas. Lo vigilan los `plan.test.js` de los tres generadores |
