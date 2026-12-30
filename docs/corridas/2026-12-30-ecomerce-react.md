# Corrida 2026-12-30 — `ecomerce` en React (decimotercera, fuera del tope de 8, aprobada aparte)

La primera de un agente con `ecomerce` y la herramienta actual. Es la app que más se parece a su diseño hasta ahora.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `ecomerce` (1 módulo, 1 página con 8 secciones, un frame a 1920; contratos provisionales) |
| `feel-system` | `6caccab` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `12 / 0` |
| `Fidelidad` | `página 0,81; mín. 0,689 (hero, con sus botones deshabilitados); tipografía 0/95` |
| `Excepciones` | `1 (la fuente del logo, AmstelvarAlpha)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `57 añadidos, 11 modificados; generados editados: ninguno` |
| `Clasificación` | `1 TODO · 3 diseño · 3 generador · 5 puerta · 4 agente` |
| `Huecos` | `F139–F147` |
| `Tokens` | `176 k de salida` |
| `Sandbox` | `local, 64 min` |

La clasificación es la del agente `feel-run-classifier`.

## Lo que se probó en el navegador

- **Bien (1920, 1280, 1024, 768 y 390 px):** sin desbordes, imágenes rotas ni errores de consola; Open Sans, Roboto y Font Awesome cargadas;
  precios tachados, etiquetas y los botones sin destino deshabilitados. El boletín valida, envía y avisa. A 768 y 390, las flechas del carrusel.
- **Mal, de la herramienta:** elegir una pestaña filtra las dos secciones (F139) y el boletín no se vacía al enviarlo (F140).
- **Mal, del agente:** a 1280 el contenido toca los dos bordes de la ventana (F144); las dos flores del hero, mal giradas (ninguna puerta lo
  ve, F98); las flechas del carrusel parecen activas cuando no hay nada que mover, y las del teclado no cambian de pestaña (F146).

## La excepción

La medida es correcta, pero el motivo afirma de más: dice que la fuente no está publicada y solo se buscó en Google Fonts y Fontsource.

## Lo que le falta al diseño

Tres `content` en español son notas internas y la aceptación los exige; «All Products» y los textos del pie solo están en prosa; el formato de los
precios; y el destino de catorce botones.

## El tiempo

Unos 27 de los 64 minutos se fueron en puertas, y unos 7 en esperas con `sleep` del orquestador cuando el constructor ya había acabado (F147).
