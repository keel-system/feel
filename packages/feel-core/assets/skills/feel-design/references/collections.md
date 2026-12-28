# Colecciones: ordenar, buscar, paginar, entrar en un elemento

Criterios para las colecciones del DSL 0.2 (`table`, `list`, `cards`): orden (`sort`, `columns[].sortable`),
búsqueda (`search`), filtros (`filters`), paginación (`pagination`) y el enlace de cada elemento (`rowLink`). Formato:
`{{feel:docs}}/dsl-reference.md` (*Colecciones avanzadas*). El generador escribe los controles, la URL y lo que se
envía a la API: el diseño solo dice **qué** se puede hacer con la colección.

## Lo que el contrato admite manda

Mira los parámetros de query de la operación que carga la colección antes de prometer nada:

| En el diseño | Necesita en el contrato | Se escribe |
|---|---|---|
| Cabeceras que ordenan, o un orden fijo al entrar | Un parámetro de orden (`sort`, `sortBy`, `orderBy`…) | `sort: { default }` y `sortable: true` en esas columnas |
| Una caja «Buscar» sobre la colección | Un parámetro de texto libre (`q`, `search`…) | `search: { param }` |
| Selectores o campos que acotan (estado, fecha, categoría) | Un parámetro por filtro | `filters` (un campo por parámetro) |
| «Anterior / siguiente» o «cargar más» | Un parámetro de página (`page`…) o de cursor | `pagination` con `mode` y, si el diseño lo fija, `pageSize` |
| Casillas por fila y botones que actúan sobre las marcadas | Una operación que recibe varios ids (`ids: [...]`) | `selection` y `bulkActions` con `params: { ids: selection.ids }` |
| «Exportar», «Descargar PDF» | Una lectura que devuelve el archivo (`text/csv`, `application/pdf`…) | Una acción `kind: download` |
| Un menú «Columnas» | — | `toggleable` (y `hidden` en las que empiezan ocultas) |
| Filas o tarjetas que se pulsan para ver el detalle | Una página de detalle con su ruta | `rowLink: <módulo>/<página>` |

Si el contrato no tiene el parámetro (`CHK-SORT-PARAM`, `CHK-SEARCH-PARAM`, `CHK-PAGINATION`), no lo inventes: o la colección es
corta y el agente ordena o filtra en el cliente (lo dice un `TODO(feel)` del código generado), o es una demanda al
backend (`needs` o una nota para quien mantiene el contrato). Pregunta cuál.

## Decisiones que se preguntan

- **¿Qué columnas ordenan?** Solo las que el usuario necesita ordenar y el backend sabe ordenar (no todas por
  defecto). ¿En qué orden se ve al entrar? Eso es `sort.default`; sin él, el del servidor.
- **¿Formato del orden?** Míralo en la documentación del contrato: `-price` (`signed`), `price:desc` (`colon`) o
  `price,desc` (`comma`). En la URL de la app va siempre como `-price`.
- **¿Búsqueda o filtros?** Una caja de texto libre que busca en varios campos es `search`; lo que acota por un
  campo concreto (un estado, una categoría, un rango) es un filtro. Un mismo nombre no puede ser las dos cosas.
- **¿Busca mientras se escribe?** `live: true` si la lectura es rápida y el diseño no tiene botón; si cada búsqueda
  es cara o el diseño pide «Intro» o un botón, sin `live`.
- **¿Páginas o scroll infinito?** `pages` cuando el usuario vuelve a una página concreta o comparte el enlace (la
  página va en la URL): tablas de gestión. `infinite` para recorrer un feed (opiniones, actividad, catálogo en
  tarjetas): no hay número de página que compartir. Si el backend pagina por cursor, solo cabe `infinite`
  (`cursor.next` dice dónde viene el siguiente). Pregunta el tamaño de página si el diseño lo enseña.
- **¿Acción masiva o por fila?** Masiva (`bulkActions`) solo si el backend recibe varios ids en una llamada; si no,
  es una acción por fila (`rowActions`). Toda acción masiva que borra pide `confirm` (`OBL-BULK-CONFIRM`), y conviene
  `reload` en su `on.success`.
- **¿Qué columnas se ocultan?** Las secundarias que algunos usuarios quieren ver (notas, fechas técnicas):
  `toggleable`, y `hidden` si empiezan ocultas. Una columna que nadie debe ver no se declara.
- **¿Fila que se pulsa o acción «Ver»?** `rowLink` cuando pulsar el elemento entero es lo natural (listados,
  tarjetas de producto); si lo que se abre es una ventana, `rowLink: { modal: <id> }` y el modal con su `route`.
  Si el diseño dibuja solo la foto, `item.titleHidden: true`: el título la nombra sin verse. Una acción `navigate` en `rowActions` cuando el diseño dibuja un botón; pueden convivir.
  Si la ruta de destino tiene `:id` y la fila tiene `id`, no hace falta `params`.
