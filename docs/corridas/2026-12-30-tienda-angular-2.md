# Corrida 2026-12-30 — `tienda` en Angular (novena, fuera del tope de 8, aprobada aparte)

Repite el [control](2026-12-29-tienda-angular-control.md) con F101 a F110 (salvo F108) y el carrusel de la portada declarado, en local.

| Etiqueta | Valor |
|---|---|
| `Diseño` | `tienda` (4 módulos, 6 páginas, un modal compartido por tres; contrato provisional) |
| `feel-system` | `4ba525c` |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `las siete OK, repetidas sin el agente` |
| `Aceptación` | `66 / 0` |
| `Fidelidad` | `Productos 0,717; modal 0,843; portada 0,872; Ilustradores y Colecciones 0,939` |
| `Excepciones` | `1 (fuente Blanch)` |
| `TODO(feel) que quedan` | `ninguno` |
| `Huella` | `132 añadidos, 46 modificados; generados editados: ninguno` |
| `Clasificación` | `4 TODO · 6 diseño · 3 generador · 3 puerta · 4 agente` |
| `Huecos` | `F111–F116` |
| `Tokens` | `418 k de salida` |
| `Sandbox` | `local, 211 min` |

La clasificación es la del agente `feel-run-classifier`.

## Lo que se probó en el navegador (1280, 1024, 768 y 390 px)

- **Bien:** los cinco defectos del control ya no aparecen (la cabecera con importe mide 95 px a 1100, 1024 y 390; el corazón se pulsa a
  390; el buscador se cierra al pulsar fuera; el carrito y «click para ver», enteros). Submenús, primer color, compra, `+`, `−` y la ficha
  desde la portada y Productos. El carrusel cambia, se pausa, se reanuda, deja elegir y no se mueve con `prefers-reduced-motion`. Ninguna
  página se desborda ni tiene imágenes rotas.
- **Mal:** la talla llega vacía al carrito y las miniaturas de la ficha no cambian la foto (F111); a 768 y 390 px la X de la ficha queda
  sobre la foto (F114).

## La talla y las miniaturas

El diseño las pide en las `notes` de dos secciones que no son `custom`, y el generador solo pasaba a la vista las de las `custom`. Las
corridas anteriores que se han mirado las construyeron porque el agente leyó el fragmento; en esta no, y ninguna puerta lo dijo. Es suerte,
no una regresión de la herramienta. Lo de raíz es poder declararlo (F113).

## En qué se fueron los 211 minutos

72 menos que el control. Catálogo 91, ilustradores 50, portada y carrito 48, colecciones 12. Unos 151 tuvieron alguna orden de consola en
marcha. Parte de las esperas viene de dos constructores a la vez, que chocaron en el puerto 4318 aunque la skill lo prohíbe (F116).

## Lo que le falta al diseño

Un frame del carrito y uno de móvil, las direcciones de Facebook, WhatsApp y TikTok, el texto alternativo de las fotos con letras, y la
licencia de Blanch y de Cantebriggia (descargada de dafont como «100% Free», sin confirmar).
