# Referencia del DSL feel 0.3

Un archivo por pieza. Los JSON Schema completos están en `schema/`; con la extensión YAML de VS Code
(`.vscode/settings.json` ya los asocia) hay autocompletado y validación al escribir.

## URLs de Figma

| URL | Cómo se obtiene | Dónde va |
|---|---|---|
| **Del archivo** `https://www.figma.com/design/<archivo>/<nombre>` | La barra del navegador con el archivo abierto | `design.figma` de la app |
| **De un frame** `https://www.figma.com/design/<archivo>/<nombre>?node-id=12-34` | Seleccionar el frame → clic derecho → **Copy link to selection** | `reference.figma` de páginas, layouts, regiones, modales y secciones |

Se admiten `figma.com/design/…` y el formato antiguo `figma.com/file/…`, con rama (`/branch/<rama>`) o sin ella.
Los prototipos (`figma.com/proto/…`) y FigJam (`figma.com/board/…`) no son referencias de diseño (`SCHEMA`).

## Versión del DSL

`feel` en `app.feel.yaml` dice con qué versión se escribió la app. 0.2 acepta los specs de 0.1 tal cual y añade
los fragmentos, la gramática completa de expresiones y la autenticación (`auth`). `feel migrate [app]` sube el manifiesto a la última versión
que entiende la CLI y reescribe lo que cambie de forma (hasta 0.3, nada más que la versión). 0.3 acepta los specs de
0.2 tal cual y añade lo que una app real necesitó declarar y no podía (`options.default`; lo marcado «DSL 0.3» en
esta referencia). Usar algo de una versión posterior a la que la app declara es el aviso `CHK-DSL-VERSION`, y un
generador anterior a esa versión se niega a generar el diseño en vez de ignorar lo que no entiende.

## `app.feel.yaml`

```yaml
feel: "0.3"
app:
  name: backoffice            # = carpeta specs/backoffice
  title: Backoffice
  version: 0.1.0
design:
  figma: "https://www.figma.com/design/AbC123/Backoffice"   # URL del ARCHIVO, sin node-id
  files:                       # otros archivos, si el diseño llega por entregas (feel design add)
    - { figma: "https://www.figma.com/design/XyZ789/Checkout", scope: "módulo checkout" }
  excluded:                    # frames revisados que NO son parte de la app: no se vuelven a preguntar
    - { figma: "https://www.figma.com/design/AbC123/Backoffice?node-id=90-1", reason: "Login v1, sustituido" }
contracts: [catalog, identity] # contracts/<servicio>/openapi.yaml
theme:
  default: feel-light          # temas de @feel-system/ui
  dark: feel-dark              # solo si el diseño tiene modo oscuro: sin él, la app tiene un solo tema (el claro)
routing:
  layout: main                 # layout por defecto (layouts/main.layout.feel.yaml)
  home: dashboard/overview     # página de '/'
  login: auth/login            # obligatorio si hay páginas authenticated
  notFound: errors/not-found
  forbidden: errors/forbidden  # 403: con sesión, sin el rol o el permiso (sin ella, 404)
  error: errors/server-error   # DSL 0.2: la que se ve cuando una ruta falla (no lee la ruta ni la query)
  redirects:                   # DSL 0.2: direcciones antiguas, sin parámetros
    - { from: /orders, to: sales/order-list }
document:                      # DSL 0.2: la pestaña del navegador
  title: "{page} · Backoffice" # {page}: el título de la página (o su document.title)
i18n:                          # DSL 0.2: idiomas
  default: es                  # el de los textos del spec
  locales: [es, en]            # los que ofrece la app (sin declarar, solo default)
  currency: EUR                # moneda de format: currency (ISO 4217)
  timeZone: Europe/Madrid      # zona de las fechas con formato (sin declarar, la del navegador)
auth:                          # DSL 0.2: quién abre, consulta, renueva y cierra la sesión
  signIn: identity.login       # la que envía el formulario de routing.login
  signOut: identity.logout     # opcional: sin ella, salir solo olvida la sesión en el cliente
  me: identity.getMe           # opcional: quién soy, al arrancar y tras el login
  refresh: identity.refresh    # opcional: renueva el token en un 401; sin ella, un 401 cierra la sesión
  token: { from: accessToken, storage: session }   # session | local | cookie (httpOnly: sin token en el cliente)
  user: { id: id, name: fullName, roles: roles, permissions: permissions }
```

### Autenticación (`auth`)

El formulario de la página de `routing.login` que envía `auth.signIn` abre la sesión: guarda el token
(`token.from` en la respuesta de `signIn` y de `refresh`), pregunta `me` (o lee el usuario de la respuesta de
`signIn`) y vuelve a la página protegida de la que venía (`?redirect`) o, si no, a su `on.success.navigate`.
`user` dice dónde están el id, el nombre, los roles y los permisos en esa respuesta (por defecto `id`, `name` y
`roles`; `permissions` hay que declararlo si algo los exige). Un usuario con sesión y sin el rol o los permisos de
una página va a `routing.forbidden`; sin ella, la página no existe para él.

Quién entra: `roles` (basta uno) y `permissions` (hacen falta todos) en el módulo, la página o la acción; la
página tapa al módulo. Cerrar sesión es la acción `kind: signOut`. Una app 0.1 sin `auth` sigue funcionando
como antes; en 0.2, páginas `authenticated` con `routing.login` y sin `auth` son `OBL-AUTH-SIGNIN`.

### Errores y avisos (`errors`)

```yaml
errors:
  401: signOut                                   # o { toast: Tu sesión ha caducado }
  403: forbidden                                 # forbidden | toast | { toast } | { navigate: <módulo>/<página> }
  5xx: { toast: Algo falló, inténtalo de nuevo }  # error | toast | { toast } | { navigate }
  offline: banner                                # banner | toast | { banner } | { toast }
```

Qué hace la app con un fallo que **ninguna acción recoge** (DSL 0.2): una acción sin `on.error` (su `on.error`
manda) y las lecturas. `403` y `5xx`: `forbidden` lleva a `routing.forbidden`, `error` a `routing.error`,
`{ navigate }` a esa página (sin parámetros de ruta) y `toast` avisa (con el texto común o el suyo). Una lectura que
falla al cargar ya enseña su error: en ella el toast es para lo que falla después (al refrescar); una navegación,
siempre. `401`: la sesión caducó y no se pudo renovar (`auth.refresh`): se cierra y se va a `routing.login` con la
vuelta (`?redirect`); `{ toast }` además lo dice. `offline`: `banner` es un aviso mientras no hay red (en la región
`source: notifications` del layout, si la hay; si no, encima de todo) y `toast`, uno al perderla. Una clave sin
declarar deja lo de siempre: la acción avisa con el texto común y la página que no carga enseña su error.
Atajos sin su página en `routing`, destinos con parámetros y un `401` sin `auth` son `CHK-ERRORS`.

### Feature flags y analítica (`features`, `feature`, `track`)

```yaml
# app.feel.yaml
features:
  - new-checkout                                        # apagada por defecto
  - { id: promo, description: Banner de rebajas, default: true }
# página, sección o acción
feature: new-checkout                                   # se ve solo con ella encendida
feature: { not: new-checkout }                          # solo con ella apagada
track: { event: checkout_started, props: { total: form.total, from: cart } }   # o track: checkout_started
```

Una página con su flag apagada no existe (404) y no sale en la navegación; una sección o una acción, no se ve. Las
flags encendidas son la lista JSON de `localStorage['<app>.features']` si existe (para probar), si no las de la
configuración del build (en feel-react, `VITE_FEATURES=a,b`; en feel-angular, `features` de `src/environments/`; en feel-astro, `FEATURES` en el entorno del servidor), si no las de `default: true`; se leen al cargar.

`track` registra un evento al entrar en la página, al verse la sección o al pulsar la acción; `props` son como
`params` (literales o expresiones de lo que hay en su sitio: `item.*` en una fila, `form.*` en un formulario). El DSL
no nombra proveedor: el proyecto conecta el suyo, y cada evento es además un `CustomEvent('feel:track')` en `window`
con `{ event, props }`. Una flag que no existe es `REF-FEATURE`; un evento con props distintas en dos sitios,
`CHK-TRACK-DUP`.

### Idiomas (`i18n`)

Los textos del spec (títulos, etiquetas, estados vacíos, confirmaciones, toasts, navegación, migas y plantillas de
`document.title`) están en `i18n.default`. Los de cada otro idioma de `locales` van en
`specs/<app>/i18n/<locale>.yaml`, con la misma forma que el diseño:

```yaml
# specs/backoffice/i18n/en.yaml
app:
  title: Backoffice
  document: "{page} · Backoffice"
modules:
  sales:
    title: Sales
    navigation: Sales                    # navigation.label del módulo
    pages:
      order-list:
        title: Orders
        document: "Orders {query.q}"     # los mismos {marcadores} que el original
        sections:
          orders:
            columns: { number: Number, total: Total }
            empty: No orders yet
            rowActions:
              cancel-order: { label: Cancel, confirm: Cancel the order?, success: { toast: Order cancelled } }
```

Las claves son los ids del spec: módulo, página, sección, campo (`fields.<campo>.label`, `placeholder`, `help`,
`options.<valor>`) y acción (su `id` o, sin él, la que se deduce: `delete-product` para `catalog.deleteProduct`,
`go-<página>`, `open-<modal>`, `submit`, `sign-out`, `download-<operación>`). No se escriben a mano:
`feel i18n extract [app] [--locale en]` deja cada archivo al día — conserva lo traducido, deja vacío lo nuevo con
su original como comentario y quita lo que el diseño ya no tiene. Un texto sin traducir es `OBL-I18N-MISSING`;
mientras tanto, la app lo muestra en el idioma por defecto.

La app elige el idioma al cargar (el que el usuario eligió, si no el del navegador, si no `default`) y ofrece un
selector en la cabecera de sus layouts. `currency` y `timeZone` valen para todos los idiomas; con valores
`format: currency` y sin `currency`, `OBL-I18N-CURRENCY`.

### Diseño por entregas

El diseño puede llegar por partes y en varios archivos de Figma. `design.figma` es el archivo principal y
`design.files` los de las demás entregas: `feel design add <url> [--scope …]` los registra (el primero que se
registra pasa a ser el principal). Una página o una sección puede citar un nodo de cualquiera de ellos; de otro
archivo, `CHK-FIGMA-FILE`.

`feel describe <app> --frames` lista, por archivo, los frames que el spec ya cita (páginas, layouts, regiones,
modales, secciones, acciones) y los descartados: lo que una entrega nueva no tiene que volver a inventariar.

### Movimiento (`motion`)

Qué se anima en la app, como intención: las duraciones, las curvas y el código los pone el generador, iguales en todas
las tecnologías. Lo propone `/feel-motion`. Sin declararlo solo se mueve lo que ya traen los componentes de la librería
(modales, menús, avisos, botones), que no se declara (DSL 0.3).

