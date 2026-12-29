# Corrida 2026-12-29 — `tienda` en React, control (P5, séptima de las 8)

Repite la [quinta](2026-12-28-tienda-react.md) con los arreglos de F75 a F91 y los textos del pie declarados (D23), en local.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `3402308` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `66 / 0` |
| `Fidelidad` | `Productos 0,628; modal 0,939; portada y Colecciones 0,806; Ilustradores 0,799` |
| `Excepciones` | `3 (fuentes Blanch, en dos páginas, y Cantebriggia)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `generados editados: ninguno` |
| `Clasificación` | `4 TODO · 7 diseño · 3 generador · 5 puerta · 7 agente` |
| `Huecos` | `F92–F99` |
| `Tokens` | `362 k de salida` |
| `Sandbox` | `local, 178 min` |

La clasificación es la del agente `feel-run-classifier`; F93 salió de la prueba en el navegador.

## Frente a la quinta corrida

De F75 a F91 no vuelve ninguno, salvo F89 (abierto) y un resto de F78 y de F80, que son F96 y F97. No hay textos ni direcciones copiados a
mano: el pie sale de sus `texts`.

## Lo que se probó en el navegador (1280, 1024, 768 y 390 px)

- **Bien:** la cabecera mide 96 px a los cuatro anchos, no corta el importe del carrito con 20 unidades y se pliega; submenús, primer color,
  talla, corazón, compra, `+`, `−`, «Quitar» y el botón de atrás funcionan; los deshabilitados se distinguen; nada se desborda, sin errores
  de consola ni imágenes rotas.
- **Mal:** la banda de redes de la portada tapa las promociones a 768 y 390 px (F92); el icono del carrito de las tarjetas sale recortado al
  pasar el ratón (F93); el buscador se queda abierto (F94).

## Huecos

Con su arreglo, en la tabla de `PLAN-ROBUSTEZ-SPA.md`. Con la puerta nueva, la app de esta corrida falla justo por esos tres y por un icono
de la ficha del ilustrador estirado; `tienda` recién generada no cae en ninguno en React, Angular ni Astro.

## Lo que decidió el agente y empeora la app

Además de los tres: «click para ver» tapa el título de la promoción a 1024 y 390 px, y los logos del pie están a unos 66 px de su sitio
(F98). La banda la señaló su revisor como bloqueante, y se entregó así al agotar los dos ciclos.

## Lo que le falta al diseño

- **El carrusel:** el spec dice que faltan cuatro imágenes, y no faltan: son las del GIF del nodo 3:6. Con una sola, los cinco puntos engañan.
- Los nombres de las redes del ilustrador, solo en prosa; un frame del carrito y uno de móvil.
