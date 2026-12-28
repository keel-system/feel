# Corrida 2026-12-28 — `tienda` en Astro (N3, cuarta de las 8)

Relanza el diseño de la [tercera](2026-12-27-tienda-astro-2.md) para medir los arreglos de F42–F53, con las familias de las fuentes ya en
los frames guardados.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `6337c73` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `typecheck · lint · feel:check · test · build · accept · design:fidelity · js:budget OK` |
| `Aceptación` | `48 / 0` |
| `Fidelidad` | `Productos 0,714; portada, Ilustradores y Colecciones 0,872; modal 0,65; filtros abiertos 0,436 y 0,375 (mal medidos: F55, F56); tipografía de la cabecera 4/5 desviada` |
| `Excepciones` | `8 (1 diseño, 2 puerta, 5 agente)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `53 / 36 / 0; generados editados: ninguno` |
| `Clasificación` | `4 TODO · 7 diseño · 1 generador · 7 puerta · 4 agente` |
| `Huecos` | `F54–F61` |
| `Tokens` | `401 k / 55 M (13,84 USD a precio de lista)` |
| `Sandbox` | `medium, 129 min, 1,2 GB` |

**En escritorio sale bien; en móvil, no:** quedan defectos a 390 px con las ocho puertas en verde.

La clasificación es la del agente `feel-run-classifier`; F60 y F61 salieron de la prueba en el navegador.

## Lo que se probó en el navegador

| Qué | Tercera corrida | Esta |
|---|---|---|
| Submenús, buscador, importe, miniaturas, corazón, `+` y `−` | funcionan | funcionan |
| Cerrar un submenú con Escape o pulsando fuera | no se cerraba | se cierra; solo cabe uno abierto |
| Importe del carrito con $11.000 | se salía del botón | cabe |
| Carrito a 768 y 390 px | el nombre, sobre el color | bien |
| Fuentes | ninguna | Ubuntu, Roboto y Capriola; sustitutas para Blanch y Cantebriggia |
| Enlaces sin destino | parecían activos | se ven apagados (en el pie, poco; el cursor sigue siendo una mano) |
| Cabecera a 768 y 390 px | caía encima del contenido | no tapa nada, pero **a 390 px mide 360 px de alto** |
| Submenú de Ilustradores a 390 px | — (no probado) | **se sale 49 px por la izquierda** |
| Ficha de producto a 390 px | — (no probado) | **pegada a la derecha y con la × fuera del panel** |
| «Ver más» de la portada a 768 y 390 px | — (no probado) | **aplastado contra su texto y sobre los puntos** |
| Primer color de la ficha | elegido | elegido, pero **sin resaltar** hasta pulsar uno |

## Huecos

| # | Qué | Clase | Estado |
|---|---|---|---|
| F54 | `feel:check` rechaza las excepciones `font` y `disabled` que la guía y la puerta piden | generador | hecho: la lista de métricas va en el plan de la puerta |
| F55 | Un filtro que se despliega se mide sin su título aunque el frame lo dibuje (resto de F48) | puerta | hecho: lo deciden los textos del nodo; la altura, solo si faltan |
| F56 | Un desplegable se captura a medio abrir | puerta | hecho: espera a lo que se está animando |
| F57 | Un menú dentro de un `details` cerrado cuenta como ya abierto | puerta | hecho |
| F58 | Otra familia con el nombre de la del frame pasa en silencio; una excepción de fuente excusa a todas | puerta | hecho: compara el nombre del archivo, y la excepción tiene que nombrar la familia |
| F59 | A anchos estrechos solo se mide la página cerrada | puerta | hecho: con cada submenú y cada modal abiertos. Además, el código del layout recoloca el submenú que se sale |
| F60 | Un rótulo pegado al borde de su botón sale en verde | puerta | hecho |
| F61 | Un modal más estrecho que la pantalla queda pegado a la derecha en móvil | generador | hecho: la variante lo centra |

Además, sin número: `CHK-MODAL-TITLE` avisa de un modal sin título (el diálogo se llamaba «Product detail»); el revisor de diseño mira las
capturas de tablet y móvil; y el constructor pliega la cabecera en su menú en lugar de dejarla partirse en filas.

Siguen F31, F32 y F33.

**Comprobado sobre la app de esta corrida:** la puerta nueva falla por «Ver más», por la × de la ficha, por las dos fuentes sustituidas y
por el alto del filtro ANIME (462 px, 376 en el frame), que antes se medía sin título. El submenú ya no se sale. No mide el alto de la
cabecera ni el color sin resaltar: quedan para el revisor.

## Para arbitrar

- **Primer color:** el spec dice que el elegido se resalta y el frame no lo dibuja; el agente siguió al frame.
- **Cabecera en móvil:** no hay frame de móvil; el diseño no dice cómo se pliega.
- Las cinco excepciones de tipografía de la cabecera (30 px por 36, con la sustituta de Blanch): decisión del agente o hueco del diseño.
- La rúbrica no tiene clase para una decisión del agente que empeora la app.
- La puerta abre el modal con otro producto que el del frame.

## Redes

Las 17 redes en la nube sobre `e214ac0`, en verde. `tienda` recién generada pasa 48 de 48 en React, Angular y Astro.
