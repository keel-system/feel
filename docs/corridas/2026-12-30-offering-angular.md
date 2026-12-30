# Corrida 2026-12-30 — `offering` en Angular (undécima, fuera del tope de 8, aprobada aparte)

El mismo diseño que la [corrida en React](2026-12-30-offering-react.md) de ese día, con F118–F122 corregidos y `es-CO` en la copia de pruebas.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `offering` (1 módulo, 1 página, 3 drawers con ruta, pestañas con formulario, frames a 1440, 834 y 393; contrato provisional) |
| `feel-system` | `26854b7` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `13 / 0` |
| `Fidelidad` | `página 0,979; 834 0,975; 393 0,964; formulario 0,988; menú 0,858; drawers 0,709 a 0,906` |
| `Excepciones` | `2 (1 del ejemplo del contrato, 1 de la puerta: F127)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `76 añadidos, 21 modificados; generados editados: ninguno` |
| `Clasificación` | `1 TODO · 6 diseño · 1 generador · 6 puerta · 3 agente` |
| `Huecos` | `F124–F131` |
| `Tokens` | `227 k de salida` |
| `Sandbox` | `local, 104 min` |

La clasificación es la del agente `feel-run-classifier`; la fidelidad, la del scorecard.

## Lo que se probó en el navegador

- **Bien (1440, 1024, 834 y 390 px):** sin desbordes ni errores de consola, con Poppins cargada.
- **Bien (a 1440 px), y mal en React:** abrir un detalle con cambios no pregunta (F118), cambiar de pestaña conserva lo elegido (F119) y los
  importes salen «$30.500» (F120). También el máximo de tres, el select con el teclado y el envío.
- **Mal:** el total suma dos veces la cobertura que viene elegida si se cambia por otra: con una opción inventada de $61.000 da $96.400 y no
  $65.900. El diseño no dice cómo se calcula y el agente lo dedujo.

## Diferencias con Figma que pasaron en verde

Medidas por el clasificador en las capturas: salto de línea y huecos de las hojas de detalle (hasta 32 px), columna de primas del menú abierto
(15 px), cabecera de la tabla a 393 (11 px), separadores del pie (color y grosor) y huecos del drawer de asistencias (21 px). La puerta no
mide dónde cae cada texto (F125) ni las líneas (F128), y perdía casi todos los textos de las hojas (F124).

## En qué se fue el tiempo

El primer verde llegó hacia el minuto 26; el resto fueron rondas de revisión y unos 61 minutos de puertas, repetidas enteras en cada arreglo (F131).

## Lo que le falta al diseño

Cómo se calcula el total y la prima base, qué hacer con `travelAssistanceActive`, el enlace de cada fila a su detalle, el destino de
«Desistir de la venta» y el de `on.success`.
