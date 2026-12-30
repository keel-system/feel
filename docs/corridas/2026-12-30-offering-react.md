# Corrida 2026-12-30 — `offering` en React (décima, fuera del tope de 8, aprobada aparte)

La primera desde el plan de robustez con un diseño que no es `tienda`. Se compara con el [control del 17-12](2026-12-17-offering-control.md).

| Etiqueta | Valor |
|---|---|
| `Diseño` | `offering` (1 módulo, 1 página, 3 drawers con ruta, pestañas con formulario, frames a 1440, 834 y 393; contrato provisional) |
| `feel-system` | `317ec63` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `13 / 0` |
| `Fidelidad` | `página 0,861; 834 0,917; 393 0,755; drawers 0,675 a 0,936; formulario 0,464 y 0,417 (exceptuado: su nodo incluye otra sección)` |
| `Excepciones` | `5 (4 con una sola causa, F121; 1 del ejemplo del contrato)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `77 añadidos, 13 modificados; generados editados: ninguno` |
| `Clasificación` | `1 TODO · 4 diseño · 3 generador · 5 puerta · 2 agente` |
| `Huecos` | `F118–F122` |
| `Tokens` | `170 k de salida` |
| `Sandbox` | `local, 59 min` |

La clasificación es la del agente `feel-run-classifier`.

## Lo que se probó en el navegador

- **Bien (1440, 1024, 834 y 390 px):** sin desbordes ni errores de consola, con la fuente del diseño (Poppins) cargada.
- **Bien (a 1440 px):** el máximo de tres servicios, el select a medida con el teclado y el envío. A 390, los drawers y su cierre con Escape.
- **Mal:** con un cambio sin enviar, abrir el detalle de una cobertura pregunta «¿Seguro que quieres volver atrás?» (F118); pasar a la otra
  pestaña y volver borra lo elegido (F119); los importes salen «30.500$» y el diseño dibuja «$30.500» (F120).

## Lo que le falta al diseño

La prima base del producto (el total del frame no cuadra con las `notes`), si el contador dice los elegidos o los que quedan, el contenido
de Salud Plus, el destino de «Desistir de la venta» y el de `on.success`, y el país del idioma (`es-CO`).
