# Corrida 2026-12-30 — `ecomerce` en Angular (decimocuarta, fuera del tope de 8, aprobada aparte)

El mismo diseño que la [corrida en React](2026-12-30-ecomerce-react.md), con F139–F149 ya incluidos. Es la primera sin ningún hueco del generador.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `ecomerce` (1 módulo, 1 página con 8 secciones, un frame a 1920; contratos provisionales) |
| `feel-system` | `f5b0e16` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `14 / 0` |
| `Fidelidad` | `mín. 0,352 (cabecera, exceptuada: la puerta comparaba recortes distintos; 0,768 con F153); hero 0,927; tipografía 0/91` |
| `Excepciones` | `2 (1 puerta, 1 fuente del diseño)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `60 añadidos, 16 modificados; generados editados: ninguno` |
| `Clasificación` | `2 TODO · 5 diseño · 0 generador · 5 puerta · 4 agente` |
| `Huecos` | `F150–F154` |
| `Tokens` | `167 k de salida` |
| `Sandbox` | `local, 50,5 min` |

La clasificación es la del agente `feel-run-classifier`.

## Lo que se probó en el navegador

- **Bien (1920, 1280, 1024, 768 y 390 px):** sin desbordes, imágenes rotas ni errores de consola. Cada pestaña filtra solo su sección, responde a las
  flechas del teclado y se conserva al recargar. El carrusel desactiva sus flechas en los extremos y cuando cabe todo. El boletín valida, envía y se
  vacía. Hay margen a 1280 y todo el menú está a la vista, o cortado por el borde a 390.
- **Mal, en verde:** faltan 100 px entre «Best Sellers» e Instagram (F150); siete iconos (F151) y quince enlaces del pie (F152) deshabilitados
  parecen activos; la foto grande del mosaico corta la cabeza de la modelo (F98).
- **Discutible:** a 1024, un logo y una entrada del menú quedan solos en su fila.

## Frente a React

| | React | Angular |
|---|---|---|
| Tiempo | 64 min | 50,5 min |
| Esperas con `sleep` | 1.850 s en seis | ninguna (F147) |
| Contenido pegado al borde a 1280 | sí | no |
| Entradas del menú escondidas | sí | no |
| Flechas del carrusel activas sin nada que mover | sí | no |
| Pestañas sin teclado | sí | no |
| Flores del hero | mal giradas | bien |
