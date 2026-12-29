# Corrida 2026-12-28 — `tienda` en React (P5, quinta de las 8)

Primera corrida de `PLAN-ROBUSTEZ-SPA.md`, en local y con la conexión de Figma del usuario (`scripts/cloud-runs/local-run.js`).

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `ff826a8` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `base` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `58 / 0` |
| `Fidelidad` | `Productos 0,651; modal 0,91; portada, Ilustradores y Colecciones 0,697` |
| `Excepciones` | `2 (fuentes Blanch y Cantebriggia)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `generados editados: ninguno` |
| `Clasificación` | `2 TODO · 8 diseño · 3 generador · 4 puerta · 5 agente` |
| `Huecos` | `F75–F83` |
| `Tokens` | `375 k de salida` |
| `Sandbox` | `local, 217 min` |

La clasificación es la del agente `feel-run-classifier`; F82 y F83 salieron de la prueba en el navegador.

## Lo que se probó en el navegador (1280, 768 y 390 px)

- **Bien:** la cabecera mide 96 px a los tres anchos y se pliega; los submenús se cierran con Escape y pulsando fuera; ficha, miniaturas,
  primer color, corazón, `+`, `−` e importe funcionan; nada se desborda, sin errores de consola ni imágenes rotas.
- **Mal:** «Quitar» fuera de la vista en el carrito a 768 px (F82); el buscador se abre con 30 px a 1280 y corta el importe (F83).

## Huecos

Los nueve, con su arreglo, en la tabla de `PLAN-ROBUSTEZ-SPA.md`. Con las puertas nuevas, la app de esta corrida falla por F79, F82 y F83 y por
los textos con la fuente sustituida; `tienda` recién generada pasa 66 de 66 en React y Angular y 61 de 61 en Astro.

## Lo que decidió el agente y empeora la app

Un icono de filtro dibujado a mano, una banda borrosa en la primera diapositiva y la descripción del diseño como nombre accesible del
carrusel. La rúbrica no tiene una clase para esto: está por decidir, igual que si la razón de una excepción debe enseñar la búsqueda hecha
(la de las fuentes dice haber buscado en Google Fonts, y en la transcripción no consta).

## Lo que le falta al diseño

Las cuatro imágenes que faltan del carrusel, el nombre de sus puntos, el pie (copyright y medios de pago, solo en prosa) y un frame del
carrito. En la copia de pruebas se corrigió lo demás: los enlaces sin URL van deshabilitados y el precio de las tarjetas lleva formato.