```yaml
# app.feel.yaml
motion:
  level: subtle                  # none | subtle (recomendado) | expressive
  navigation: fade               # none | fade | slide; sin declarar: fade con subtle, slide con expressive
  why: Que se note que se ha cambiado de página
```

```yaml
# una página que entra de otra forma
motion: { enter: slide, why: Se entra en la ficha de un producto }
sections:
  - id: shipping-address
    type: form
    visible: { when: form.delivery, eq: home }
    motion: { enter: fade, why: Aparece al elegir envío a domicilio }
  - id: summary
    type: detail
    motion: { shared: order-summary, why: Es el mismo resumen en todos los pasos }
```

| Clave | Qué hace |
|---|---|
| `level` | `subtle`: 200 ms al entrar y 100 al salir. `expressive`: 300 y 150, con más recorrido. `none`: se decidió no añadir nada. |
| `navigation` | Cómo entra una página al navegar. La cabecera y el menú no se mueven. Cambiar de filtro, de pestaña o abrir un modal con dirección propia no es navegar. |
| `enter` (página) | Esta página entra distinto, se llegue desde donde se llegue. |
| `enter` (sección) | Cómo entra una sección que aparece **después** que su página: la que tiene `visible` o vive en una pestaña. |
| `shared` (sección) | El mismo nombre en una sección de otra página: al navegar entre las dos va de un sitio al otro. |
| `why` | Qué función cumple. Sin ella, `CHK-MOTION-WHY`. |

En una app móvil (`feel-expo`), pasar de pantalla ya tiene la transición de cada plataforma, unida al gesto de volver: solo
la cambian `none` y el `enter` de una página. El `motion` de una sección es, por ahora, solo de la web.

Quien pide a su sistema menos movimiento no ve ninguna de estas transiciones. El movimiento de una sección se aplica por
su `id`: dos páginas con una sección del mismo `id` tienen que declarar el mismo (`CHK-MOTION-ID`).

### Fidelidad visual (`fidelity`)

El front generado lleva una puerta de fidelidad (`npm run design:fidelity`). Compara cada página con su frame de
Figma, sección a sección: presencia y orden, geometría, imágenes, similitud y tipografía de los textos (tamaño,
peso y color). Mide también los modales y las secciones de las pestañas que citan su propio nodo. Cuanto más cite
el spec (`reference.figma` en las secciones, las regiones, los modales y las secciones de las pestañas), más se mide.
La exigencia la decides tú, no el agente que compone las vistas:

```yaml
fidelity:
  level: strict                  # loose (borrador) | default | strict (diseño cerrado)
  similarity: 0.8                # y, si hace falta, umbrales sueltos encima del nivel
  typography: { size: { ratio: 0.05, px: 1 }, weight: 0, color: 0.05 }
  spacing: { edge: 5, gap: 5 }   # px que puede moverse un texto de su borde, y su hueco con el de encima
  widths: [1280, 1024, 768, 390] # anchos a los que nada se desborda (por defecto, estos; [] no lo comprueba)
```

Los valores sueltos son `similarity` y `pageSimilarity` (0–1), `height` (desvío de la altura de la página),
`geometry` (`ratio` y `px`), `typography` (`size`, `weight` y `color`), `spacing` (`edge` y `gap`) y `widths`: a esos anchos la página no se
compara con el frame (suele ser de escritorio), solo se comprueba que no hay scroll horizontal ni secciones fuera de
la ventana. La build lee los frames de Figma con
`FIGMA_TOKEN` (o los de `feel preview --figma`): sin ellos, la página no se mide y la build lo avisa.

**Estados dibujados (`reference.states`, DSL 0.3).** Lo que el diseño dibuja de una sección en otro estado (el menú
de un select abierto, tres servicios elegidos, el aviso ya activado) se declara en la sección, con su nodo y los
pasos que llevan a él, en el orden en que los daría una persona:

```yaml
- id: offer-form
  type: form
  reference:
    figma: https://www.figma.com/design/…?node-id=7103-135050
    states:
      - id: menu-open
        figma: https://www.figma.com/design/…?node-id=12286-177035      # solo el menú
        part: popup
        when: [{ open: Muerte por cualquier causa }]
      - id: three-chosen
        figma: https://www.figma.com/design/…?node-id=12286-177271      # la sección entera en ese estado
        when: [{ check: Educación digital }, { check: Telemedicina }, { check: Contenido digital }]
```

Un paso es `open: <etiqueta>` (abre un control), `press: <etiqueta>` (pulsa una acción), `check: <etiqueta>` (marca
una casilla) o `fill: <etiqueta>` (rellena un campo, con `value` o, si es un select, con su primera opción). La
puerta da los pasos sobre la página (con su pestaña activa o su modal abierto) y compara la sección con el nodo;
con `part: popup`, lo que abre el último paso. Sustituye a una sección `custom` creada solo para colgar ese frame:
las que ya existen siguen valiendo. El menú de un `select` nativo lo pinta el sistema y no se puede medir. Avisos:
`CHK-FIGMA-STATES`.

Si el diseño dibuja el estado también a otro ancho de los que declara la página (`reference.variants`), el estado
lleva sus propias `variants` (`- { width: 393, figma: … }`): a ese ancho se mide contra ese nodo; sin ellas, el
estado solo se mide al ancho principal. Lo mismo vale para la sección de una pestaña.

**Otros anchos (`reference.variants`, DSL 0.3).** Si el diseño dibuja la página también en tablet o en móvil, cada
frame se declara con su ancho, en la página y en las piezas que tienen nodo propio a ese ancho (secciones de primer
nivel, regiones del layout, modales y sus secciones):

```yaml
reference:
  figma: https://www.figma.com/design/…?node-id=12286-177211        # el de escritorio
  variants:
    - { width: 834, figma: "https://www.figma.com/design/…?node-id=12286-177348" }
    - { width: 393, figma: "https://www.figma.com/design/…?node-id=12286-177644" }
```

La puerta compara la app a cada uno de esos anchos con su frame, igual que al principal, y `design:screens` deja una
captura por ancho para la revisión de diseño. Lo que solo se cuenta en `notes` («en móvil el botón va debajo») no lo
mide nadie. Una variante en una sección o un modal cuya página no declara ese ancho es `CHK-FIGMA-VARIANT`. También
lo es un ancho que solo declara la página: a ese ancho se compara su parecido global, que deja pasar márgenes y
espaciados distintos; cada sección se mide (caja, orden, textos) cuando cita su nodo a ese ancho.

## `modules/<módulo>/module.feel.yaml`

```yaml
module: catalog
title: Catálogo
basePath: /catalog             # prefijo de las rutas de sus páginas
layout: main                   # opcional: el del módulo o el de la app
access: authenticated          # public | authenticated
roles: [admin, editor]           # basta uno
permissions: [catalog:read]      # DSL 0.2: hacen falta todos (auth.user.permissions)
navigation: { label: Catálogo, icon: inventory_2, order: 20, page: product-list }
```

