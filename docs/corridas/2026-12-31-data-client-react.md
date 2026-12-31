# Corrida 2026-12-31 — `data-client` en React (decimoquinta, fuera del tope de 8, aprobada aparte)

Una sola página que es un formulario largo, algo que los otros diseños apenas prueban. Lleva ya la medida de las imágenes (F98) y F150–F154. Es
la más corta hasta ahora.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `data-client` (1 módulo, 1 página con 2 secciones, un frame a 1440; contrato provisional, opciones de prueba en los desplegables) |
| `feel-system` | `9bf23ff` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `8 / 0` |
| `Fidelidad` | `mín. 0,58 (formulario, exceptuado: la puerta no contaba «Volver»; 0,947 con F155)` |
| `Excepciones` | `3 (2 puerta, 1 diseño)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `26 añadidos, 8 modificados; generados editados: ninguno` |
| `Clasificación` | `3 TODO · 5 diseño · 1 generador · 5 puerta · 4 agente` |
| `Huecos` | `F155–F160` |
| `Tokens` | `74 k de salida` |
| `Sandbox` | `local, 23 min` |

La clasificación es la del agente `feel-run-classifier`. No incluye F158 ni F159, que salieron después en el navegador, ni F160, que salió al
arreglar F155. Las cinco de puerta son tres causas: F155 (tres hallazgos), F156 y F134 (las filas a 24 px en vez de 16 pasaron en
verde a mitad de corrida; las vio el revisor de diseño y la app final coincide a 1 px).

## Lo que se probó en el navegador

- **Bien (1440, 1280, 834, 768 y 390 px):** sin desbordes, imágenes rotas ni errores de consola, y casi idéntica al frame. El aviso de inactividad
  sale a los 5 minutos, se cierra y vuelve a salir. Salir con cambios pregunta. El envío, su aviso y el error 500 funcionan. La ciudad se vacía al
  cambiar de departamento. Los tres campos del cliente son de solo lectura.
- **Mal, en verde:** «Continuar» parece desactivado y se puede pulsar (F156); los errores y el botón de cerrar salen en inglés (F158); en el aviso de
  inactividad, el botón va encima de su texto (F159).
- **Del diseño:** «Volver» se declara después del formulario y se dibuja encima, así que el tabulador llega a él al final; su texto no está declarado; los
  datos del cliente salen vacíos porque el contrato no los ofrece; el frame dibuja dos opciones elegidas que el spec no declara.

## «Continuar»

Las `notes` lo piden desactivado hasta completar lo obligatorio, y la aceptación lo pulsaba con el formulario vacío. El agente probó dos veces con
`aria-disabled`, las dos fallaron y lo dejó solo en gris. Con F156 se probó en su app un `disabled` de verdad: pasa 8 de 8.

## Las excepciones

- **`similarity`:** el agente culpó a los campos vacíos, pero la causa era el desfase de «Volver». El motivo de una excepción no siempre es el real.
- **`typography`:** «Nacionalidad» y «Estado civil» están dibujados con una opción elegida, y en la app están vacíos. Sigue haciendo falta.

## Tiempo

Módulo, 7:17; arreglos, 5:34; revisiones, 3:28; puertas, 2:57; base, 2:35. Ninguna espera a ciegas (F147).
