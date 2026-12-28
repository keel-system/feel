# Plan: robustecer feel para SPA en React y Angular

**Objetivo:** que un diseño de varias páginas salga usable en React y en Angular, también en móvil, sin arreglos a mano.
**Mientras dure:** Astro y Expo no reciben funciones nuevas; solo se comprueba que nada los rompe.

## De dónde partimos
- Las redes de React, Angular y paridad pasan, y `tienda` recién generada pasa 48 de 48 en ambos.
- **Angular nunca ha tenido una corrida real con agente.** React solo con `offering`, de una página.
- 55 de 269 rasgos del DSL y 10 de 29 tipos de `TODO(feel)` no los ejerce ninguna app de prueba.
- Las corridas de `tienda` en Astro dejaron defectos a la vista con todas las puertas en verde.

## Incrementos
1. **P1. Cerrar los huecos de prueba.** Sondas nuevas para lo que usa una SPA: scroll infinito, tiempo real, subida múltiple, cambios optimistas, token en `localStorage`, avisos sin conexión. Lo que quede fuera, con su motivo.
   - Hecho: ningún rasgo sin sonda o sin motivo, y un test que falla si aparece otro.
2. **P2. Cerrar los huecos conocidos.** Etiquetas y enlaces que el diseño no dibuja (F32, F33), similitud injusta en listas finas (F31) y modal abierto con otro producto que el del frame.
   - Hecho: cada uno con su prueba, y React y Angular iguales en `parity-check`.
3. **P3. Móvil declarado.** El DSL dice cómo se pliega la cabecera; la puerta mide su alto y si lo elegido se ve marcado.
   - Hecho: la app de la cuarta corrida falla por ambas cosas, y la recién generada no.
4. **P4. Uso real de una SPA.** Pruebas de atrás/adelante, recarga en una ruta interna, doble envío, respuesta lenta o fuera de orden, sesión caducada a mitad, teclado y foco.
   - Hecho: pasan en los dos generadores; cada fallo se arregla en el generador, no en la app.
5. **P5. Corridas reales.** `tienda` en React y en Angular; se clasifican los fallos, se arreglan y se repite cada una como control.
   - Hecho: los dos controles sin huecos nuevos y probados en el navegador a 1280, 768 y 390 px.
6. **P6. Regenerar sin perder trabajo.** Cambiar el diseño de una app ya terminada y hacer `--refresh` en los dos.
   - Hecho: lo del agente se conserva y `EVOLUTION.md` nombra todo lo que hay que revisar.

**Orden:** P1 y P2 a la vez, luego P3 y P4, después P5 y P6. Solo P5 gasta tokens. Las redes de la nube se pasan al cerrar cada incremento.

## Decisiones tuyas
- **Corridas:** quedan 4 de 8, justo las de P5. Propongo dejar sin hacer la quinta de Astro; cada una costaría unos 14 USD, según las de Astro, y una autorización de Figma.
- **Cabecera en móvil y primer color marcado:** P3 da por bueno el sí a las dos, en la copia de `tienda`.
- **¿Otro diseño real?** `tienda` no tiene login ni formularios largos. Si tienes uno que sí, sustituiría a los controles o pediría ampliar el tope.

**Decidido el 2026-12-28:** el usuario aprueba el plan con las recomendaciones: las 4 corridas que quedan son las de P5, la cabecera se
pliega en móvil y el primer color se ve marcado.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| P1 — huecos de prueba | hecho; faltan las redes de la nube | Sonda `live-edge` (mesa de ayuda: carga sin fin, tiempo real, cambios al momento, token entre visitas, página de error, sin conexión, subida de varios archivos) y página `loose` en `contract-edge`. 243 de 269 rasgos con sonda y 26 exentos con su motivo; 26 de 29 tipos de TODO emitidos y 3 exentos. Lo exige `feel-react/test/coverage.test.js`. Huecos F62–F65 |
| P2 — huecos conocidos | pendiente | |
| P3 — móvil declarado | pendiente | |
| P4 — uso real de una SPA | pendiente | |
| P5 — corridas reales | pendiente | |
| P6 — regenerar sin perder trabajo | pendiente | |

## Huecos encontrados

| # | Qué | Dónde se vio | Arreglo |
|---|---|---|---|
| F62 | Con `errors.5xx: error` y nada más, la app no compilaba: parámetros sin leer en la política de errores | `live-edge`, React y Angular | `scaffold/errors.js` de los dos |
| F63 | La aceptación esperaba la primera fila del ejemplo, no la del orden por defecto | `live-edge` | `firstRow` en `gen/acceptance.js` |
| F64 | La aceptación buscaba la fila devuelta en una página de la que `5xx: error` ya había salido | `live-edge` | comprueba que la fila se va antes de salir |
| F65 | Una acción sin su id llamaba a `/items/{id}/touch` y el servidor de mocks la daba por buena: un TODO sin resolver pasaba en verde en React | `contract-edge` | el servidor no reconoce un parámetro sin rellenar |

**Avisos nuevos de `feel validate`:** `CHK-PATH-PARAM` (una ruta pide un parámetro que nadie da) y `CHK-DATA-SOURCE` (una sección de datos sin
lectura). Antes pasaban `--ready` en silencio y le llegaban al agente como `TODO(feel)`.