`navigation.icon` es un nombre de [Material Symbols](https://fonts.google.com/icons) (`inventory_2`, `shopping_cart`):
un generador móvil lo usa en la pestaña o en el drawer (ver *Móvil*).

## `*.layout.feel.yaml`

```yaml
layout: main
status: ready
reference: { figma: "https://www.figma.com/design/…?node-id=1-2" }
regions:
  - { id: header, type: header, component: navbar }
  - { id: navigation, type: sidebar, component: menu, source: navigation }
  - { id: content, type: outlet }   # exactamente una
```

Tipos de región: `header`, `sidebar`, `footer`, `outlet`, `breadcrumbs`, `custom`. `source: navigation` la llena
con la navegación de los módulos; `source: notifications` (DSL 0.2) es donde va el aviso sin conexión
(`errors.offline: banner`).

Una región puede llevar `actions`, como una sección. Tres cosas solo valen ahí (DSL 0.3):

```yaml
- id: header
  type: header
  actions:
    - { id: products, label: Productos, kind: navigate, to: catalog/product-list, menu: [hats, bags] }   # submenú fijo
    - { id: hats, label: Gorros, kind: navigate, to: catalog/product-list, params: { category: hat } }
    - { id: bags, label: Bolsos, kind: navigate, to: catalog/product-list, params: { category: bag } }
    - id: collections
      label: Colecciones
      kind: navigate
      to: collections/collection-list
      menu: { operation: catalog.listCollections, label: name, to: catalog/product-list, params: { collection: item.id } }
    - { id: search, label: Buscar productos, kind: search, to: catalog/product-list }   # param: q por defecto
    - { id: cart, label: Carrito, kind: navigate, to: storefront/cart, badge: state.cart.items.length,
        total: { list: state.cart.items, sum: [price, quantity], format: currency } }
    - { id: about, label: Sobre nosotros, kind: custom, disabled: true, description: Su página aún no está diseñada. }
```

| Clave | Qué hace |
|---|---|
| `menu` | El submenú de una acción `navigate`: los `id` de otras acciones `navigate` o `link` de la región (se ven dentro, no sueltas) o una lectura, con un elemento por fila (`label` es un campo; `item.<campo>`, la fila). La entrada sigue siendo un enlace a su página: el submenú no la tapa. |
| `kind: search` | Una caja de búsqueda: al enviarla va a `to` con lo escrito en `param` (`q` por defecto), que esa página tiene que leer (`search`, un filtro o un `params` con `in: query`). |
| `total` | Una suma del estado junto a la etiqueta: por cada elemento de `list`, el producto de los campos de `sum`. Se ve también con 0, al revés que `badge`. |

**En una ventana estrecha** (DSL 0.3), `collapse` dice qué hace una región que no cabe:

```yaml
- id: header
  type: header
  collapse: { below: 1024, keep: [logo, cart], into: main-menu }   # sin into, la región tiene su propio panel
  actions:
    - { id: menu, label: Menú, kind: open, to: main-menu }         # abre como panel otra región (o la suya, si se pliega)
```

| Clave | Qué hace |
|---|---|
| `below` | El ancho por debajo del cual se pliega: 640, 768, 1024 o 1280. |
| `keep` | Los `id` de las acciones que siguen a la vista. La acción `open` que abre el panel lo está siempre. |
| `into` | Otra región con acciones donde se ve lo plegado, junto a lo suyo. Sin ella, un panel propio de la región. |

En una cabecera que enseña la navegación de los módulos se pliega esa navegación, y una `sidebar` se pliega entera. Una
acción `kind: open` de un layout abre una región suya como panel, se pliegue o no: con el botón de una región que solo existe
plegada, el botón solo se ve en estrecho. El panel se cierra con Escape, al pulsar fuera y al seguir un enlace. La aceptación
lo prueba a 390 px, y la puerta de fidelidad falla si una cabecera crece en vez de plegarse.

Un destino que aún no está diseñado se declara `kind: custom` con `disabled: true`: se ve deshabilitado, no como un enlace
que no hace nada.

**Los textos sueltos de una región** (DSL 0.3) van en `texts`, cada uno con su id, como en una sección: el copyright de un pie, un
horario, el nombre accesible de una imagen. Se traducen con los demás, y `feel:check` avisa si el layout no los enseña.

```yaml
- id: footer
  type: footer
  texts:
    copyright: Mi tienda © Todos los derechos reservados
    payments: "Medios de pago: Webpay Plus y PayPal"   # el alt de la tira de logos
```

**Qué layout usa una página**: el suyo (`layout` de la página, o `none`), si no el de su módulo (`layout` de
`module.feel.yaml`), si no el de la app (`routing.layout`). El nombre se busca primero entre los layouts del
módulo (`modules/<m>/layouts/`) y después entre los de la app (`layouts/`). `feel describe` muestra el layout
efectivo de cada página, de dónde sale y qué cubre cada layout.

### Móvil (`mobile`)

DSL 0.2. Cómo se navega en un teléfono cuando la app se genera para móvil (`feel-expo`); los generadores web lo
ignoran. Se declara en el layout o, para todos los que tienen una región `source: navigation`, en la app:

```yaml
# app.feel.yaml
mobile: { navigation: tabs }          # tabs | drawer | stack
# un layout
mobile: { navigation: drawer }        # manda sobre el de la app
# un modal de una página
modals:
  - { id: quick-add, kind: drawer, mobile: { presentation: sheet }, sections: [...] }   # modal | sheet | fullscreen
```

- `tabs`: barra de pestañas abajo, una por entrada de la navegación cuya página está en el layout (cada una con
  su pila y botón atrás). Caben 5 y cada pestaña lleva su `navigation.icon`. Una entrada que lleva a otro layout
  no puede ser pestaña (`CHK-MOBILE-TABS`).
- `drawer`: menú lateral con todas las entradas, también las de otros layouts.
- `stack`: pila con cabecera; la navegación de la app no se ve en ese layout.

**Sin declarar** (heurística): un layout sin región `source: navigation`, o sin entradas, es `stack`; si todas sus
entradas llevan a páginas del propio layout y son entre 2 y 5, `tabs`; si alguna lleva a otro layout o pasan de
5, `drawer`; con una sola, `stack`. `feel describe` muestra la que sale para cada layout.

Un modal en el móvil: `sheet` si su `kind` es `sheet` o `drawer` (en un teléfono no cabe un panel lateral),
`modal` si no; `mobile.presentation` lo cambia (`fullscreen`: toda la pantalla).

**Notificaciones push** (`mobile.push`, solo en la app): la app pide permiso, obtiene el token del dispositivo y
lo registra en el backend; tocar una notificación abre la ruta de su `data.url` (`/orders/42`), con las mismas
guardas que un enlace.

```yaml
mobile:
  push:
    register: notifications.registerDevice     # escritura; su cuerpo JSON lleva token (y platform, si lo declara)
    unregister: notifications.unregisterDevice # opcional: al cerrar la sesión; token en la ruta ({token}) o en el cuerpo
    ask: signIn                                # signIn (por defecto con auth) | launch (por defecto sin auth) | manual
```

`manual`: lo pide una pantalla cuando tiene sentido (tras una compra, en ajustes), no el generador. El registro
tiene que existir en un contrato (real o provisional): `CHK-MOBILE-PUSH` vigila que sea una escritura que recibe
`token`.

## `modules/<módulo>/pages/<página>.page.feel.yaml`

```yaml
page: product-edit
title: Editar producto
document: { title: "Editar {item.name}" }                # DSL 0.2: título del documento (por defecto, title)
breadcrumb: { label: Editar producto, from: item.name }  # DSL 0.2: su miga (por defecto, title)
status: ready                  # draft | review | ready
route: /:id/edit               # relativa al módulo → /catalog/:id/edit
params: [{ name: id }]
reference:
  figma: "https://www.figma.com/design/…?node-id=12-345"
  image: ./product-edit.png    # relativa al archivo
sections:
  - id: product-form
    type: form
    operation: catalog.updateProduct      # <servicio>.<operationId>
    params: { productId: route.id }
    fields:
      - { name: name, label: Nombre, widget: input, required: true }
      - { name: price, label: Precio, widget: input, type: number, validation: { min: 0 } }
      - name: categoryId
        label: Categoría
        widget: select
        options: { operation: catalog.listCategories, value: id, label: name }
    actions:
      - { label: Guardar, kind: submit, style: btn-primary }
      - { label: Cancelar, kind: navigate, to: catalog/product-list, style: btn-ghost }
    on:
      success: { toast: Producto guardado, navigate: catalog/product-list }
      error: { alert: No se pudo guardar el producto }
```

### Documento y migas

DSL 0.2. `document.title` de la página es una plantilla con `route.*`, `query.*` e `item.*`, y entra en la de la app
en lugar de `{page}`. `item.*` es el **registro de la página**: la lectura del primer `detail` o `stats` de primer
nivel o, si no hay, la de `defaults` del primer formulario (`REF-EXPR` si no carga ninguno; `CHK-DETAIL-FIELD` si
el campo no está en su respuesta).

Las migas se pintan en la región `breadcrumbs` de un layout: son las páginas cuya ruta es un prefijo de la de la
página (`/catalog` → `/catalog/:id` → `/catalog/:id/edit`), de la más corta a ella. Cada una con su `breadcrumb`
(texto, o `label`), o su `title`; la actual, con el valor de `breadcrumb.from` cuando lo tiene.

### Modales, drawers y subrutas

DSL 0.2. Un modal es `kind: modal` (centrado, por defecto), `drawer` (panel lateral) o `sheet` (desde abajo). Con
`route`, tiene dirección propia relativa a la de la página: se abre por URL (un enlace, compartible), el botón atrás
lo cierra y sus secciones leen sus parámetros como `route.*`. La acción que lo abre los da en `params` (o salen de la
ruta de la página o del campo de la fila que se llama igual).

```yaml
modals:
  - id: order-preview
    title: Pedido
    kind: drawer
    route: preview/:orderId              # /orders/preview/42
    sections:
      - { id: order, type: detail, operation: orders.getOrder, params: { id: route.orderId }, fields: [...] }
# en una fila
- { label: Vista rápida, kind: open, to: order-preview, params: { orderId: item.id } }
```

Todo modal tiene un disparador: una acción `kind: open`, su `route` o, si lo abre otra cosa (un temporizador de
inactividad, un evento, la respuesta de una operación), su `notes` lo dice (`CHK-MODAL-OPENER`):

```yaml
modals:
  - id: keep-session-alive
    title: Mantén tu sesión activa
    notes: Se abre tras 5 minutos sin actividad del usuario; «Seguir en línea» lo cierra y reinicia el temporizador.
    sections: [...]
```

Una sección `tabs` de primer nivel con `routed: true` lleva cada pestaña, salvo la primera, en su subruta
(`/orders/42/history`); sin ella, la pestaña activa va en un search param. Una subruta no puede tener la forma de
otra ruta (`CHK-MODAL-ROUTE`).

### Secciones

| `type` | Para qué | Claves propias |
|---|---|---|
| `form` | Capturar y enviar | `fields` (obligatorio), `operation` (la que envía), `on` |
| `table` | Colección en columnas | `columns` (obligatorio), `operation` (la que carga), `filters`, `search`, `sort`, `pagination`, `rowLink`, `rowActions`, `selection`, `bulkActions`, `empty` |
| `list` · `cards` | Colección en filas o tarjetas | `item` (title, subtitle, image, badge, meta: campos sueltos, o con su formato, `{ field: price, format: currency }`, DSL 0.3; `titleHidden: true` si el diseño no dibuja el título, DSL 0.3; en el móvil se sigue viendo), `filters`, `search`, `sort`, `pagination`, `rowLink`, `rowActions`, `empty` |
| `detail` | Un registro | `operation`, `fields` (con `widget: text` y `format`; `labelHidden: true` si el diseño no dibuja la etiqueta, DSL 0.3) |
| `stats` · `chart` | Métricas | `operation`, `fields` |
| `hero` · `content` | Texto estático que se lee en pantalla | `content` (el texto tal cual se ve, nunca una nota) |
| `tabs` | Agrupar secciones | `tabs: [{ id, label, sections }]`, `detail` en una pestaña (DSL 0.3: una segunda línea bajo su etiqueta, como un precio; la pestaña se sigue llamando como su `label`. Un texto fijo, o un dato de una lectura: `detail: { operation: catalog.getProduct, params: { code: vida-plus }, field: basePremium, format: currency, text: "{value} al mes" }`; un precio que el backend puede cambiar no se escribe en el spec), `routed` (DSL 0.2: cada pestaña salvo la primera es una subruta, `/<página>/<id>`) |
| `custom` | Lo que el generador no sabe deducir, y los bloques visuales sin datos ni texto propio (tira de logos, mosaico o galería editorial, fotos de redes) | `description`, `notes`, `operation` (una lectura: sus datos), `params`, `empty` |

Un `custom` con `operation` de lectura conserva lo que sí se puede deducir: el generador escribe su carga, sus textos y
sus `actions`, y la aceptación comprueba su error, su `empty` y sus acciones. Solo su aspecto queda por escribir. Si lo
que cambia es la forma y no los datos, mira antes si es una `list`, `cards` o `detail` con una vista propia. Lo que
escribe (una mutación) va en `actions`, no en `operation`. Su `id` no se repite en otra página del módulo.

Todas admiten `title`, `description`, `reference` (el nodo de Figma de la sección), `component` (componente de
`@feel-system/ui` sugerido), `actions` y `notes`. `title`, `content` y las `label` son **textos de la pantalla**: el
front los pinta y la aceptación los busca. Lo que es para el agente (qué hay, cómo se ve, de dónde salen las
imágenes) va en `description` y `notes`, que no se pintan:

```yaml
- id: brands
  type: custom                     # una tira de logos: visual, sin datos ni texto propio
  description: Tira de 5 logos de marcas, en línea y centrados verticalmente.
  reference: { figma: "https://www.figma.com/design/…?node-id=505-815" }
  notes: Logos estáticos exportados de Figma (feel figma export).
``` Las que leen datos, también `refresh`, `cache` y `realtime` (DSL 0.2,
*Datos vivos y caché*).

### `needs`: datos que aún no ofrece ningún contrato

Una sección (o una acción `kind: operation`) que necesita datos para los que **todavía no hay endpoint** declara
su demanda en lugar de `operation` (las dos a la vez son `SCHEMA`):

```yaml
- id: review-form
  type: form
  needs:
    service: reviews                       # a quién se le pide, si se sabe (puede no existir aún)
    description: Publicar una reseña de un producto
    input: [productId, rating, comment]    # lo que envía la interfaz
    output: [id, createdAt]                # lo que necesita recibir
  fields:
    - { name: rating, widget: rating, required: true }
    - { name: comment, widget: textarea }
  on:
    success: { toast: Gracias por tu reseña }
    error: { alert: No se pudo publicar }
```

El resto de la sección se diseña igual. Cada `needs` es un pendiente `OBL-DATA-NEED`: la app es válida, pero
no pasa `--ready` hasta que llega el contrato. `feel needs` agrupa las demandas por servicio en
`specs/<app>/API-NEEDS.md` para el equipo de backend (si es keel, la entrada de `/keel-design`), y `/feel-sync-contract`
las sustituye por su `operation` cuando el contrato se importa. El acceso (lectura o escritura) se deduce del
tipo: `form` y las acciones escriben; el resto lee.

**Contrato provisional.** Si el front no puede esperar al backend, `feel contract fake <servicio>` deriva de las
demandas de ese servicio un `contracts/<servicio>/openapi.yaml` **provisional** (`info.x-feel-provisional: true`):
una operación por demanda, con los campos que la sección envía y muestra, y en cada una `x-feel-need` con la
demanda de la que sale. Cada `needs` pasa a su `operation`, la app pasa `--ready` (con el aviso
`CHK-CONTRACT-PROVISIONAL`) y el front se genera contra mocks. Ese contrato es también la propuesta para el
backend. Cuando llega el real, `/feel-sync-contract` lo sustituye y remapea las operaciones.

**Ejemplos por parámetros.** Una operación que responde distinto según lo que se le pide (las opciones de cada
cobertura, el detalle de cada código) declara un ejemplo con nombre por caso, con los valores de los parámetros
(de ruta o de query) a los que responde en `x-feel-params`. Los mocks, en el navegador y en la aceptación, eligen el
que casa con la petición (el más concreto) y, si ninguno, el ejemplo general (`example`, o un ejemplo con nombre sin
`x-feel-params`):

```yaml
responses:
  "200":
    content:
      application/json:
        examples:
          general: { value: [] }
          death: { x-feel-params: { coverageCode: death-any-cause }, value: [{ code: a, label: "$30.000.000" }] }
          funeral: { x-feel-params: { coverageCode: funeral-aid }, value: [{ code: b, label: "$5.000.000" }] }
```

`feel validate` avisa (`CHK-EXAMPLE-PARAMS`) si el diseño lee una operación con valores fijos distintos y el contrato
no da un ejemplo para ellos, y si un ejemplo nombra un parámetro que la operación no tiene.

**Ejemplos del diseño.** `feel contract examples <servicio>` (con `FIGMA_TOKEN`) lee de Figma el frame de cada
colección (`cards`, `list`, `table`) que use una operación del provisional y lleva su contenido al `example` de
la respuesta: un registro por tarjeta o fila, con sus textos repartidos entre los campos que la sección muestra
(`item` o `columns`) según su tipo en el contrato, y las imágenes renderizadas en `contracts/<servicio>/media/`
(el campo vale `media/<archivo>`). Los mocks, la aceptación y las capturas del front enseñan así lo mismo que el
frame. Revisa con el diseñador lo que salió; repetirlo rehace los ejemplos. Un contrato real no se toca.

**Recursos estáticos.** Lo que el frame enseña y no es dato (logos, fotos editoriales, iconos, decoración) no se
declara en el spec: lo dibuja la vista. `feel figma export <url-con-node-id>… --out <carpeta> [--format png|jpg|svg]`
(también `feel-react figma export`) los renderiza desde Figma, con el token del entorno o del `.env` del workspace.

### Acciones

| `kind` | Requiere | Hace |
|---|---|---|
| `submit` | — | Envía el formulario de la sección |
| `navigate` | `to: <módulo>/<página>` | Va a otra página (`params` para los de ruta) |
| `operation` | `operation` o `needs` | Llama a una operación (`params`, `confirm`, `on`; en `rowActions`, `optimistic`: ver *Datos vivos y caché*) |
| `open` | `to: <id de modal>` | Abre un modal de `modals` de la página |
| `link` | `to: <url>` | Abre una URL externa |
| `custom` | — | Lógica que escribe el agente (descríbela en `description`) |
| `signOut` | — | Cierra la sesión (`auth.signOut`) y vuelve a `routing.login` (DSL 0.2) |
| `set` · `add` · `remove` | `to: state.<estado>.<campo>` | Cambian el estado de cliente (DSL 0.2): ver *Estado de cliente* |
| `download` | `operation` (una lectura) | Guarda lo que devuelve como archivo: `filename` (por defecto, el id de la sección) y `format` (por defecto, la extensión del tipo de la respuesta); manda el nombre del servidor (`Content-Disposition`) (DSL 0.2) |

`access` (roles, basta uno) y `permissions` (todos) limitan quién ve una acción.

`confirm` pregunta antes de ejecutar: un texto (el mensaje) o, en DSL 0.2, un objeto:

```yaml
confirm: { title: Borrar producto, message: No se puede deshacer, tone: error, confirmLabel: Borrar, cancelLabel: Volver }
```

`message` es obligatorio; `title`, `confirmLabel` y `cancelLabel`, por defecto los comunes; `tone` (`default`,
`warning`, `error`), por defecto `error` en un `DELETE`. Sin `on.error`, un fallo sigue la política `errors` de la app.

Cualquier acción admite `reference.figma`: el nodo de su botón o enlace en el frame, para que `feel preview --figma`
pinte el call to action sobre él.

### Expresiones

Un valor de `params` (de una sección, una acción, un `on.*` o unas `options`) es un literal o una expresión
`<raíz>.<nombre>`; el nombre admite puntos (`item.category.name`). Las condiciones (`when`) usan la misma
gramática. Cada raíz solo vale donde hay de dónde leerla; fuera de su sitio es `REF-EXPR`:

| Raíz | Qué lee | Dónde vale |
|---|---|---|
| `route.<param>` | Un parámetro de la ruta de la página | En toda la página, si la ruta tiene `:<param>` |
| `query.<param>` | Un search param de la URL (se añade a los de la página) | En toda la página |
| `item.<campo>` | La fila de una colección | En `rowActions` (y sus `on`) y en los `params` de `rowLink` |
| `form.<campo>` | Los valores del formulario | En una sección `form`, con un campo suyo: su `params` y su `on` (al enviar), sus condiciones y las `options.params` de sus campos (no el propio campo) |
| `selection.ids` | Las filas seleccionadas de una tabla (su id) | En los `params` de `bulkActions` (DSL 0.2) |
| `session.<id\|name\|roles\|permissions>` | El usuario de la sesión | En toda la página, si la app declara `auth` (`permissions`, con `auth.user.permissions`) |
| `state.<estado>.<campo>` | El estado de cliente declarado (`.length` de una lista: cuántos tiene) | En condiciones, `params` de acciones y formularios y `value`, si el módulo ve ese estado (no en los `params` de una lectura ni en `options`); lo que no existe es `REF-STATE` (DSL 0.2) |
| `env.*` | Configuración | Reservada: aún no hay de dónde leerla |

### Condiciones

`visible`, `disabled`, `readonly` y `required` aceptan `true`/`false` o una condición (DSL 0.2): una comparación
sobre una expresión, combinable con `all`, `any` y `not`.

```yaml
fields:
  - { name: type, widget: select, options: [{ value: person, label: Particular }, { value: business, label: Empresa }] }
  - name: vatId
    widget: input
    visible: { when: form.type, eq: business }     # oculto no se valida ni se pinta
    required: { when: form.type, eq: business }
  - { name: country, widget: select, options: { operation: geo.listCountries, value: code, label: name }, reset: [province] }
  - name: province
    widget: select
    options: { operation: geo.listProvinces, params: { country: form.country }, value: code, label: name }
actions:
  - label: Aprobar
    kind: operation
    operation: orders.approveOrder
    visible: { all: [{ when: session.permissions, has: "orders:approve" }, { when: item.status, eq: pending }] }
```

| Operador | Se cumple si la expresión… |
|---|---|
| `eq` / `ne` | es (no es) ese valor; los valores del formulario se comparan como texto |
| `in` | es uno de la lista |
| `has` | es una lista que lo contiene (`session.roles`, `session.permissions`) |
| `empty` | está vacía (`true`) o no (`false`) |

| Dónde | Claves | Raíces |
|---|---|---|
| Campo de un formulario | `visible`, `disabled`, `readonly`, `required` | `form`, `session`, `route`, `query` (`required`: solo `form` y `session`) |
| Campo de `detail`/`stats` | `visible` | `session`, `route`, `query` |
| Sección, columna, pestaña | `visible` | `session`, `route`, `query` (una sección oculta no carga sus datos) |
| Acción | `visible`, `disabled` | las de su sitio: `item` en `rowActions`, `form` en las de un formulario |

**Campos que dependen de otros.** Unas `options` con `form.<campo>` en sus `params` se cargan con ese valor y el
campo espera desactivado mientras falte. `reset: [campos]` vacía esos campos cuando este cambia (el select
dependiente no se queda con una opción que ya no existe). Un campo obligatorio que está oculto no bloquea el envío.

**La opción que llega elegida (DSL 0.3).** Cuando son los datos quienes dicen cuál es la opción de entrada (el valor
asegurado por defecto, el plan recomendado), `options.default` nombra el campo booleano de cada opción que la marca:

```yaml
- { name: plan, widget: select, options: { operation: plans.listPlans, params: { audience: person }, value: code, label: name, default: recommended } }
```

El campo empieza con esa opción y ese es su valor inicial: no cuenta como un cambio sin guardar. Si algo prellena
el formulario (`defaults`), manda lo prellenado. Solo vale con opciones de una operación cuyos parámetros no
dependen de otro campo (`CHK-OPTIONS-DEFAULT`): las que esperan a otro campo llegan después que el formulario.

**Lo que se guarda de la opción elegida (DSL 0.3).** Un campo guarda el `value` de su opción. Si hace falta algo más de
ella (la talla que enseña el carrito, además del id de la variante), `options.set` rellena otros campos del formulario,
normalmente `hidden`: a la izquierda el campo, a la derecha el campo de la opción.

```yaml
- { name: variantId, label: Talla, widget: radio, options: { operation: shop.listSizes, params: { color: form.color }, value: variantId, label: size, set: { size: size } } }
- { name: size, widget: hidden }
```

Se rellenan al elegir, también con la opción que llega elegida, y se vacían si no hay nada elegido. No lo dejes en
`notes`: declarado, sale hecho, y la aceptación comprueba que lo elegido se ve en la lista a la que se añade
(`CHK-OPTIONS-SET`).

**Vaciar el formulario al enviarlo (DSL 0.3).** Un formulario que sigue en la página tras enviarse (un boletín, una nota) vuelve a
sus valores de partida con `reset`:

```yaml
on:
  success: { toast: Gracias por suscribirte, reset: true }
  error: { alert: No se pudo enviar }
```

Solo en el `on.success` de un formulario con operación (`CHK-FORM-RESET`). No lo dejes en `notes`: declarado, sale hecho y la
aceptación lo comprueba.

### Formularios avanzados

DSL 0.2: campos compuestos, búsqueda y el prellenado de una edición.

```yaml
- id: product-form
  type: form
  operation: catalog.updateProduct
  params: { id: route.id }
  defaults: { operation: catalog.getProduct, params: { id: route.id } }   # prellena: cada campo, de la respuesta
  fields:
    - { name: tags, label: Etiquetas, widget: multiselect, options: [{ value: new, label: Novedad }] }
    - name: dimensions                 # group: un objeto → dimensions.width, dimensions.height
      label: Medidas
      widget: group
      fields:
        - { name: width, label: Ancho, widget: input, type: number }
        - { name: height, label: Alto, widget: input, type: number }
    - name: variants                   # repeater: una lista de objetos, una fila por elemento
      label: Variantes
      widget: repeater
      validation: { min: 1, max: 5 }   # cuántas filas
      fields:
        - { name: sku, label: SKU, widget: input, required: true }
    - { name: availability, label: Disponibilidad, widget: daterange }   # { from, to }
    - name: relatedId
      label: Producto relacionado
      widget: combobox
      options: { search: catalog.searchProducts, value: id, label: name }   # lo escrito va en ?q=
```

| Widget | Valor | Notas |
|---|---|---|
| `group` | un objeto | Sus `fields` llevan el nombre relativo (`width` → `dimensions.width`) y heredan su `visible`, `disabled` y `readonly`. Admite fragmentos (`use:`). |
| `repeater` | una lista de objetos | Sus `fields` son los de cada fila: campos simples (`input`, `textarea`, `select`, `checkbox`, `toggle`, `hidden`), sin condiciones ni `reset`. `validation.min`/`max` cuentan filas; `required` es al menos una. |
| `multiselect` | una lista de valores | `options` fijas o de una operación; `validation.min`/`max` cuentan valores. |
| `daterange` | `{ from, to }` | `to` no puede ser anterior a `from`; `required` pide los dos. |
| `combobox` | un valor | Un select en el que se escribe: con `options` fijas o de una operación filtra lo que hay; con `options.search` busca en el servidor (parámetro de query `q`). |

**Archivos y validación remota.**

```yaml
- name: email
  widget: input
  type: email
  validation:
    remote: { operation: identity.checkEmail, message: Ese email ya existe }   # 2xx vale, 4xx no
- name: avatar
  widget: file
  upload: { operation: media.upload, accept: "image/*", maxSize: 2MB }        # el formulario envía su id
```

| Clave | Qué hace |
|---|---|
| `upload.accept` · `upload.maxSize` | Qué archivos admite (como el atributo `accept`) y el tamaño máximo de cada uno (`500KB`, `2MB`). Sin ninguno de los dos es `OBL-UPLOAD-LIMITS`. |
| `upload.operation` | El archivo se sube aparte, con progreso, a esa operación (`multipart/form-data` con una propiedad `format: binary`); el campo guarda `upload.value` de su respuesta (por defecto `id`). Sin ella, el archivo viaja en el cuerpo del formulario, que entonces debe ser `multipart/form-data`. |
| `upload.multiple` | Varios archivos: el valor es una lista. |
| `validation.remote` | Una lectura que recibe el valor en un parámetro de query (`param`; por defecto el que se llama como el campo o el único que tenga): un 2xx es válido, un 4xx muestra `message`. Sin servidor (red, 5xx) se da por válido: el envío se comprueba otra vez allí. |

**`steps`** (en un `form`): un asistente por pasos. Cada campo de primer nivel va en un paso (`CHK-FORM-STEP`);
«siguiente» valida solo los campos del paso, el paso va en la URL y el formulario se envía en el último.

```yaml
- id: signup
  type: form
  operation: identity.register
  unsaved: confirm                     # salir con cambios sin enviar pide confirmación
  steps:
    - { id: account, title: Cuenta, fields: [email, password] }
    - { id: profile, title: Perfil, fields: [name, address] }
```

**`unsaved: confirm`** (en un `form`): salir de la página (a otra ruta) con cambios sin enviar pide confirmación,
y el navegador avisa al cerrar la pestaña. Tras un envío correcto no se pregunta. Con `confirm` pregunta con el
texto general de la app; si el diseño dibuja su propia pregunta (DSL 0.3), se declara como el `confirm` de una acción:

```yaml
unsaved:
  title: ¿Seguro que quieres volver atrás?
  message: Si vuelves atrás, se pierde la personalización que hiciste.
  confirmLabel: Volver                 # el botón que sale de la página
  cancelLabel: Continuar proceso       # el que se queda
  reference:                           # el frame del diálogo: la puerta de fidelidad lo compara
    figma: https://www.figma.com/design/…?node-id=12286-178068
```

Con `reference`, la puerta cambia un campo de la sección, sale por una de sus acciones `navigate` y compara el
diálogo que se abre con su nodo. Si la sección no tiene con qué (ninguna acción navega), `reference.when` da los
pasos, como los de un estado dibujado (el último, el que sale); y `reference.variants`, su nodo a otros anchos.
Avisos: `CHK-FIGMA-STATES`.

Abrir un modal o una pestaña con dirección propia de la misma página no es salir: no pregunta. Y un formulario dentro
de una pestaña conserva lo escrito al pasar a otra.

**`texts`** (DSL 0.3, en cualquier sección): los textos que la sección enseña y que no son de ningún campo, columna
ni acción (un aviso, una leyenda, la cabecera de una columna propia, un contador), cada uno con su id en camelCase.
Van al catálogo de textos con los demás, traducidos como ellos, y la vista los toma de ahí en vez de escribirlos. El
`feel:check --complete` del proyecto falla si una vista no usa alguno. Un recuento («{from}-{to} de {total}») sale de
`pagination.total`, que la lógica generada da si la respuesta lo trae (`total`, `totalItems`, `totalElements`…):

```yaml
texts:
  servicesLeft: Tienes {left}/3 servicios por seleccionar
  totalPerMonth: al mes IVA incluido
```

**`defaults`** (en un `form`): la lectura que prellena el formulario antes de pintarlo. Cada campo toma el valor de su
ruta en la respuesta (`dimensions.width`); el que no está empieza vacío. Sus `params` leen `route.*`, `query.*` y
`session.*`.

### Colecciones avanzadas

DSL 0.2: ordenar, buscar, paginar y entrar en un elemento de una `table`, `list` o `cards`. Su estado vive en la URL (se
puede compartir y el botón atrás lo deshace) y llega a la lectura como parámetros de query.

```yaml
- id: products
  type: table
  operation: catalog.listProducts
  sort: { default: -createdAt }         # sort.param: por defecto el del contrato (sort, sortBy, orderBy…)
  search: { param: q, live: true }      # una caja de búsqueda; live: mientras se escribe
  rowLink: catalog/product-detail       # un clic en una fila lleva a su página (:id de item.id)
  pagination: { mode: infinite, pageSize: 20, cursor: { next: nextCursor } }   # o pages, o por número
  columns:
    - { field: name, label: Nombre, sortable: true }
    - { field: price, label: Precio, format: currency, sortable: true }
```

| Clave | Qué hace |
|---|---|
| `sort` | El orden de la colección: `default` (`name` ascendente, `-name` descendente), `param` (el parámetro de query que lo recibe; por defecto el que el contrato tenga de `sort`, `sortBy`, `orderBy`, `order_by` u `ordering`) y `format` (`signed`: `-price`, por defecto · `colon`: `price:desc` · `comma`: `price,desc`). En la URL va siempre como `-price`, en `<sección>Sort`. |
| `columns[].sortable` | La cabecera de la columna ordena por ella (y vuelve a pulsarla, al revés). Una tabla con columnas `sortable` ordena aunque no declare `sort`. |
| `search` | Una caja de búsqueda sobre la colección: lo escrito va al search param y al parámetro de query `param` (por defecto `q`). `live: true` busca mientras se escribe, tras una pausa; si no, al pulsar Intro. `label` y `placeholder`, sus textos (por defecto, el texto común de buscar). |
| `pagination` | `none`, `pages` (anterior / siguiente; la página va en la URL, en `<sección>Page`) o `infinite` (al llegar al final se cargan más y se añaden). Como objeto: `mode`, `pageSize` (va en `sizeParam` si el contrato lo tiene, y sin el total de páginas decide cuándo no hay más), `param` y `sizeParam` (por defecto los del contrato: `page`/`pageNumber`/`page_number` y `size`/`pageSize`/`page_size`/`limit`/`perPage`/`per_page`) y `cursor: { param, next }` (solo `infinite`: el parámetro que recibe el cursor, por defecto `cursor`, y dónde viene el siguiente en la respuesta; vacío o `null`, no hay más). |
| `rowLink` | La página a la que lleva un clic en un elemento: `<módulo>/<página>`, o `{ to, params }` con `item.<campo>`. Los parámetros de ruta que no se declaran salen del campo de la fila que se llama igual. En el DSL 0.3, también un modal de la página con su propia `route`: `{ modal, params }`. El enlace se llama como el elemento: si el diseño no dibuja un botón «Ver», no declares uno en `rowActions`. |

**Selección, acciones masivas y columnas** (solo `table`):

```yaml
- id: orders
  type: table
  operation: orders.listOrders
  selection: multiple                   # single | multiple: una casilla por fila
  bulkActions:                          # se ven en una barra mientras hay filas seleccionadas
    - { label: Archivar, kind: operation, operation: orders.archiveOrders, params: { ids: selection.ids },
        confirm: ¿Archivar los pedidos seleccionados?, on: { success: { toast: Archivados, reload: true } } }
  actions:
    - { label: Exportar, kind: download, operation: orders.exportOrders, format: csv }
  columns:
    - { field: number, label: Número }
    - { field: internalNotes, label: Notas, hidden: true, toggleable: true }   # oculta; el usuario la puede mostrar
```

| Clave | Qué hace |
|---|---|
| `selection` | Las filas se pueden seleccionar (`single` o `multiple`, con una casilla para todas). La selección es de la página: se vacía tras una acción masiva correcta. |
| `bulkActions` | Acciones `operation`, `download` o `custom` sobre las filas seleccionadas; `selection.ids` son sus ids. Borrar sin `confirm` es `OBL-BULK-CONFIRM`. |
| `columns[].hidden` · `toggleable` | `hidden` empieza oculta (sin `toggleable`, no se ve nunca); `toggleable` la pone en el menú de columnas, y lo que elige el usuario se recuerda en su navegador. |

Cambiar el orden o la búsqueda vuelve a la primera página. Si el contrato no tiene dónde recibirlos
(`CHK-SORT-PARAM`, `CHK-SEARCH-PARAM`, `CHK-PAGINATION`), el generador deja el estado en la URL y un `TODO(feel)` para ordenar o
filtrar en el cliente.

### Datos vivos y caché

DSL 0.2: cuándo se vuelve a pedir lo que lee una sección (`table`, `list`, `cards`, `detail`, `stats`, `chart`)
y qué cambia al momento, sin esperar al servidor.

```yaml
- id: live-orders
  type: table
  operation: orders.listOrders
  refresh: { every: 30s, onFocus: true }    # cada 30 s y al volver a la pestaña
  cache: { fresh: 1m }                      # durante 1 min no se vuelve a pedir al entrar o al volver
  realtime: { sse: /events/orders, invalidates: [orders.getOrderStats] }
  rowActions:
    - { label: Marcar enviado, kind: operation, operation: orders.shipOrder, params: { id: item.id },
        optimistic: { set: { status: shipped } }, on: { success: { toast: Enviado }, error: { toast: No se pudo marcar } } }
```

| Clave | Qué hace |
|---|---|
| `refresh` | `every`: cada cuánto se vuelve a pedir mientras la página está a la vista (`30s`, `1m`; también `ms` y `h`). `onFocus`: al volver a la pestaña, si los datos ya no están frescos. |
| `cache.fresh` | Cuánto tiempo valen los datos sin volver a pedirlos (por defecto, lo que decida el generador: 30 s en feel-react). |
| `realtime` | Un flujo de eventos del servidor (SSE) en `sse`, relativo a la URL base de la API: cada evento (del tipo `event`, por defecto los que no lo llevan) vuelve a pedir la sección y las lecturas de `invalidates`. El evento avisa; los datos se piden con la operación de siempre. |
| `optimistic` | En una acción `operation` de `rowActions`: la fila cambia al momento y vuelve como estaba si el servidor falla (y se avisa con `on.error`). `true`: un `DELETE` la quita y, si no, se le ponen los campos del cuerpo que envía la acción · `{ remove: true }`: la quita · `{ set: { campo: valor } }`: le pone esos valores. Al terminar, la sección se vuelve a pedir. |

Sin `refresh`, `cache` ni `realtime`, los datos se piden al entrar y tras un `reload`. El sondeo y el flujo no se
duplican en la vista: los generadores los cablean en la lectura de la sección.

### Estado de cliente

DSL 0.2: lo que la interfaz recuerda y no es del servidor (un carrito, unas preferencias). Se declara en
`app.feel.yaml` (vale en toda la app) o en `module.feel.yaml` (solo en las páginas y layouts del módulo):

```yaml
# app.feel.yaml
state:
  - id: cart                     # state.cart en las expresiones (camelCase)
    persist: local               # none (por defecto): se pierde al recargar · session · local
    shape: { items: [{ productId: string, name: string, price: number, quantity: number }] }

# una colección que lo pinta
- id: lines
  type: table
  source: state.cart.items       # las filas, en lugar de una operation
  columns: [{ field: name, label: Producto }, { field: quantity, label: Cantidad }]
  empty: Tu carrito está vacío
  actions:
    - { label: Vaciar, kind: set, to: state.cart.items, visible: { when: state.cart.items, empty: false } }
  rowActions:
    - { label: Quitar, kind: remove, to: state.cart.items, key: productId, value: item.productId }

# en otra página
rowActions:
  - { label: Añadir al carrito, kind: add, to: state.cart.items, key: productId, increment: quantity,
      value: { productId: item.id, name: item.name, price: item.price, quantity: 1 } }
actions:
  - { label: Carrito, kind: navigate, to: storefront/cart, badge: state.cart.items.length }
```

| Clave | Qué hace |
|---|---|
| `shape` | Los campos y su tipo: `string`, `number`, `boolean`, un objeto con los suyos o una lista (`[string]`, `[{ … }]`). Empieza vacío: `""`, `0`, `false`, `[]`. |
| `kind: set` | Pone `value` en `to`; sin `value`, lo vacía. |
| `kind: add` | Añade `value` a la lista `to`; con `key`, reemplaza el elemento que tenga la misma (no se repite). |
| `increment` | En un `add` con `key` (DSL 0.3): el campo `number` que se suma al del elemento que ya está, en vez de reemplazarlo; los demás toman el valor nuevo. Sin él, volver a añadir una línea con 3 unidades la deja en 1. |
| `kind: remove` | Quita de la lista `to` lo que valga `value`; en una lista de objetos, el elemento cuyo `key` vale `value`. |
| `value` | Un literal, una expresión o, para un objeto, un objeto de ellos (lo que falte, vacío). |
| `badge` | En cualquier acción: un número del estado junto a la etiqueta (`.length` de una lista o un campo `number`); con 0 no se ve. |
| `source` | En `table`, `list` y `cards`: las filas son esa lista del estado (no lleva `operation`, `params`, paginación, orden, búsqueda, filtros, selección ni datos vivos). |

En un formulario, `value` lee sus campos (`form.<campo>`): elegir talla y color y agregar al carrito no necesita
`operation`. La acción no valida el formulario: `disabled` dice cuándo falta algo (`{ when: form.size, empty: true }`).

Las acciones de estado admiten `confirm` y `on.success` (toast, navigate). Lo que da el servidor no se copia aquí:
es de su lectura (`CHK-STATE-SERVER`).

## Fragmentos

Un grupo de campos o de secciones que varias páginas repiten (una dirección, un resumen) se escribe una vez en
`specs/<app>/fragments/<fragmento>.fragment.feel.yaml` (`feel add fragment <fragmento> [--sections]`) y se usa con
`use:`. Cuándo extraer uno: `references/fragments.md` de `/feel-design`.

```yaml
# fragments/address.fragment.feel.yaml
fragment: address
description: Dirección postal
fields:                                   # o sections: [...], nunca las dos
  - { name: street, label: Calle, widget: input, required: true }
  - { name: city, label: Ciudad, widget: input, required: true }
```

```yaml
# en una página
fields:
  - use: address                          # street, city
  - { use: address, with: { prefix: shipping } }   # shipping.street, shipping.city
sections:
  - { use: cart-summary, with: { prefix: review } } # summary → review-summary
```

Un fragmento de campos va en `fields` o `filters`; uno de secciones, en `sections` de una página, una pestaña o un
modal. `with.prefix` antepone `<prefix>.` a los campos (un objeto anidado del cuerpo; también a lo que los cita:
`validation.match`, `form.*`) y `<prefix>-` a los ids de las secciones. Un fragmento puede usar otros, sin ciclos.

Los fragmentos se expanden **antes de validar**: el resto del sistema (validación, preview, generadores) ve los
campos y las secciones en su sitio, y lo que se genera es lo mismo que si estuvieran escritos en la página. Cambiar
un fragmento cambia todas las páginas que lo usan. Un `use` que no se puede expandir es `REF-FRAGMENT`.

## Preview

`feel preview [app]` pinta los specs como un sitio estático (`specs/<app>/.preview/index.html`, sin servidor:
se abre con doble clic o con `--open`). No es un wireframe: enseña **la jerarquía con la que se modela el
diseño**, como si se navegara por la app.

Cada pieza se llama como en el código: `catalog «Productos»` es el módulo `catalog`, el de `src/modules/catalog/`, y
«Productos» es solo el título que lee quien usa la app. Con el plan de un generador, el visor dice además la carpeta de
cada módulo y el archivo de cada página, layout, estado y sección.

- **Mapa** (`#/`): módulos y páginas con su ruta, layout, estado, `needs` abiertas, errores y a qué páginas
  navegan; el porcentaje de páginas `ready`.
- **Página** (`#/<módulo>/<página>`), en tres columnas:
  - **Navegación**: los módulos y sus páginas, con la actual resaltada.
  - **Contexto y lienzo**: arriba, `App › MÓDULO … › PÁGINA …` con la ruta, el layout efectivo y de dónde sale.
    Debajo, la página dibujada por capas (se encienden y apagan en la barra superior):

    | Capa | Color | Qué es |
    |---|---|---|
    | Layout | morado | Las regiones del layout que envuelve a la página (`LAYOUT main · header`). |
    | Página | verde | Lo que pinta la página dentro del outlet (`PÁGINA <página>`). |
    | Secciones | azul (ámbar con `needs`) | Cada sección del spec (`SECCIÓN <tipo> · <id>`). |
    | CTA | rojo | Las acciones que llevan a otro sitio (`label → <módulo>/<página>`); al pulsarlas, el preview navega. |
    | Sin sección | gris discontinuo | Capas del frame de Figma que ninguna sección recoge. |

  - **Jerarquía**: el árbol App → Layout (regiones) → Módulo → Página → Secciones (y pestañas, modales) → CTA,
    las notas del diseño y los hallazgos de `feel validate`. Pulsar un nodo resalta su bloque en el lienzo.

  - **Cómo se construye**, bajo el lienzo: a quién deja entrar la página y a dónde va quien no puede, su layout, sus
    archivos y, por sección, operación, campos con sus reglas, columnas, condiciones y acciones. Cada decisión dice
    de dónde sale (la página, el módulo, la app o el contrato).
- **Proyecto** (`#/proyecto`): cómo quedará el proyecto entero. Rutas y accesos, layouts, operaciones de cada contrato
  con las páginas que las usan, estado de cliente y decisiones de la app. Con el plan de un generador
  (`feel-react plan <app>`, que no genera nada), también las carpetas y archivos, de quién es cada uno (generador o
  agente), en qué orden se componen y lo que el generador deja sin resolver.

Todo sale del mismo modelo con el que se genera, y el plan, de los mismos archivos que escribe `feel-react build`. Una
clave del spec que el visor no sepa explicar sale tal cual, con su nombre del DSL. Si el diseño cambia después del
plan, el visor y la CLI avisan de que hay que repetirlo.

### Aprobar el plano (`feel approve`)

`feel approve [app]` guarda en `specs/<app>/approval.json` las decisiones que enseña el visor. Solo admite un diseño que
pasa `--ready`. El archivo se versiona con el diseño y no se edita a mano. A partir de ahí, `build` compara:

| Estado | Qué hace `build` |
|---|---|
| Nunca aprobado | Avisa y genera |
| Aprobado, sin cambios | Genera |
| Cambió después de aprobarse | Se detiene y lista los cambios. Se aprueba de nuevo o se genera a sabiendas con `--accept-unapproved`, que queda estampado en `feel-generated.json` |
| Aprobado con otra versión del plano | Avisa y genera: no se puede comparar |

El visor enseña el estado y los cambios, en **Proyecto** y en cada página. Cuentan las decisiones, no el texto: un
comentario, el orden de las claves o el `status` no cambian nada; el orden de las secciones, sí. `feel approve --check`
no escribe y sale con código 1 si lo aprobado no es lo que hay, para CI. Aprobar es del desarrollador: un agente no lo
ejecuta por su cuenta.

Sin Figma, el lienzo es una **maqueta de bloques** generada del spec: las regiones del layout en su orden
(las `sidebar` a los lados del outlet), la página con sus secciones y los CTA como chips. Si la página tiene
`reference.image`, la captura va plegada debajo.

### Varias apps (`--all`)

Un workspace puede tener varias apps, por ejemplo `landing` y `app`. Cada una tiene su preview en
`specs/<app>/.preview/`; `feel preview <app>` pinta solo esa. Sin argumento, y con más de una app, el comando pide
cuál.

`feel preview --all` pinta todas y deja un **índice del proyecto** en `specs/.preview/index.html`: una tarjeta por
app con su avance y la miniatura de su home. Cada preview lleva en la barra superior un selector **APP** para saltar
a las demás y al índice. Una app pintada sola solo lista las apps que ya tienen preview, para no dejar enlaces rotos.

La navegación **entre** apps no se modela en el DSL: un CTA de la landing que lleva a la app es una acción
`kind: link` con su URL.

### Sobre el frame de Figma (`--figma`)

`feel preview --figma` lee de la API de Figma el frame de cada página (su `reference.figma`) y dibuja las capas
encima. El token (`FIGMA_TOKEN`, un *personal access token* con lectura de archivos) se toma del entorno o del
`.env` del workspace, que no se versiona. Los renders se guardan en `.preview/figma/` y solo se vuelven a pedir
cuando el archivo cambia.

- **Capas**: las hijas directas del frame. Si el frame envuelve todo en un único contenedor que lo ocupa casi
  entero ("Body", "Wrapper"…), se baja a sus hijas; el contexto lo dice ("dentro de «Body»").
- **Layout**: una capa es del layout si también está en el frame del layout (`reference.figma` del
  `*.layout.feel.yaml`). Si el layout no tiene frame propio, o es el de una de sus páginas, cuentan las capas que
  se repiten en los frames de las páginas que lo usan. Dos capas son la misma si salen del **mismo componente**
  (instancias de un header aunque se renombren) o, si no son componentes, si se llaman igual. La región se reconoce
  por el nodo de su `reference.figma` o porque su id o su tipo aparecen en el nombre de la capa. Si el frame trae
  capas de **otro** layout, el preview avisa: suele faltar declararlas.
- **Secciones**: tienen bloque si su `reference.figma` es el enlace de **su** nodo, dentro del frame
  (clic derecho → **Copy link to selection**).
- **CTA**: salen de dos sitios.
  - El `reference.figma` de la acción (las acciones lo admiten solo para esto).
  - El **prototipo de Figma**: cada interacción que navega a otro frame, lo abre encima o abre una URL. Si el
    frame destino es el de una página (o un modal) y el spec tiene esa navegación, el hotspot es el de la acción
    del spec. Si no, sale discontinuo como "solo en Figma".
  - Si la pantalla está prototipada, el preview avisa de lo que no casa: enlaces del prototipo que el spec no
    declara, y navegaciones del spec que el prototipo no dibuja.
- **Página**: el recuadro que une todas las capas que no son de layout.

Si Figma no responde (sin red, token sin acceso o límite de uso agotado), se usa la última lectura guardada en
`.preview/figma/`.

Es un derivado: se regenera y no se edita.

## Ids de validación

`feel validate` agrupa los hallazgos por archivo, cada uno con un id estable:

| Id | Nivel | Qué significa |
|---|---|---|
| `SCHEMA` | error | El archivo no cumple su JSON Schema (o no es YAML válido). |
| `CHK-NAME` | error | `app.name`, `module`, `layout` o `page` no coincide con su carpeta o archivo. |
| `CHK-OUTLET` | error | Un layout no tiene exactamente una región `outlet`. |
| `CHK-LAYOUT-ONLY` | error | DSL 0.3: `kind: search`, `menu` o `total` fuera de las acciones de una región de un layout. |
| `CHK-LAYOUT-MENU` | error | DSL 0.3: un `menu` en una acción que no es `navigate`, o que cita algo que no es otra acción `navigate` o `link` de su región. |
| `CHK-LAYOUT-TEXTS` | error | DSL 0.3: `texts` en una región que llena la app (`outlet` o los avisos). |
| `CHK-LAYOUT-COLLAPSE` | error | DSL 0.3: un `collapse` que nada abre, que cita una acción o una región que no valen, o un `open` de un layout hacia algo que no es una región suya. |
| `CHK-LAYOUT-NARROW` | aviso | DSL 0.3: una cabecera con más de cuatro entradas sueltas que no dice cómo se pliega en un móvil. |
| `CHK-LAYOUT-SEARCH` | error | DSL 0.3: la página de destino de un `kind: search` no lee ese parámetro de su dirección. |
| `CHK-ROUTE-DUP` | error | Dos páginas resuelven a la misma ruta, o una redirección (`routing.redirects`) tapa la de una página, se repite o lleva parámetros. |
| `CHK-SECTION-ID` | error | Id de sección repetido en una página. |
| `CHK-ROUTE-PARAM` | aviso | La ruta usa `:param` y no está en `params`. |
| `CHK-FORM-FIELD` | aviso | Un campo del formulario no está en el cuerpo de la operación (también los de un `group`, las filas de un `repeater` y el `from`/`to` de un `daterange`), o falta uno obligatorio. |
| `CHK-UPLOAD` | aviso | `upload` fuera de un campo `file`; su operación no recibe un archivo (`multipart/form-data` con `format: binary`), lleva parámetros de ruta o no devuelve `upload.value`; o un `file` sin `upload.operation` en un formulario cuyo cuerpo no es `multipart/form-data`. |
| `CHK-REMOTE-VALIDATION` | aviso | La operación de `validation.remote` no es una lectura o no tiene un parámetro de query para el valor. |
| `CHK-FORM-STEP` | aviso | Un paso de `steps` cita algo que no es un campo del formulario, o un campo está en dos pasos o en ninguno (no se vería). |
| `CHK-FORM-DEFAULTS` | aviso | `defaults` fuera de un formulario, con una operación que no es una lectura, o un campo que su respuesta no trae (empieza vacío). |
| `CHK-SORT-PARAM` | aviso | DSL 0.2: una colección ordena (`sort` o columnas `sortable`) y su operación no es una lectura o no tiene el parámetro de query del orden; `sort.default` no está en las filas de la respuesta, o `sort` no tiene `default` ni columnas `sortable`. |
| `CHK-PAGINATION` | aviso | DSL 0.2: la operación de una colección paginada no tiene el parámetro de query de la página (o del cursor, o el `sizeParam` declarado); `cursor` sin `mode: infinite`, o `cursor.next` no está en su respuesta. |
| `CHK-ITEM-NAME` | aviso | DSL 0.3: un elemento que lleva a otro sitio sin `item.title` que lo nombre, `titleHidden` sin `title`, o `labelHidden` fuera de `detail` y `stats`. |
| `CHK-MODAL-ROUTE` | error / aviso | DSL 0.2: la subruta de un modal o de una pestaña `routed` choca con otra ruta (error); una acción abre un modal con `route` sin dar sus parámetros, o `routed` fuera de una `tabs` de primer nivel o en dos (aviso). |
| `CHK-SELECTION` | aviso | DSL 0.2: `bulkActions` sin `selection` (o al revés), o una acción masiva que no es `operation`, `download` ni `custom`. |
| `CHK-FEATURE` | error / aviso | DSL 0.2: una flag declarada dos veces (error) o que nada usa (aviso). |
| `CHK-TRACK-DUP` | aviso | DSL 0.2: el mismo evento de `track` con props distintas en dos sitios: un nombre que mide dos cosas. |
| `CHK-ERRORS` | error / aviso | DSL 0.2: `errors` lleva a `routing.forbidden` o `routing.error` sin declararlos, a una página con parámetros de ruta, o un layout tiene dos regiones `notifications` (error); `401` sin `auth` o sin `routing.login`, una región `notifications` sin `offline: banner`, o un layout sin ella cuando otros la tienen (aviso). |
| `CHK-MOBILE-NAV` | aviso | DSL 0.2: `mobile.navigation: tabs` o `drawer` en un layout sin región `source: navigation` (con `tabs` no hay pestañas y queda en `stack`; un `drawer` lleva la navegación de la app que la web no pinta ahí), en una app sin ningún layout con ella, o sin ningún módulo con `navigation`. |
| `CHK-MOBILE-TABS` | error / aviso | DSL 0.2: más de 5 pestañas (error); una sola, una entrada que lleva a otro layout (no será pestaña) o una pestaña sin `navigation.icon` (aviso). |
| `CHK-MOBILE-PUSH` | error / aviso | DSL 0.2: `mobile.push.register` no es una escritura o su cuerpo JSON no tiene `token`, o `unregister` no lo recibe ni en la ruta ni en el cuerpo (error); `ask: signIn` o `unregister` sin `auth` (aviso). |
| `CHK-DOWNLOAD` | aviso | DSL 0.2: la operación de una acción `download` no es una lectura. |
| `CHK-LIVE-DATA` | aviso | DSL 0.2: `refresh`, `cache` o `realtime` en una sección sin operación o cuya operación no es una lectura; `refresh` sin `every` ni `onFocus`; una operación de `realtime.invalidates` que no es una lectura. |
| `CHK-OPTIMISTIC` | aviso | DSL 0.2: `optimistic` fuera de las `rowActions` de una colección que lee filas, en una acción que no es `operation`, o con `true` en una operación que ni borra ni envía campos de la fila (declara `remove` o `set`). |
| `CHK-SEARCH-PARAM` | aviso | DSL 0.2: la operación de una colección con `search` no es una lectura o no tiene su parámetro de query, o ese nombre ya es un filtro de la sección. |
| `CHK-OPTIONS-DEFAULT` | aviso | `options.default` donde no puede dar el valor inicial: opciones fijas o de una búsqueda, con parámetros que dependen de otro campo (`form.*`), o en un `multiselect`. |
| `CHK-FORM-RESET` | error o aviso | DSL 0.3: `reset` en un resultado que no es el `on.success` de un formulario con operación (error), o junto a `navigate` o `close`, donde no se ve, o en un formulario por pasos, que se queda en el último (aviso). |
| `CHK-OPTIONS-SET` | error o aviso | DSL 0.3: `options.set` nombra algo que no es otro campo del formulario, un campo que no guarda un solo valor o un dato que la opción no tiene (error); en un filtro, en la fila de un repeater o en un `multiselect` no vale (aviso). |
| `CHK-OPTIONS-SEARCH` | aviso | `options.search` en un widget que no es `combobox`, o su operación no es una lectura con el parámetro de query `q`. |
| `CHK-COLUMN-FIELD` | aviso | Una columna de una tabla no está en las filas de la respuesta de su operación. |
| `CHK-ITEM-FIELD` | aviso | Un hueco de `item` (list, cards) no está en las filas de la respuesta de su operación. |
| `CHK-DETAIL-FIELD` | aviso | Un campo de un `detail` o un `stats` (o el `item.*` de `document.title` o `breadcrumb.from`) no está en la respuesta de su operación. |
| `CHK-CONDITION` | aviso | Una condición compara un campo del formulario con un valor que no puede tomar (sus opciones o el enum del contrato), o usa `disabled`/`readonly`/`required`/`reset` fuera de un formulario (o cualquier condición en un filtro), o una condición, un `reset` u opciones que dependen del formulario en la fila de un `repeater`. |
| `CHK-I18N` | error / aviso | DSL 0.2: `i18n.default` no está en `locales`, o una traducción usa un `{marcador}` que su original no tiene (error); una traducción de un idioma que la app no ofrece (o sin `i18n`), del de por defecto o con claves que el diseño ya no tiene (aviso: `feel i18n extract` las quita). |
| `CHK-I18N-REGION` | aviso | `i18n.default` no lleva país y su moneda es de uno que escribe los importes de otra forma (`es` con `COP`: «35.400 COP» en vez de «$ 35.400»): declara `es-CO` si el diseño los dibuja así. |
| `CHK-I18N-DEFAULT` | aviso | La app no declara `i18n` y sus textos no están en inglés: los que pone la herramienta («Required», «Close») saldrán en inglés. Declara `i18n.default`. |
| `CHK-AUTH-FORM` | aviso | La página de `routing.login` no tiene ningún formulario que envíe `auth.signIn`. |
| `CHK-STATE` | error / aviso | DSL 0.2: dos estados con el mismo id a la vista de una página (error); un `badge` que no es un número o un literal de `value` que no es del tipo de su campo (aviso). |
| `CHK-STATE-SERVER` | aviso | DSL 0.2: un objeto del `shape` de un estado tiene los campos de la respuesta de una lectura del contrato: eso es de la caché de esa lectura, no del estado de cliente. |
| `CHK-DSL-VERSION` | aviso | La app usa algo de una versión del DSL posterior a la que declara (fragmentos o `state`, de 0.2, con `feel: "0.1"`; `options.default`, de 0.3, con `feel: "0.2"`): `feel migrate`. |
| `CHK-MOTION-WHY` | aviso | DSL 0.3: un `motion` sin `why`: si no cumple una función, no se anima. |
| `CHK-MOTION-EXCESS` | aviso | DSL 0.3: movimiento que sobra: una sección con `enter` que está desde que se abre la página, más de dos que entran a la vez, `enter` y `shared` juntos, o `motion` dentro de un modal. |
| `CHK-MOTION-SHARED` | error / aviso | DSL 0.3: dos secciones de una página con el mismo `shared` (error: anulan la transición) o un nombre que solo está en una página (aviso: no une nada). |
| `CHK-MOTION-ID` | error | DSL 0.3: dos secciones con el mismo `id` y distinto movimiento: se aplica por el `id`, así que cambia uno. |
| `CHK-MOTION-OFF` | aviso | DSL 0.3: una página o una sección declara `motion` y la app no se mueve (sin `motion`, o con `level: none`). |
| `CHK-FIGMA-NODE` | aviso | `reference.figma` es la URL del archivo, no la de un frame (falta `node-id`). |
| `CHK-FIGMA-FILE` | aviso | `reference.figma` apunta a un archivo que no es de la app (ni `design.figma` ni `design.files`). |
| `CHK-FIGMA-DUP` | aviso | Dos páginas, o dos layouts, citan el mismo frame (una página y un layout sí pueden compartirlo). |
| `CHK-FIGMA-DATA` | aviso | Con `feel preview --figma`: el nodo de una sección con lectura no enseña ningún dato del ejemplo del contrato, o dibuja textos que no vienen ni del spec ni del ejemplo (más filas o grupos de los que trae), o el importe dibujado junto a un registro (o junto a un campo que lee sus opciones con parámetros fijos y tiene una elegida) no es el de su ejemplo. La app enseñará los del ejemplo y la puerta la comparará con el frame. |
| `CHK-FIGMA-TEXT` | aviso | Con `feel preview --figma`: un `title`, `content` o `label` del spec que no está entre los textos de su nodo de Figma (sin distinguir mayúsculas). Suele ser una nota de autoría puesta como contenido (va a `description` o `notes`; lo visual sin texto es `custom`) o una errata corregida sin decirlo (anótalo en `notes`). |
| `CHK-FIGMA-REGION` | aviso | Con `feel preview --figma`: una región del layout (no `outlet`) sin capa en el frame de ninguna de sus páginas (añade su `reference.figma`: sin ella ni el preview la resalta ni la puerta de fidelidad la mide), o una sección cuyo nodo incluye una región (cita el nodo interior de la sección, o su ancla mediría también la región). Con un solo frame, una capa de primer nivel que se llama como su región («Header», «Footer») se reconoce sola. |
| `CHK-FIGMA-STATE` | aviso | Con `feel preview --figma`: una sección cuyo nodo está fuera del frame de su página mientras sus hermanas (las de la página o de la misma pestaña) están dentro. Suele ser un estado de otra sección dibujado en su propio frame (un menú abierto, un hover, un acordeón desplegado): no es una sección (la puerta de fidelidad la buscaría en pantalla y no está); decláralo en `reference.states` de la sección que lo contiene. |
| `CHK-FIGMA-MODAL` | aviso | Con `feel preview --figma`: un modal cuyo `reference.figma` mide como el frame de su página: cita la pantalla con el modal abierto, no su panel. La puerta de fidelidad compararía el panel de la app con toda la pantalla. Cita el nodo del panel (dentro de esa pantalla) y deja la pantalla en `reference.notes`. |
| `CHK-MODAL-OPENER` | aviso | Un modal que ninguna acción `kind: open` abre, sin `route` y sin `notes`: nada lo dispara. Declara la acción que lo abre o, si lo abre otra cosa (un temporizador de inactividad, un evento), descríbelo en su `notes`. |
| `CHK-PATH-PARAM` | aviso | Una operación o una página pide un parámetro en su ruta (`/orders/{id}`) y nada lo da: ni `params`, ni la ruta de la página, ni un campo de la fila que se llame igual. También en las operaciones de `auth`, que no saben de identificadores. Declara `params: { id: item.orderId }`. |
| `CHK-DATA-SOURCE` | aviso | Una sección de datos (`table`, `list`, `cards`, `detail`, `stats`, `chart`) sin `operation` ni `needs`, o que nombra una operación que no es una lectura; también las opciones de un campo. La app no tendría nada que enseñar. |
| `CHK-MODAL-TITLE` | aviso | Un modal sin `title`: un lector de pantalla anuncia el diálogo con su id («Product detail»). Declara su título, en el idioma de la app, aunque el diseño no lo dibuje. |
| `CHK-EXAMPLE-PARAMS` | aviso | El diseño lee una operación con valores fijos distintos y el contrato da un solo ejemplo (todas las lecturas enseñarían lo mismo), o un ejemplo con `x-feel-params` nombra un parámetro que la operación no tiene. Añade un ejemplo con nombre por caso. |
| `CHK-FIGMA-STATES` | aviso | `reference.states` fuera de una sección, con un id repetido, con un paso (`open`, `press`, `fill`) que no nombra ningún campo ni acción de la página, o con `part: popup` y un último paso que no abre nada. |
| `CHK-FIGMA-VARIANT` | aviso | `reference.variants` con un ancho repetido, con el mismo frame que `reference.figma`, o en una sección o un modal a un ancho que su página no declara (nadie mediría esa pieza a ese ancho). |
| `CHK-CONTRACT-PROVISIONAL` | aviso | El contrato del servicio es provisional (`feel contract fake`): falta sustituirlo por el del backend (`/feel-sync-contract`). |
| `CHK-LAYOUT-UNUSED` | aviso | Ninguna página usa el layout (ni por página, ni por módulo, ni por `routing.layout`). |
| `REF-CONTRACT` | error* | El servicio no está en `contracts` de la app, o su `openapi.yaml` no existe. |
| `REF-OPERATION` | error* | El `operationId` no existe en el contrato. |
| `REF-PAGE` | error* | Una navegación (también un `rowLink`, `routing.error` o una redirección) apunta a una página que no existe. |
| `REF-LAYOUT` | error* | El layout no existe en el módulo ni en la app. |
| `REF-MODAL` | error* | `kind: open` apunta a un modal que no existe. |
| `REF-IMAGE` | error* | `reference.image` no existe. |
| `REF-FRAGMENT` | error* | Un `use:` cita un fragmento que no existe, de otro tipo (campos en lugar de secciones) o que se usa a sí mismo. |
| `REF-EXPR` | error* | Una expresión fuera de su sitio: `route.x` sin `:x` en la ruta, `item.*` fuera de `rowActions`, `form.*` fuera de un formulario o con un campo que no tiene, una raíz que no vale en esa condición, un `reset` a algo que no es otro campo, `session.*` sin `auth` o con un campo que no es de la sesión, `state.*` en los `params` de una lectura, o la raíz reservada `env`. |
| `REF-STATE` | error* | DSL 0.2: una lectura, un `to`, un `badge` o un `source` cita un estado que no está declarado (o es de otro módulo) o un campo que no tiene; `add`/`remove` sobre algo que no es una lista, `remove` en una lista de objetos sin `key`, un `key` o un campo de `value` que no es de sus elementos, o un `source` que no es una lista. |
| `REF-FEATURE` | error* | DSL 0.2: `feature` cita una flag que no está en `features` de la app. |
| `REF-AUTH-FIELD` | error* | `auth.token.from` o un campo de `auth.user` no está en la respuesta de su operación, falta `token.from` (salvo `storage: cookie`) o algo exige `permissions` sin `auth.user.permissions`. |
| `RDY-STATUS` | pendiente | Página o layout sin `status: ready`. |
| `RDY-REFERENCE` | pendiente | Página sin `reference.figma` ni `reference.image`. |
| `RDY-PAGES` | pendiente | La app no tiene páginas. |
| `OBL-HOME` | pendiente | Falta `routing.home`. |
| `OBL-AUTH-LOGIN` | pendiente | Hay páginas `authenticated` y falta `routing.login`. |
| `OBL-AUTH-SIGNIN` | pendiente | DSL 0.2: hay páginas `authenticated` y `routing.login`, y falta `auth.signIn` (nadie abre la sesión). |
| `OBL-DATA-NEED` | pendiente | Una sección o acción declara `needs`: espera un contrato (`feel needs`). |
| `OBL-FIELD-OPTIONS` | pendiente | Un `select`, `radio`, `multiselect` o `combobox` que se puede usar no tiene nada que elegir (sin `options`, o con una lista vacía): si es obligatorio, el formulario no se puede enviar. |
| `OBL-FORM-OPERATION` | pendiente | Un formulario no dice qué envía (ni `operation` ni `needs`) ni cambia el estado de cliente (una acción `set`, `add` o `remove`). |
| `OBL-FORM-OUTCOME` | pendiente | Un formulario no declara `on.success` y `on.error`. |
| `OBL-COLLECTION-EMPTY` | pendiente | Una colección con datos no declara su estado vacío (`empty`). |
| `OBL-ACTION-OUTCOME` | pendiente | Una acción `operation` no declara `on.success`. |
| `OBL-DELETE-CONFIRM` | pendiente | Una acción que llama a un `DELETE` no pide confirmación. |
| `OBL-BULK-CONFIRM` | pendiente | DSL 0.2: una acción masiva (`bulkActions`) que llama a un `DELETE` no pide confirmación. |
| `OBL-I18N-MISSING` | pendiente | DSL 0.2: un idioma de `i18n.locales` no tiene `specs/<app>/i18n/<locale>.yaml` o le faltan textos (`feel i18n extract`). |
| `OBL-I18N-CURRENCY` | pendiente | DSL 0.2: la app declara `i18n` y muestra valores `format: currency` sin decir en qué moneda (`i18n.currency`). |
| `OBL-UPLOAD-LIMITS` | pendiente | DSL 0.2: un campo `file` no dice qué archivos admite ni de qué tamaño (`upload.accept`, `upload.maxSize`). |

\* Con `--wip` son avisos. Los **pendientes** no fallan `feel validate`, pero con `--ready` son errores: son
decisiones sin tomar.
