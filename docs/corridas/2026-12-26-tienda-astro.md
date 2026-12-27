# Corrida 2026-12-26 — `tienda` en Astro (N3, primera de las 8)

Es la primera corrida de `/feel-generate-astro` y la primera en la nube con el MCP de Figma autorizado por el usuario.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `44371ec` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `typecheck · lint · feel:check · test · build OK` en el sandbox; `accept · design:fidelity · js:budget OK` repetidas en local (ver «El juez») |
| `Aceptación` | `41 / 0` |
| `Fidelidad` | `páginas de 0,873 a 0,913; modal 0,859; filtros abiertos 0,345 y 0,411 con excepción; tipografía de la cabecera 4/5` |
| `Excepciones` | `8 (7 diseño, 1 puerta)` |
| `TODO(feel) que quedan` | `3 custom-action, 3 other` |
| `Huella` | `54 / 30 / 0; generados editados: ninguno` |
| `Clasificación` | `2 TODO · 9 diseño · 6 generador · 5 puerta · 1 agente` |
| `Huecos` | `F23–F33` |
| `Tokens` | `378 k / 42 M (12,16 USD a precio de lista)` |
| `Sandbox` | `medium, 100 min, 1,1 GB` |

JavaScript por página: de 94 a 140 kB gz, con un límite de 175.

## El juez

`accept`, `design:fidelity` y `js:budget` salieron en rojo sin ejecutar ninguna prueba: el puerto 4317 lo ocupaba un servidor que
dejó un revisor. Se repitieron en local sobre el proyecto traído, con una compilación nueva: 63 de 63.

Por la misma causa, **las puertas finales del agente midieron una compilación anterior** a su último cambio (los puntos del
carrusel): Playwright reutilizaba el servidor que encontrase.

## Huecos

| # | Qué | Clase | Estado |
|---|---|---|---|
| F23 | Las puertas reutilizan un servidor que ya escucha, aunque sirva otra compilación | puerta | corregido: `reuseExistingServer: false` en los cuatro generadores |
| F24 | El juez paraba servidores por nombre y no conocía el de Astro; un `pgrep` del agente mató su propio envoltorio | puerta | corregido (`f77f081`) |
| F25 | El payload deja `TODO(feel)` en las acciones `custom` y prohíbe resolverlas: el corazón se cableó y se retiró, y `+` y `−` quedaron deshabilitados | generador | corregido en los agentes de los cuatro generadores; `feel:check` lista los `TODO(feel)` que quedan |
| F26 | La tabla de unidades no cita los fragmentos: nadie leyó `product-detail` y se perdió ampliar la foto al pasar el ratón | generador | corregido |
| F27 | El hook de una colección no da el tamaño de página: «Mostrando 23-33» en la última | generador | corregido: `pagination.pageSize` |
| F28 | El mock dice 35 registros y una sola página | puerta | corregido: tantas páginas como registros declara el ejemplo |
| F29 | Las acciones de una sección `custom` sin lectura llegan sin destino: el agente copió la URL y la ruta a mano | generador | corregido: toda sección `custom` con acciones lleva su hook, y su componente ya las pinta |
| F30 | El layout no recibe lógica ni textos: submenús, buscador e importe del carrito los escribió el agente | generador (y DSL) | corregido lo que el diseño declara: textos, enlaces con sus parámetros, contadores y efectos de `regions[].actions`, un hook por región. Pendiente lo que solo está en prosa, porque el DSL no puede declararlo: los nombres de los submenús que salen de una operación, el buscador que lleva a otra página con `q` y el importe como suma |
| F31 | La similitud de píxeles castiga una lista de filas finas que a la vista es igual | puerta | pendiente |
| F34 | En React, un modal con dirección propia en la página de `/` no compila y, abierto, cae en el 404 (visto al generar `tienda` para la comparación) | generador | corregido |
| F32 | La aceptación exige ver etiquetas que las `notes` dicen que no se pintan («Nombre», «Biografía») | puerta (o DSL) | pendiente: el DSL no puede declararlo |
| F33 | La aceptación busca la etiqueta de un enlace que el diseño no dibuja («Ver producto»), y tapa el nombre accesible del producto | puerta (o DSL) | pendiente, como F32 |

## Para el diseño de `tienda`

- «Agregar al carrito»: el spec lo quiere deshabilitado sin color ni talla y el frame lo dibuja activo. La app sigue el frame.
- Añadir dos veces la misma variante deja la cantidad en 1: al `add` le falta `increment`.
- Faltan las URL de Facebook, WhatsApp y TikTok, y cuatro diapositivas del carrusel.
- El filtro Producto dibuja 3 opciones y el spec lista 5.
- Fuentes sin licencia o sin declarar: Blanch Caps, Cantebriggia, Capriola y Roboto.

## Circuito de la nube

- `--allow-network` con los dominios de Figma, la autorización en el navegador y los tres pasos seguidos funcionaron a la primera.
- Los conectores de claude.ai de la cuenta no aparecieron: solo `figma`.
- La sesión de Figma se cerró y el sandbox se borró solos.
