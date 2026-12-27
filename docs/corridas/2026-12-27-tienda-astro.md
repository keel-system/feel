# Corrida 2026-12-27 — `tienda` en Astro (N3, segunda de las 8)

Relanza el diseño de la [primera](2026-12-26-tienda-astro.md) para medir los arreglos de F23–F30.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `13d8b74` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `typecheck · lint · feel:check · test · build · accept · design:fidelity · js:budget OK` |
| `Aceptación` | `41 / 0` |
| `Fidelidad` | `páginas de 0,714 a 0,958; modal 0,630; orden abierto 0,709; filtros abiertos sin medir, con excepción; tipografía de la cabecera 0/5` |
| `Excepciones` | `8 (3 generador, 3 diseño, 2 puerta)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `44 / 31 / 0; generados editados: ninguno` |
| `Clasificación` | `4 TODO · 6 diseño · 4 generador · 4 puerta · 3 agente` |
| `Huecos` | `F35–F41` |
| `Tokens` | `373 k / 41 M (14,25 USD a precio de lista)` |
| `Sandbox` | `medium, 99 min, 1,1 GB` |

**No sale limpia:** hay huecos nuevos del generador y de la puerta, así que la comparación entre generadores espera.

## Lo que se probó en el navegador

Sobre el proyecto traído, con su compilación de aceptación y los mocks:

| Qué | Primera corrida | Esta |
|---|---|---|
| Corazón | retirado | funciona y se conserva al recargar |
| Cantidad `+` y `−` | deshabilitados | funcionan; el importe de la cabecera los sigue |
| Buscador | hecho a mano | hecho a mano; lleva a Productos con `q` |
| Submenú de Productos | — (no probado) | **se abre encima de su enlace**: pulsar «Productos» lleva a Gorros |
| Submenús de Ilustradores y Colecciones | hechos a mano | sin hacer; queda la flecha |
| Miniaturas de la ficha | las dibuja | **faltan**, con una excepción falsa |
| Carrito con una línea a 768 y 390 px | — (no probado) | **desborda**: 1153 px de ancho |

La fidelidad bajó en Productos (0,873 → 0,714) y en el modal (0,859 → 0,630); subió en Ilustradores y Colecciones.

## Huecos

| # | Qué | Clase | Estado |
|---|---|---|---|
| F35 | `getProduct` devuelve `galleryUrls` y nada lo señala: el agente creyó que solo había `imageUrl`, lo excusó y los dos revisores lo aceptaron | generador | hecho: el hook de un detalle anota lo que su lectura también devuelve; una excepción que culpe al contrato cita su tipo y el revisor de diseño lo comprueba |
| F36 | El hook de una sección con acciones `custom` lee los parámetros de la ruta y no los devuelve: tres vistas repiten la dirección a mano | generador | hecho: el hook devuelve `params` si una acción `custom` habla de `route.<param>` |
| F37 | La puerta no reconoce un filtro que se despliega en su sitio y no como ventana emergente | puerta | hecho: también lo que señala `aria-controls` de un botón abierto y un `details` |
| F38 | Una página sin frame de Figma no pasa la medida de desborde, y el carrito solo se prueba vacío | puerta | hecho: toda página entra en la medida, y las listas del estado guardadas llevan una fila |
| F39 | Ninguna puerta prueba los submenús de la cabecera: uno que tapa su propio enlace sale en verde | puerta | hecho: `accept/layouts/` (D20) |
| F40 | La puerta lee el tamaño de letra declarado: `font-size-adjust` dibuja a unos 26 px lo que mide como 36 | puerta | hecho: se mide el tamaño que se ve |
| F41 | El spec quiere visibles los enlaces sin destino y el agente del proyecto los pide deshabilitados: quedaron activos y sin efecto | generador | hecho: manda lo deshabilitado (decidido por el usuario); el spec lo dice con `disabled: true` |

De la primera, F30 queda cerrado con D20 (submenús, importe y buscador se declaran). Siguen F31, F32 y F33.

## Para el diseño de `tienda`

- Color por defecto: el frame dibuja «Agregar al carrito» activo y con tallas; el spec no elige color. La primera corrida siguió al
  frame y esta, al spec.
- Añadir dos veces la misma variante deja la cantidad en 1: al `add` le falta `increment`.
- Faltan las URL de Facebook, WhatsApp y TikTok, y cuatro diapositivas del carrusel.
- Sin campo propio: el copyright del pie y los textos alternativos de pagos y promociones.

## Circuito de la nube

- El juez repitió las ocho puertas en el sandbox sin ayuda: F23 y F24, comprobados.
- La pasarela MCP de Docker no conecta con Figma: hace falta una autorización por sandbox.
