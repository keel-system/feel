# Corrida 2026-12-31 — `ecomerce` en React (decimoséptima, fuera del tope de 8, aprobada aparte)

El mismo diseño que la [decimotercera](2026-12-30-ecomerce-react.md), con F139–F168 ya dentro. La copia de pruebas declara `theme.dark` a propósito,
aunque Figma no lo dibuja.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `ecomerce` (1 módulo, 1 página con 8 secciones, un frame a 1920; contratos provisionales) |
| `feel-system` | `1a3bd94` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `14 / 0` |
| `Fidelidad` | `página 0,971; mín. 0,897 (cabecera); tipografía 0/96` |
| `Excepciones` | `1 (la fuente del logo, AmstelvarAlpha)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `59 añadidos, 20 modificados; generados editados: ninguno` |
| `Clasificación` | `3 TODO · 5 diseño · 0 generador · 10 puerta · 4 agente` |
| `Huecos` | `F169–F175` |
| `Tokens` | `194 k de salida` |
| `Sandbox` | `local, 59 min` |

La clasificación es la del agente `feel-run-classifier`.

## Frente a la primera en React

| | Primera | Esta |
|---|---|---|
| Similitud de la página | 0,81 | 0,971 |
| Peor sección | 0,689 | 0,897 |
| Flores del hero | mal giradas | bien |
| Pie | 56 px más abajo | en su sitio |
| Contenido a 1280 px | pegado a los bordes | con margen |
| Entradas del menú a 1024 y 390 px | escondidas | todas a la vista |
| Flechas sin nada que mover | activas | desactivadas |
| Pestañas | filtran las dos secciones, sin teclado | cada una la suya, con teclado |
| Boletín | no se vacía | se vacía |
| Logos de marcas en oscuro | casi no se ven | se ven |
| Tiempo | 64 min | 59 min |

## Lo que se probó en el navegador

- **Bien (1920, 1280, 1024, 768 y 390 px):** lo de la tabla; sin desbordes, imágenes rotas ni errores de consola.
- **Mal, en verde:** el texto del banner de Zara sale en Open Sans y el frame lo pide en Roboto (F169). «Email Address…» es más pequeño que en el
  frame y empieza 15 px antes (F171). A 1280 px, el párrafo del pie toca la columna de al lado (F172) y una flor cruza «Shop Now» (F175). En oscuro
  las flores del hero desaparecen (F170), y los botones deshabilitados casi no se leen en ningún tema (F173).

## Lo que el informe del agente no cuenta bien

Dice que los revisores miraron 1280 px, y ninguno abrió esa captura ni la oscura. El revisor tiene ahora la orden de abrirlas y de decir cuáles abrió.

## Tiempo

Puertas, 27 min (46 %), con dos repeticiones de lo que el constructor acababa de pasar. Ninguna espera a ciegas (F147).
