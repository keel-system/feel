# Corrida 2026-12-29 — `tienda` en Angular (P5, sexta de las 8)

Segunda corrida de `PLAN-ROBUSTEZ-SPA.md`, en local y con la conexión de Figma del usuario (`scripts/cloud-runs/local-run.js`).

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `8c64fec` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `base` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `66 / 0` |
| `Fidelidad` | `Productos 0,624; modal 0,931; portada 0,943; Ilustradores y Colecciones 0,982` |
| `Excepciones` | `7 (fuente Blanch; el pie deshabilitado, una por página)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `119 añadidos, 48 modificados; generados editados: ninguno` |
| `Clasificación` | `4 TODO · 5 diseño · 2 generador · 4 puerta · 8 agente` |
| `Huecos` | `F84–F91` |
| `Tokens` | `638 k de salida` |
| `Sandbox` | `local, 249 min` |

La clasificación es la del agente `feel-run-classifier`; F84 salió de la prueba en el navegador y F90, de su lectura de la transcripción.

## Lo que se probó en el navegador (1280, 768 y 390 px; la cabecera, también entre 1024 y 1440)

- **Bien:** submenús (Escape y pulsar fuera), menú móvil, buscador, ficha, miniaturas, corazón, `+`, `−`, «Quitar», importe y atrás desde un
  modal; nada se desborda a esos tres anchos, sin errores de consola ni imágenes rotas. Ningún hueco de F54–F83 ha vuelto.
- **Mal:** entre 1024 y 1100 px el carrito tapa «Sobre nosotros» y el buscador (F84); el color elegido casi no se distingue (F85); «Sobre
  nosotros», tres redes y las entradas del menú están deshabilitadas y parecen activas (F86).

## Cerró los Node del equipo (F90)

Tres revisores ejecutaron `taskkill /F /IM node.exe` (4:49, 5:40 y 6:42), que cierra todos los procesos Node del usuario y no solo los suyos.
En la corrida de React no pasó. Desde ahora un hook lo impide en las corridas locales (`scripts/cloud-runs/lib/guard.js`).

## Lo que decidió el agente y empeora la app

Otra vez el icono de filtro dibujado a mano (con el MCP de Figma disponible) y la banda borrosa en las diapositivas; además, estados y
destinos escritos a mano en vez de leídos de lo generado. Las tres cosas están ahora en las reglas (F91). Cantebriggia se descargó de dafont,
sin una licencia clara: hay que confirmarla antes de publicar.

## Lo que le falta al diseño

Lo mismo que en la de React: las cuatro imágenes del carrusel, los nombres accesibles, el pie (copyright y medios de pago, solo en prosa: el DSL no
admite `texts` en una región) y un frame del carrito. «Sonia Maria» y «Sonia María» discrepan entre dos frames.
