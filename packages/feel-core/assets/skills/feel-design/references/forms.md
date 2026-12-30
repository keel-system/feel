# Formularios: qué widget, cuándo prellenar, pasos

Criterios para los formularios del DSL 0.2: campos compuestos (`group`, `repeater`), listas (`multiselect`), rangos
(`daterange`), búsqueda (`combobox`) y el prellenado de una edición (`defaults`). Formato:
`{{feel:docs}}/dsl-reference.md` (*Formularios avanzados*). El generador escribe el control, la validación y la
carga de opciones: el diseño solo dice **qué** se captura y **con qué forma** viaja.

## La forma la manda el contrato

Mira el cuerpo de la operación que envía el formulario antes de elegir widget:

| En el cuerpo | En el diseño | Se escribe |
|---|---|---|
| Un objeto (`address: { street, city }`) | Un bloque de campos con título | `widget: group` con sus `fields` (nombres relativos) |
| Una lista de objetos (`lines: [{ sku, qty }]`) | Filas que se añaden y se quitan | `widget: repeater`, con `validation.min`/`max` si el diseño limita las filas |
| Una lista de valores (`tags: [new, sale]`) | Varias casillas o un selector múltiple | `widget: multiselect` |
| Dos fechas (`period: { from, to }`) | «Desde / hasta» | `widget: daterange` |
| Una referencia a otra entidad (`customerId`) | Un selector en el que se escribe | `widget: combobox` |

Si el contrato y el diseño no coinciden (el diseño pide filas y el cuerpo trae un texto), no fuerces el widget:
pregunta y, si hace falta otro cuerpo, es una demanda al backend (`needs`).

## Decisiones que se preguntan

- **¿Grupo o fragmento?** `group` cuando el cuerpo es un objeto; si además ese bloque se repite en varias páginas,
  sus campos van a un fragmento (`fields: [{ use: address }]` dentro del grupo; ver `references/fragments.md`).
- **¿Repeater o página aparte?** Repeater si cada fila son pocos campos simples y se edita con el resto. Si una
  fila tiene su propio formulario largo, sus condiciones o sus opciones dependientes, es otra página (o un modal):
  una fila de repeater no lleva condiciones, `reset` ni selects que dependan de otro campo.
- **¿Select o combobox?** Select con una lista corta que cabe entera (`options` fijas o de una operación). Combobox
  cuando hay muchas: con `options.search` el servidor busca lo escrito (`?q=`); pide `needs` si esa búsqueda no
  existe. Con `options.operation` el combobox filtra en el cliente, solo para listas medianas.
- **¿Qué se puede elegir?** Todo select, radio, multiselect o combobox lleva `options`. Si el frame lo dibuja cerrado, pregunta los
  valores o qué operación los da; `options: []` no es un «ya vendrá»: queda pendiente (`OBL-FIELD-OPTIONS`).
- **¿Se prellena?** Una edición casi siempre: `defaults: { operation: <la lectura del registro>, params: { id:
  route.id } }`. Cada campo toma el valor de su ruta en la respuesta; el que no esté empieza vacío
  (`CHK-FORM-DEFAULTS`). Un alta no lleva `defaults`; sus valores fijos van en `default` de cada campo.

- **¿Asistente o varias páginas?** `steps` cuando es **un** envío partido para no abrumar (alta, registro): los
  datos viajan juntos al final y el usuario puede volver atrás. Si cada parte se guarda por su cuenta (perfil,
  luego dirección, luego pago con su propia operación), son páginas o formularios distintos. Cada campo va en un
  paso; los obligatorios, en el paso donde el usuario los entiende.
- **¿Qué archivos y de qué tamaño?** Pregúntalo siempre (`upload.accept`, `upload.maxSize`): sin límites es
  `OBL-UPLOAD-LIMITS`. Si el backend tiene una operación de subida que devuelve un id, `upload.operation` (el
  archivo sube aparte, con progreso, y el formulario envía su referencia); si el archivo viaja con el resto del
  formulario, el cuerpo de su operación debe ser `multipart/form-data`.
- **¿Validar en el servidor?** `validation.remote` solo para lo que la interfaz no puede saber (el email ya
  existe, el código está libre) y si hay una lectura que lo responda; si no existe, es una demanda (`needs`). La
  regla de verdad sigue en el backend: la remota solo avisa antes.
- **¿Avisar al salir?** `unsaved: confirm` en formularios largos o de edición, donde perder lo escrito duele. En un
  filtro o un formulario de dos campos sobra.

## Cómo escribirlos

- `validation.min`/`max` en un `repeater` o un `multiselect` cuentan elementos, no valores.
- `required` en un `repeater` es «al menos una fila»; en un `daterange`, «las dos fechas».
- El `visible` de un `group` vale para todos sus campos: no lo repitas en cada uno.
- Las etiquetas de cada fila de un repeater son las de sus campos; el generador numera las filas («Variantes 2»).
