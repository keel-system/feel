# Móvil: pestañas, drawer o pila, cómo sube un modal y notificaciones push

Criterios para el bloque `mobile` (DSL 0.2, `docs/dsl-reference.md` → *Móvil*). Solo lo leen los generadores
móviles (`feel-expo`); la web no cambia. **Sin bloque, la heurística ya decide** (`feel describe` la muestra):
declara `mobile` solo cuando el diseño dice otra cosa o el diseñador lo pide.

## 1. Las señales

| Señal en Figma | Qué declarar |
|---|---|
| Frames de teléfono con **barra inferior** de iconos | `mobile: { navigation: tabs }` (en la app o en el layout de esos frames) |
| Frames de teléfono con **menú hamburguesa** o panel lateral | `mobile: { navigation: drawer }` |
| Un flujo sin navegación (login, alta por pasos, checkout) | Nada: su layout no tiene región `source: navigation`, ya es `stack` |
| Un panel que **sube desde abajo** sobre la página | `modals[].mobile.presentation: sheet` (es lo de por defecto para `kind: sheet` y `drawer`) |
| Un modal que en el teléfono **ocupa toda la pantalla** (un editor, una cámara) | `modals[].mobile.presentation: fullscreen` |
| Solo hay diseño de escritorio | Nada: propón lo que sale de la heurística y pregunta |

## 2. Pestañas o drawer

- **Pestañas** cuando hay entre 2 y 5 destinos principales, todos del mismo layout, y el usuario salta entre ellos
  a menudo (tienda: Inicio, Catálogo, Carrito, Cuenta). Cada pestaña necesita `navigation.icon` (nombre de
  Material Symbols: `home`, `storefront`, `shopping_cart`, `person`, `receipt_long`, `settings`…).
- **Drawer** cuando son más de 5, o alguna entrada lleva a otro layout (la zona de administración con su propio
  layout): una barra de pestañas solo cambia entre lo suyo y esa entrada se perdería (`CHK-MOBILE-TABS`).
- Si el diseñador quiere pestañas y sobra una entrada: `navigation.hidden: true` en el módulo que menos se usa
  (sigue accesible por enlace), o mover sus páginas al layout de las pestañas. Pregunta cuál.

## 3. Qué preguntar

- «En el móvil, ¿la navegación principal va en una barra de pestañas abajo o en un menú lateral?» Con la
  recomendación de la heurística y por qué.
- Si hay más de 5 entradas o una de otro layout: «¿cuál sale de la barra?».
- Por cada pestaña sin icono: «¿qué icono lleva X?», proponiendo uno de Material Symbols.

## 4. Notificaciones push

Solo si el producto las pide (avisos de un pedido, mensajes nuevos): `mobile.push` en `app.feel.yaml`.

- **register**: la operación del backend que guarda el token del dispositivo (una escritura con `token` en el
  cuerpo). Si el contrato aún no la tiene, pídela al backend; mientras, puede ir en un contrato provisional.
- **unregister** (opcional, con `auth`): la que lo borra al cerrar la sesión, para que no le lleguen avisos de la
  cuenta anterior a quien coja el teléfono.
- **ask**: cuándo se pide el permiso. Con login, `signIn` (lo de por defecto: el backend sabe de quién es el
  dispositivo). Si el diseño tiene una pantalla que explica para qué sirven los avisos antes de pedirlo (lo que
  recomiendan Apple y Google), `manual`: esa pantalla lo pide.
- Al tocar una notificación se abre la ruta de su `data.url`: acordad con el backend qué rutas manda.

Pregunta: «¿la app manda avisos al teléfono? ¿Cuándo pedimos permiso: al entrar, al arrancar o desde una pantalla
que lo explique?».

## 5. Lo que no se declara

- El orden de las pestañas es el de `navigation.order`; su texto, `navigation.label`.
- Las migas no existen en el móvil: el título de la cabecera y el botón atrás las sustituyen.
- Una tabla se convierte en lista de tarjetas en el generador: no hace falta otro diseño de sección.
