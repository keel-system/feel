# Corrida 2026-12-29 — `tienda` en Angular, control (P5, octava y última de las 8)

Repite la [sexta](2026-12-29-tienda-angular.md) con los arreglos de F84 a F100 y los textos del pie declarados (D23), en local.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `3507c71` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `66 / 0` |
| `Fidelidad` | `Productos 0,653; modal 0,904; portada 0,857; Ilustradores y Colecciones 0,909` |
| `Excepciones` | `2 (fuentes Blanch y Cantebriggia)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `128 añadidos, 48 modificados; generados editados: ninguno` |
| `Clasificación` | `3 TODO · 6 diseño · 3 generador · 8 puerta · 5 agente` |
| `Huecos` | `F101–F109` |
| `Tokens` | `451 k de salida` |
| `Sandbox` | `local, 283 min` |

La clasificación es la del agente `feel-run-classifier`; F103 salió solo de la prueba en el navegador.

## Frente a la sexta corrida

El color elegido se distingue, los iconos salen de Figma, el pie sale de sus `texts`, la banda de redes no tapa nada y las excepciones bajan
de 7 a 2. Nadie cerró procesos ajenos (F90). Quedan restos de F84 (F102) y de F94 (F104); F89 y F98 siguen abiertos.

## Lo que se probó en el navegador (1280, 1024, 768 y 390 px)

- **Bien:** submenús, menú móvil, buscador, primer color, talla, compra, `+`, `−`, «Quitar» y atrás desde un modal; el corazón, a 1280 y
  768 px. Ninguna página se desborda, sin errores de consola ni imágenes rotas.
- **Mal:** con un producto en el carrito, la cabecera se parte en dos filas a 1024 y 390 px (F102); a 390 px el corazón de la ficha no se
  ve ni se puede pulsar (F103); el buscador no se cierra al pulsar fuera (F104).

El clasificador añadió dos, en las capturas: a 1024 px el nombre del producto se sale de su celda en el carrito (F101) y a 390 px «click
para ver» sale cortado (F105). La puerta de Angular no veía el primero porque el texto cuelga de un host con `display: contents`: le pasaba
con todas las tablas.

## En qué se fueron los 283 minutos

105 más que el control de React, 98 de ellos en órdenes de consola: cada prueba vuelve a compilar la app con `ng serve` (unos 33 s frente a
15), y el catálogo se llevó también los arreglos de la cabecera, que se mide por primera vez ahí (F107).

## Lo que decidió el agente y empeora la app

Los puntos del carrusel van sobre la foto y desaparecen a 768 px; lo deshabilitado se queda al 80-85 % de la tinta y la regla pide la mitad
(F109). El orquestador no revisó la cabecera y el pie como unidad, y su informe da por huecos del diseño dos que no lo son (la ruta de
Colecciones y la fila de muestra del carrito).

## Lo que le falta al diseño

Lo de las corridas anteriores (las cinco imágenes del carrusel, un frame del carrito y uno de móvil) y cómo se calcula el «Total» del
carrito, que hoy suma la vista.
