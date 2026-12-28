# Corrida 2026-12-27 — `tienda` en Astro (N3, tercera de las 8)

Relanza el diseño de la [segunda](2026-12-27-tienda-astro.md) para medir los arreglos de F35–F41 y D20. La copia del diseño lleva
los submenús, el buscador y el importe declarados, el primer color elegido y los enlaces sin destino deshabilitados.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `d0d97c7` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `typecheck · lint · feel:check · test · build · accept · design:fidelity · js:budget OK` |
| `Aceptación` | `48 / 0` |
| `Fidelidad` | `Productos 0,558; portada 0,699; Ilustradores y Colecciones 0,796; modal 0,637; filtros abiertos 0,439 y 0,522; tipografía de la cabecera 0/5 (falsa: F45)` |
| `Excepciones` | `8 (1 generador, 3 puerta, 4 agente)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `48 / 31 / 0; generados editados: ninguno` |
| `Clasificación` | `4 TODO · 6 diseño · 3 generador · 9 puerta · 5 agente` |
| `Huecos` | `F42–F53` |
| `Tokens` | `337 k / 50 M (13,68 USD a precio de lista)` |
| `Sandbox` | `medium, 143 min, 1,0 GB` |

**No sale limpia:** la cabecera se rompe en tablet y móvil con las ocho puertas en verde. La comparación entre generadores espera.

La clasificación es la del agente `feel-run-classifier`; F51, F52 y F53 salieron después, de la prueba en el navegador.

## Lo que se probó en el navegador

| Qué | Segunda corrida | Esta |
|---|---|---|
| Submenú de Productos | tapaba su enlace | funciona; el enlace se puede pulsar con él abierto |
| Submenús de Ilustradores y Colecciones | sin hacer | funcionan, con los datos de la API |
| Cerrar un submenú con Escape o pulsando fuera | — (no probado) | **no se cierra**; caben dos abiertos |
| Buscador | hecho a mano | generado; lleva a Productos con `q` |
| Importe del carrito | hecho a mano | generado; **con $11.000 el icono se sale del botón** |
| Miniaturas de la ficha | faltaban | funcionan |
| Primer color y corazón | corazón | los dos |
| Añadir dos veces la misma variante | se quedaba en 1 | suma 2; `+` y `−` funcionan |
| Carrito con una línea a 768 y 390 px | desbordaba | no desborda, pero **el nombre se pinta sobre el color** |
| Cabecera a 768 y 390 px | — (la resolvía bien) | **se parte en filas y cae encima del contenido** |
| Enlaces sin destino | activos y sin efecto | deshabilitados, pero **en la cabecera y el pie parecen activos** |
| Aviso de «Producto agregado» | — (no probado) | **vuelve a contar sus 4 s en cada página** |

La fidelidad de Productos baja otra vez (0,873 → 0,714 → 0,558): las dos primeras corridas cargaron Ubuntu y esta, no (F42).

## Huecos

| # | Qué | Clase | Estado |
|---|---|---|---|
| F42 | Las fuentes del diseño quedan sin cargar: la guía se contradecía (el `@import` se admitía y se prohibía) y no decía de dónde salen los archivos | generador | hecho: la guía dice cómo bajarlas; la puerta exige `font`, las familias del frame de cada página (la copia de `tienda` se volvió a leer de Figma para tenerlas: Ubuntu, Roboto, Blanch, Cantebriggia y Capriola) |
| F43 | El `default` de un filtro no llega al hook ni a la petición | generador | hecho: lo aplican los dos, y la precarga |
| F44 | La cabecera sembrada repite como navegación los enlaces que ya declara | generador | hecho: no la lleva si sus acciones llegan a todas las entradas |
| F45 | La puerta no ve el `size-adjust` de un `@font-face`: lo declarado a 36 px se dibuja a 19 | puerta | hecho |
| F46 | A anchos estrechos no se ven los solapes ni lo que se sale de su caja | puerta | hecho: texto sobre texto, y contenido fuera de su región, sección o botón |
| F47 | Un texto del frame que no se empareja se descarta en silencio | puerta | hecho: el informe lo lista (`unmatched`); no hace fallar |
| F48 | El paso `open` no pulsa un `summary`, y un `details` en su sitio se mide siempre sin su botón | puerta | hecho |
| F49 | Una excepción que ya no excusa nada no se avisa | puerta | hecho: aviso al final de `design:fidelity` |
| F50 | `design:screens` captura el carrito vacío | puerta | hecho: con la misma fila que la medida de desborde |
| F51 | Un submenú abierto no se cierra con Escape ni al pulsar fuera | generador | hecho: lo cierra el código del layout; la aceptación prueba Escape |
| F52 | Un control `disabled` con aspecto de activo sale en verde | puerta | hecho: se compara con su aspecto activado; el color del frame ya no se le exige |
| F53 | Un aviso que pasa de página empieza a contar de nuevo | generador (Astro) | hecho: conserva el tiempo que le quedaba |

Siguen F31, F32 y F33.

**Comprobado sobre la app de esta corrida:** con la puerta nueva fallan sus seis páginas, y por lo que se vio a mano.

## Para el diseño de `tienda`

- Facebook, WhatsApp y TikTok siguen sin URL y sin `disabled: true`.
- Faltan cuatro diapositivas del carrusel; la imagen de la primera ya trae los puntos dibujados y salen dos veces.
- El copyright del pie y el texto alternativo de los pagos solo están en prosa: una región no admite `texts`.
- El carrito no tiene frame, solo un boceto.

## Para arbitrar

- La rúbrica no tiene clase para una decisión del agente que empeora la app (la cabecera, la negrita del modal).
- La puerta abre el modal con el primer producto y el frame dibuja otro («Polera Sukuna»): baja la similitud.

## Redes

17 redes en la nube sobre `13b5bbe`: 16 en verde. `parity-check --app shell-edge` de Angular falló en las tres pruebas de
`public/not-found` del lado de React, que en el mismo lote pasaban en `react-check` y en la paridad de Astro; repetidas las tres redes,
pasan. Se anota como intermitente, sin causa encontrada.
