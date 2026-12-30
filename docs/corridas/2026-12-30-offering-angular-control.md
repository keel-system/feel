# Corrida 2026-12-30 — `offering` en Angular, control (duodécima, fuera del tope de 8, aprobada aparte)

La misma corrida que [la anterior en Angular](2026-12-30-offering-angular.md), con F123–F129 y F131 corregidos (F130, solo en la puerta) y los
frames leídos de nuevo (con fuentes, alineación y líneas).

| Etiqueta | Valor |
|---|---|
| `Diseño` | `offering` (1 módulo, 1 página, 3 drawers con ruta, frames a 1440, 834 y 393; contrato provisional) |
| `feel-system` | `15bef66` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `13 / 0` |
| `Fidelidad` | `página 0,917; 834 0,965; 393 0,843; formulario 0,984; menú 0,886; drawers 0,789 a 0,986` |
| `Excepciones` | `1 (el ejemplo del contrato trae 3 grupos y el frame 7)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `75 añadidos, 22 modificados; generados editados: ninguno` |
| `Clasificación` | `2 TODO · 8 diseño · 0 generador · 7 puerta · 5 agente` |
| `Huecos` | `F132–F137` |
| `Tokens` | `167 k de salida` |
| `Sandbox` | `local, 56 min` (la anterior, 104) |

La clasificación es la del agente `feel-run-classifier`; la fidelidad, la del scorecard.

## Lo que se probó en el navegador

Sin desbordes ni errores de consola a 1440, 1024, 834 y 390 px, con Poppins cargada. Funcionan las pestañas, los paneles con su dirección, el
máximo de tres, el select con el teclado y el envío. El total ya es correcto: con una opción inventada de $61.000 da $65.900. La base de
cada producto la dedujo el agente del frame ($4.900 y $22.300), porque el diseño no la da.

## Diferencias con Figma que pasaron en verde

Medidas por el clasificador; en todas se desvía la vista.

- Icono del aviso activado: azul y no verde (F133).
- «viaje.(Para el titular)» sin espacio (F132).
- A 393: el detalle de servicio, 7–13 px más arriba, y el panel de la oferta, unos 10 (F134); los separadores, 13 px más largos (F135).
- Con tres servicios elegidos, las casillas bloqueadas casi no se ven (F136).
- Fondo tras los drawers, unión de la pestaña con el panel, esquinas y sombra de la barra del total (F137).

## Lo que le falta al diseño

La base de cada producto, el destino de «Desistir de la venta» y de `on.success`, qué pinta `travelAssistanceActive`, el dibujo de Salud
Plus, los siete grupos en el ejemplo del contrato y los frames de tablet y móvil del drawer de asistencias en `variants`.
