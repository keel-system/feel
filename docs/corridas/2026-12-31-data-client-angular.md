# Corrida 2026-12-31 — `data-client` en Angular (decimosexta, fuera del tope de 8, aprobada aparte)

El mismo diseño que la [de React](2026-12-31-data-client-react.md), con F155–F160, F156 (`deadLooking`) y F134 ya dentro. La copia de pruebas declara
`i18n: es-CO`.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `data-client` (1 módulo, 1 página con 2 secciones, un frame a 1440; contrato provisional, opciones de prueba en los desplegables) |
| `feel-system` | `ac34282` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `8 / 0` |
| `Fidelidad` | `mín. 0,892 (formulario); página 0,962` |
| `Excepciones` | `1 (1 diseño)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `23 añadidos, 16 modificados; generados editados: ninguno` |
| `Clasificación` | `3 TODO · 5 diseño · 2 generador · 6 puerta · 5 agente` |
| `Huecos` | `F161–F168` |
| `Tokens` | `84 k de salida` |
| `Sandbox` | `local, 22 min` |

La clasificación es la del agente `feel-run-classifier`. F168 (la aceptación) lo dejó como duda, sin contar.

## Lo que se probó en el navegador

- **Bien (1440, 1280, 834, 768 y 390 px):** «Continuar» está desactivado de verdad hasta completar lo obligatorio, y otra vez si se vacía un campo.
  Los errores y «Cerrar» salen en español. El aviso de inactividad sale a los 5 minutos, con su botón debajo del texto. El envío, su aviso, el error
  500, la ciudad que se vacía y la pregunta al salir con cambios funcionan. Sin desbordes ni imágenes rotas.
- **Mal, en verde:** con el formulario relleno, la etiqueta larga de «Cupo disponible» parte en dos líneas y cae sobre el valor (F161). Con el sistema
  en modo oscuro, las letras de los logos desaparecen (F162); la app de React falla igual, y su cabecera queda blanca con texto claro.
- **Del diseño:** declara `theme.dark`, que Figma no dibuja; «Volver» sigue el último al tabular; los datos del cliente salen vacíos.

## Frente a la de React

| | React | Angular |
|---|---|---|
| Excepciones | 3 | 1 |
| Similitud del formulario | 0,58 (0,947 con F155) | 0,892 |
| «Continuar» | solo en gris | desactivado |
| Textos de la herramienta | en inglés | en español |
| Tiempo | 23 min | 22 min |

La excepción que queda (`typography`) es del diseño: Figma dibuja cuatro campos ya rellenos. Su motivo es exacto para Nombres y Apellidos; en
Nacionalidad y Estado civil lo que falta es declarar qué opción sale elegida.

## Tiempo

Módulo, 6:41; revisiones, 4:08; base, 3:43; arreglos, 3:40; puertas, 2:44; arranque, traspasos e informe, 1:04. Ninguna espera a ciegas.
