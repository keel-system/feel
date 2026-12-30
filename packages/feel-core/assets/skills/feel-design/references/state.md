# Estado de cliente: qué decide el diseño

Criterios para declarar `state` (DSL 0.2) y las acciones que lo cambian. Formato y claves:
`{{feel:docs}}/dsl-reference.md` (*Estado de cliente*). El generador crea el store, lo guarda donde se diga y
cablea las acciones, los contadores y las listas: el diseño solo dice **qué se recuerda**, **cuánto dura** y
**quién lo cambia**.

## ¿Estado de cliente o del servidor?

La pregunta que decide todo: **¿lo sabe el servidor?**

- Si lo da una operación del contrato (los productos, los pedidos, el usuario), es **del servidor**: lo pinta una
  sección con `operation`. No se copia a `state` aunque la pantalla lo use en varios sitios (`CHK-STATE-SERVER`
  avisa de un `shape` con los campos de una respuesta).
- Si solo lo sabe esta interfaz (lo que el cliente va añadiendo al carrito antes de pedir, unos favoritos sin
  cuenta, la vista en lista o en cuadrícula), es **de cliente**: va a `state`.
- Si el carrito lo guarda el servidor (hay `getCart`/`addToCart` en el contrato), es del servidor: acciones
  `operation`, no `state`.
- La URL ya recuerda filtros, orden, página, pestaña y búsqueda; la sesión, el usuario; el formulario, sus valores.
  Nada de eso va a `state`.

## Preguntas que cerrar con el diseñador

Pregunta con `AskUserQuestion`, con la recomendación primero:

1. **¿Qué se recuerda, con qué campos?** El `shape`: solo lo que la interfaz necesita para pintarlo y enviarlo
   después (en un carrito, el id del producto, su nombre y precio para la lista, y la cantidad). Lo que sale de la
   opción elegida en un formulario (la talla, además del id de la variante) se declara con `options.set`, no en `notes`.
2. **¿Cuánto dura?** `persist`: `none` (se pierde al recargar), `session` (hasta cerrar la pestaña) o `local`
   (entre visitas). Un carrito suele ser `local`; un asistente a medias, `session`.
3. **¿Lo ve toda la app o un módulo?** En `app.feel.yaml` si lo leen páginas de varios módulos o un layout común;
   en el `module.feel.yaml` si es solo de ese módulo (va en su chunk).
4. **¿Qué pasa al añadir algo que ya está?** Con `key` se reemplaza (no se repite); con `key` e
   `increment: quantity` se suma la cantidad (lo que se espera de un carrito); sin `key`, se añade otra vez.
5. **¿Dónde se ve?** Un contador junto a una acción (`badge: state.cart.items.length`), una colección con
   `source`, una acción que solo aparece si hay algo (`visible: { when: state.cart.items, empty: false }`).
6. **¿Se vacía solo?** Tras pedir, por ejemplo: una acción `set` sin `value` lo vacía.

## Cómo se trabaja

- El `id` va en camelCase (`cart`, `recentSearches`): es el nombre en las expresiones `state.<id>`.
- Una colección con `source` no tiene `operation`, paginación, orden, búsqueda ni filtros: si hace falta todo eso,
  probablemente los datos son del servidor.
- Para enviar el estado al servidor (hacer el pedido), una acción `operation` o un formulario con
  `params: { lines: state.cart.items }`.
