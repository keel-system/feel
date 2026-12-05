# Plan: DSL feel 0.2, las características de SPA que faltan

## Context

feel 0.1 cubre el esqueleto de una SPA de gestión y `feel-react` lo genera de punta a punta (incrementos I0–I12 de
[`PLAN-FEEL-REACT.md`](PLAN-FEEL-REACT.md)). Para que el DSL sea robusto frente a las SPA de la industria faltan
características que hoy resuelve el agente a mano, o que nadie resuelve. Este plan las añade al DSL **y al
generador**: hoy el único es `feel-react`, y una clave del DSL que ningún generador entiende no aporta valor.

### Lo que ya es sólido (0.1)

- Jerarquía app → layouts → módulos → páginas → secciones; 11 tipos de sección.
- Acciones `submit/navigate/operation/open/link/custom` con `confirm` y `on.success|error`
  (toast/alert/navigate/reload/close).
- Contratos OpenAPI; demandas `needs` y contratos provisionales.
- Validación con ids estables y la puerta `--ready`.
- Acceso `public|authenticated` con roles; filtros, paginación y pestañas en la URL; modales.
- Generación React determinista, aceptación derivada del spec, mocks con estado, evolución con `--refresh`.

### Huecos frente a una SPA de industria

| Área | Hoy | Evidencia |
|---|---|---|
| Autenticación | El login es una página más: nada del spec llama a `signIn`; sin `me`, logout, refresh ni 403 | `session.store.ts` y `requireAccess` en `feel-react/src/scaffold/app.js` (un rol que falta da 404) |
| Lógica condicional | Sin `visible/disabled when` en campos, secciones ni acciones; solo roles | `page.schema.json` |
| Formularios | Sin wizard, arrays, dependencias, validación remota ni guarda de cambios; `file` sin resolver | `z.any()` con TODO en `feel-react/src/scaffold/pages.js` (`fieldSchema`) |
| Colecciones | `sortable` sin cablear; `pagination: infinite` con TODO; sin selección, acciones masivas, búsqueda en vivo, clic en fila ni exportación | TODO de `infinite` en `pages.js` |
| Navegación | Breadcrumbs con TODO; modales sin URL; sin drawers, redirecciones, título del documento, 403/500 | TODO de breadcrumbs en `feel-react/src/scaffold/layouts.js` |
| Datos vivos | Sin polling, actualizaciones optimistas ni política de caché | — |
| i18n | Un solo idioma; `format` sin locale ni moneda | `messages.gen.ts` monolingüe |
| Estado de cliente | No se declara (carrito, preferencias): lo inventa el agente | — |
| Robustez del DSL | Versión fija `0.1` sin migración; expresiones de `params` sin validar; columnas, `item` y `detail` no se contrastan con la respuesta (solo `CHK-FORM-FIELD` con el body); sin fragmentos reutilizables | `validate-app.js`, `parseParam` en `gen/model.js` |

## Principios

- **Declarativo y sin framework.** `feel-core/src/gen/` sigue sin nombrar frameworks (`test/gen.test.js`).
- **Ninguna decisión sin respuesta.** Una decisión de comportamiento nueva que el diseño deja abierta es un
  pendiente `OBL-*` que bloquea `--ready`.
- **Aditivo.** 0.2 acepta los specs 0.1 sin cambios; `feel migrate` sube la versión y reescribe lo que cambie de
  forma (p. ej. `confirm` de string a objeto, opcional).
- **Ninguna clave del DSL sin generador.** Un incremento no se cierra hasta que `feel-react` la genera, la
  aceptación la prueba y `react-check` pasa. Lo que el generador no pueda deducir queda como `TODO(feel)`
  explícito, nunca en silencio.
- **Lo derivable lo genera feel-react** (`*.gen.*`); el constructor solo compone la vista. Por eso la guía de los
  agentes crece poco.
- **Skills solo si hacen falta.**
  - *Diseñador* (`packages/feel-core/assets/skills/feel-design/`): si la característica pide decisiones al
    diseñador, una referencia `references/<tema>.md` (criterios y preguntas) que `SKILL.md` carga cuando el tema
    aparece. No se crean skills de diseño nuevas.
  - *Constructores* (`packages/feel-react/assets/`): primero se amplía la skill de la pila que ya existe
    (`feel-ui`, `feel-react-data`, `-routing`, `-forms`, `-state`) o su convención en `docs/feel/conventions/`. Una
    skill nueva solo si el tema no cabe en ninguna y el constructor lo toca en cada vista; se registra en
    `STACK_SKILLS` (`src/scaffold/agent.js`). Si el código lo genera todo y la vista no cambia, la guía no se toca.
  - Lo que se pueda comprobar va a `feel:check` (`assets/project/feel-check.js`) o a la aceptación, no a prosa.

### Definición de hecho de cada incremento

1. JSON Schema (`packages/feel-core/assets/core/schema/*.json`) y `docs/dsl-reference.md` (ejemplo e ids).
2. Validación con ids estables (`src/lib/validate-app.js`) y sus tests.
3. Modelo neutral (`src/gen/model.js`) y foto de evolución (`src/gen/evolution.js`): cambiar la clave marca las
   páginas afectadas en `EVOLUTION.md`.
4. Aceptación y servidor de mocks (`src/gen/acceptance.js`, `src/gen/mock-server.js`).
5. Preview (`src/lib/preview.js`) si la clave cambia lo que se ve o a dónde se navega.
6. **Generación en feel-react** (`src/scaffold/*`; componentes nuevos en `COMPONENTS` de `common.js`, con
   variantes y catálogo; `accept/adapter.ts` si hace falta).
7. Guía del diseñador y del constructor, solo si hace falta (regla de arriba).
8. Fixture `store` cambiada con la CLI, golden regenerado y revisado, `react-check` en verde.
9. Tablas *Estado* y *Decisiones* de este plan.

Cada incremento se describe con: **DSL**, **Validación**, **Neutral**, **feel-react** y **Guía**.

## Incrementos

### D0 — Cimientos del DSL 0.2

```yaml
feel: "0.2"
# specs/<app>/fragments/address.fragment.feel.yaml
fragment: address
fields:
  - { name: street, label: Calle, widget: input, required: true }
  - { name: city, label: Ciudad, widget: input, required: true }
# en una página
fields:
  - use: address
    with: { prefix: shipping }
```

- **DSL**: `feel: "0.2"`. Gramática única de expresiones: `route.*`, `query.*`, `item.*`, `form.*` (las de 0.1)
  más `session.*`, `state.*` y `env.*` (para D1, D8 y D10). Fragmentos de secciones o grupos de campos en
  `specs/<app>/fragments/`, usados con `use:` y `with:`.
- **Validación**: `REF-EXPR` (raíz o nombre inexistente: `route.x` sin `:x`, `form.y` fuera del formulario);
  `CHK-COLUMN-FIELD`, `CHK-ITEM-FIELD`, `CHK-DETAIL-FIELD` (aviso: el campo no está en el schema de respuesta,
  reutilizando `collectionOf`); `REF-FRAGMENT`.
- **Neutral**: parser de expresiones junto a `parseParam` (`gen/model.js`); los fragmentos se expanden en
  `loadApp` (`src/lib/app.js`) antes de validar, así el resto del sistema no los ve; `feel migrate`
  (`src/commands/migrate.js`).
- **feel-react**: un único traductor expresión → TypeScript en `src/scaffold/pages.js` (hoy repartido). El golden
  no cambia salvo por el refactor.
- **Guía**: diseñador — `references/fragments.md` (cuándo extraer un fragmento). Constructor — ninguna.

### D1 — Autenticación y sesión

```yaml
# app.feel.yaml
auth:
  signIn: identity.login          # la operación que envía el formulario de login
  signOut: identity.logout
  me: identity.getMe              # quién soy: al arrancar y tras el login
  refresh: identity.refresh       # en un 401
  token: { from: accessToken, storage: session }   # session | local | cookie (httpOnly: sin token en cliente)
  user: { id: id, name: fullName, roles: roles, permissions: permissions }
routing:
  login: auth/login
  forbidden: errors/forbidden
# página, módulo, sección o acción
access: authenticated
permissions: [orders:write]
# acción
- { label: Salir, kind: signOut }
```

- **Validación**: `OBL-AUTH-SIGNIN` (hay páginas `authenticated` y `routing.login` sin `auth.signIn`);
  `REF-AUTH-FIELD` (el campo no está en la respuesta de `signIn`/`me`); `REF-PAGE` en `routing.forbidden`.
- **Neutral**: casos login correcto e incorrecto, vuelta a `?redirect`, logout, 403 por rol o permiso; el servidor
  de mocks guarda la sesión.
- **feel-react**: `common/lib/auth.gen.ts` (signIn, me, refresh, signOut sobre `api/`); `session.store.ts` con
  `permissions` y `storage` configurable; middleware de `common/lib/http.ts` que refresca en 401; `requireAccess`
  redirige a `routing.forbidden` (403); el formulario de `auth.signIn` llama a `signIn` desde su
  `use-<page>.gen.ts`; bootstrap con `me` en `main.tsx`; `accept/adapter.ts` entra con la sesión real.
- **Guía**: diseñador — `references/auth.md` (qué operación es el login, roles frente a permisos). Constructor —
  ampliar `feel-react-routing` (guardas, 403) y `feel-react-state` (sesión). Sin skill nueva.

### D2 — Comportamiento condicional

```yaml
fields:
  - { name: type, widget: radio, options: [{ value: person, label: Particular }, { value: business, label: Empresa }] }
  - name: vatId
    widget: input
    visible: { when: form.type, eq: business }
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

- **DSL**: `visible`, `disabled`, `readonly` y `required` aceptan un booleano o una condición
  (`when` + `eq|ne|in|has|empty`, combinables con `all`, `any`, `not`), en campos, secciones, acciones, columnas y
  pestañas. Dependencias entre campos: `options.params` con `form.*` y `reset`.
- **Validación**: `CHK-CONDITION` (compara con un valor fuera del enum del contrato); `REF-EXPR`.
- **Neutral**: evaluador de condiciones en el modelo (datos, no código); casos «al elegir X aparece Y» y «el
  campo dependiente se vacía».
- **feel-react**: `common/lib/conditions.ts` (generado); `useWatch` en el hook de la sección, que devuelve
  `visible`/`disabled` por campo y acción; `superRefine` de Zod para el `required` condicional; la query de
  opciones lleva el valor dependiente en su clave y `enabled` mientras falte.
- **Guía**: diseñador — `references/behavior.md` (cuándo una condición es del diseño y cuándo del backend).
  Constructor — ampliar `feel-react-forms`: las condiciones vienen del hook, la vista no las reimplementa.

### D3 — Formularios avanzados

```yaml
- id: signup
  type: form
  operation: identity.register
  unsaved: confirm
  steps:
    - { id: account, title: Cuenta, fields: [email, password] }
    - { id: profile, title: Perfil, fields: [name, addresses, avatar] }
  fields:
    - { name: email, widget: input, type: email, required: true,
        validation: { remote: { operation: identity.checkEmail, message: Ese email ya existe } } }
    - name: addresses
      widget: repeater
      validation: { min: 1, max: 3 }
      fields: [{ use: address }]
    - { name: avatar, widget: file, upload: { operation: media.upload, accept: "image/*", maxSize: 2MB } }
    - { name: tags, widget: combobox, options: { search: catalog.searchTags, value: id, label: name } }
```

- **DSL**: `steps` (asistente por pasos); `widget: group | repeater | combobox | multiselect | daterange`;
  `options.search` (operación con `q`); `upload` (`operation`, `accept`, `maxSize`, `multiple`);
  `validation.remote`; `unsaved: confirm`; `defaults: { operation }` para prellenar una edición (hoy implícito).
- **Validación**: `CHK-FORM-STEP` (campo en ningún paso o en dos); `OBL-UPLOAD-LIMITS` (`file` sin `accept` ni
  `maxSize`); `CHK-FORM-FIELD` extendido a grupos y arrays.
- **Neutral**: casos por paso (no avanza con errores), añadir y quitar filas, validación remota, abandonar con
  cambios; el servidor de mocks acepta subidas.
- **feel-react**: `Stepper` (clase `steps` de feel-ui; el paso en la URL), `Repeater` (`useFieldArray`),
  `Combobox`, `MultiSelect`, `DateRange` y `FileUpload` en `COMPONENTS` con sus variantes;
  `common/lib/upload.ts` (XHR con progreso, previsto en `PLAN-FEEL-REACT.md` 8b); `useBlocker` de TanStack Router
  para `unsaved`; schema Zod anidado. Desaparece el TODO de `file`.
- **Guía**: diseñador — `references/forms.md` (asistente o varias páginas, límites de subida). Constructor —
  ampliar `feel-react-forms` y `docs/feel/conventions/forms.md`.

### D4 — Colecciones avanzadas

```yaml
- id: orders
  type: table
  operation: orders.listOrders
  sort: { param: sort, default: -createdAt }
  search: { param: q, live: true }
  pagination: infinite
  selection: multiple
  rowLink: orders/order-detail
  columns:
    - { field: number, sortable: true }
    - { field: internalNotes, hidden: true, toggleable: true }
  bulkActions:
    - { label: Archivar, kind: operation, operation: orders.archiveOrders, params: { ids: selection.ids },
        confirm: ¿Archivar los pedidos seleccionados?, on: { success: { toast: Archivados, reload: true } } }
  actions:
    - { label: Exportar, kind: download, operation: orders.exportOrders, format: csv }
```

- **DSL**: `sort` (`param`, `default`, `format`); `pagination: infinite` con `pageSize`/`cursor`; `search`
  (`param`, `live`); `selection` y `bulkActions` (expresión `selection.ids`); `rowLink`;
  `columns[].hidden|toggleable`; acción `kind: download`.
- **Validación**: `CHK-SORT-PARAM` (el contrato no tiene el parámetro); `OBL-BULK-CONFIRM` (acción masiva que
  borra sin confirmar); `REF-PAGE` en `rowLink`.
- **Neutral**: casos ordenar → URL y orden de filas, búsqueda, scroll infinito, selección + acción masiva, clic en
  fila; el servidor de mocks ordena, busca y pagina por cursor.
- **feel-react**: `sort` y `q` en `validateSearch`; `useSuspenseInfiniteQuery` (desaparece el TODO de
  `infinite`); debounce en `common/hooks/`; `DataTable` con selección y columnas visibles (en la URL o en
  `ui.store`); `BulkBar`; `common/lib/download.ts`.
- **Guía**: diseñador — `references/collections.md`. Constructor — ampliar `feel-react-data`.

### D5 — Navegación, overlays y documento

```yaml
# página
breadcrumb: { label: Pedido, from: item.number }
document: { title: "Pedido {item.number}" }
modals:
  - { id: order-preview, kind: drawer, route: "preview/:orderId", sections: [...] }
# app.feel.yaml
document: { title: "{page} · Tienda" }
routing:
  error: errors/server-error
  redirects: [{ from: /orders, to: /sales/orders }]
```

- **DSL**: `breadcrumb`; `modals[].kind: modal | drawer | sheet` y `modals[].route` (modal con URL);
  `tabs[].routed` (pestaña como subruta); `routing.redirects` y `routing.error`; `document.title` en la página y
  plantilla en la app.
- **Validación**: `CHK-MODAL-ROUTE` (la ruta del modal choca con otra); `REF-PAGE` en redirecciones.
- **Neutral**: casos atrás cierra el modal, deep link a un modal, redirección, título del documento, breadcrumb.
- **feel-react**: `Breadcrumbs` desde los matches del router (desaparece el TODO de breadcrumbs); `Drawer`
  (clase `drawer` de feel-ui); modales con ruta como rutas hijas; `head` de TanStack Router para el título;
  `errorComponent` de la app hacia `routing.error`.
- **Guía**: diseñador — ampliar `references/app-map.md` (modal con URL o página). Constructor — ampliar
  `feel-react-routing`.

### D6 — Datos vivos y caché

```yaml
- id: live-orders
  type: table
  operation: orders.listOrders
  refresh: { every: 30s, onFocus: true }
  cache: { fresh: 1m }
  realtime: { sse: /events/orders }
  rowActions:
    - { label: Marcar enviado, kind: operation, operation: orders.shipOrder, optimistic: true,
        on: { success: { toast: Enviado }, error: { toast: No se pudo marcar } } }
```

- **DSL**: `refresh` y `cache` por sección; `optimistic` en acciones; `realtime` (SSE) con `invalidates`.
- **Validación**: `CHK-OPTIMISTIC` (optimista sin una lectura en la página que actualizar).
- **Neutral**: política de datos en el modelo; caso optimista revertido con un escenario de error del servidor de
  mocks.
- **feel-react**: `refetchInterval`, `refetchOnWindowFocus`, `staleTime`; `onMutate` con rollback en
  `mutations.gen.ts`; `common/lib/realtime.ts` (`EventSource` → `invalidateQueries`).
- **Guía**: diseñador — ninguna (lo propone `/feel-design` desde `references/behavior.md`). Constructor — ampliar
  `feel-react-data` (no duplicar el polling en la vista).

### D7 — i18n y formato

```yaml
# app.feel.yaml
i18n: { default: es, locales: [es, en], currency: EUR, timeZone: Europe/Madrid }
```

- **DSL**: bloque `i18n`. Los textos del spec están en el idioma por defecto; `feel i18n extract` deja
  `specs/<app>/i18n/<locale>.yaml` con claves estables (`<módulo>.<página>.<sección>.<campo>.label`).
- **Validación**: `OBL-I18N-MISSING` (falta una traducción; pendiente, error con `--ready`).
- **Neutral**: casos de cambio de idioma con un texto por locale; las etiquetas del adapter salen del locale.
- **feel-react**: `messages.gen.ts` por locale y módulo; `common/lib/i18n.ts` sin dependencias (contexto +
  `Intl`); `format.ts` con locale, moneda y zona; selector de idioma en `ui.store`; mensajes de Zod localizados;
  `feel:check` avisa de textos literales en JSX.
- **Guía**: diseñador — `references/i18n.md`. Constructor — **skill nueva `feel-react-i18n`**: afecta a cada
  vista y no cabe en otra. Se siembra solo si `i18n.locales` tiene más de uno.

### D8 — Estado de cliente declarado

```yaml
# app.feel.yaml (o module.feel.yaml)
state:
  - id: cart
    scope: app
    persist: local
    shape: { items: [{ productId: string, quantity: number }] }
# acción
- { label: Añadir, kind: add, to: state.cart.items, value: { productId: item.id, quantity: 1 } }
# layout
- { id: header, type: header, badge: state.cart.items.length }
```

- **DSL**: `state` (`scope: app | module`, `persist: none | session | local`, `shape`); acciones `kind: set |
  add | remove` sobre `state.*`; lecturas en badges y contadores.
- **Validación**: `REF-STATE`; `CHK-STATE-SERVER` (aviso: el `shape` copia una respuesta del contrato, eso es de
  Query).
- **Neutral**: casos añadir → contador, persistencia tras recargar.
- **feel-react**: un store Zustand por `state` (en `common/stores/` o en el chunk del módulo) con sus acciones
  generadas; respeta los tres dueños del estado de `PLAN-FEEL-REACT.md`.
- **Guía**: diseñador — `references/state.md` (estado local o del servidor). Constructor — ampliar
  `feel-react-state`.

### D9 — Política global de errores y feedback

```yaml
# app.feel.yaml
errors:
  401: signOut
  403: forbidden
  5xx: { toast: Algo falló, inténtalo de nuevo }
  offline: banner
# acción
confirm: { title: Borrar producto, message: No se puede deshacer, tone: error, confirmLabel: Borrar }
```

- **DSL**: `errors` en la app; región de layout `source: notifications`; `confirm` como objeto (sigue valiendo el
  string).
- **Validación**: `REF-PAGE` en los destinos.
- **Neutral**: escenarios 5xx y sin red con `/__feel/scenario`.
- **feel-react**: manejo en `http.ts` y `query-client.ts`, banner offline, `ConfirmDialog` con las props nuevas.
- **Guía**: ninguna: todo es generado.

### D10 — Analítica y feature flags

```yaml
# app.feel.yaml
features: [new-checkout]
# página, sección o acción
feature: new-checkout
track: { event: checkout_started, props: { total: form.total } }
```

- **DSL**: `features` en la app; `feature` y `track` en páginas, secciones y acciones. Ningún proveedor concreto
  en el DSL.
- **Validación**: `REF-FEATURE`; `CHK-TRACK-DUP` (mismo evento con props distintas).
- **Neutral**: casos con el flag apagado (no se ve) y eventos registrados por el adapter.
- **feel-react**: `common/lib/analytics.ts` (adaptador vacío que el proyecto conecta); `features.gen.ts` desde
  `env.ts` (`VITE_FEATURES`); guardas de ruta y `visible` derivados.
- **Guía**: constructor — una sección en `docs/feel/architecture.md` (dónde conectar el proveedor). Sin skill.

### D11 — Navegación móvil

Añadido con el generador móvil (`PLAN-FEEL-EXPO.md`, E3). Su generador es feel-expo: feel-react lo ignora.

```yaml
# app.feel.yaml (para los layouts con región source: navigation) o un layout (manda)
mobile: { navigation: tabs }          # tabs | drawer | stack
# un modal
modals:
  - { id: quick-add, kind: drawer, mobile: { presentation: sheet }, sections: [...] }   # modal | sheet | fullscreen
```

- **DSL**: `mobile.navigation` en la app y en los layouts; `modals[].mobile.presentation`; `navigation.icon` pasa
  a ser un nombre de Material Symbols.
- **Validación**: `CHK-MOBILE-NAV` y `CHK-MOBILE-TABS`.
- **Notificaciones push** (añadido con E8 de `PLAN-FEEL-EXPO.md`): `mobile.push` en la app (`register`, `unregister`,
  `ask: signIn | launch | manual`) y `CHK-MOBILE-PUSH`.
- **Neutral**: `gen/mobile.js` (`mobileNavigation` con la heurística, `modalPresentation`); `layouts[].mobile` y
  `mobile` en el modelo; la foto de evolución lo incluye.
- **feel-expo**: el `_layout` de cada grupo es `Stack`, `Tabs` o `Drawer`; una pila por módulo.
- **Guía**: diseñador — `references/mobile.md`.

### Fuera de alcance (después de 0.2)

SSR y SEO (decisión de cada generador), PWA y offline completo, WebSocket bidireccional, temas por tenant y el
generador Angular, que heredará el núcleo neutral de cada incremento.

## Orden

D0 primero: expresiones y fragmentos los usan todos. Después, por valor: D1, D2, D3, D4, D5, D6, D7, D8, D9, D10.
Cada incremento es una versión menor del DSL documentada en *Estado*; los ids nuevos se añaden a la tabla de
`dsl-reference.md`.

## Verificación (por incremento)

- `npm test -w @feel-system/feel-core`: schema, validación (cada id nuevo con caso positivo y negativo), modelo,
  expresiones, aceptación neutral y la invariante de `gen/` sin frameworks.
- `npm test -w @feel-system/feel-react` y golden regenerado con su diff revisado como código.
- `npm run react-check -w @feel-system/feel-react`: typecheck, lint, `feel:check`, test, build, carga perezosa y
  `npm run accept` con los casos nuevos.
- Fixture `store` cambiada con la CLI para usar la característica (al menos una página por incremento).

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| D0 — cimientos 0.2 (expresiones, contraste con la respuesta, fragmentos, migrate) | hecho | `feel: "0.2"`, `feel migrate`, `feel add fragment`; ids `REF-EXPR`, `REF-FRAGMENT`, `CHK-COLUMN-FIELD`, `CHK-ITEM-FIELD`, `CHK-DETAIL-FIELD`, `CHK-DSL-VERSION`. La fixture `store` usa el fragmento `product-fields`; el golden no cambia |
| D1 — autenticación y sesión | hecho | `auth` (signIn, signOut, me, refresh, token, user), `routing.forbidden`, `permissions` en módulo, página y acción, `kind: signOut`, `session.*`; ids `OBL-AUTH-SIGNIN`, `REF-AUTH-FIELD`, `CHK-AUTH-FORM`. feel-react: `auth.gen.ts`, `use-sign-out.ts`, refresco en 401, 403 y vuelta a `?redirect`. La fixture `store` gana el módulo `auth` (login y 403) y el contrato `identity` |
| D2 — comportamiento condicional | hecho | `visible`, `disabled`, `readonly`, `required` con condiciones (`when` + `eq|ne|in|has|empty`, `all`/`any`/`not`) en campos, secciones, acciones, columnas y pestañas; `options.params` con `form.*` y `reset`; id `CHK-CONDITION`. feel-react: `conditions.ts`, `useWatch`, `refine` condicional, opciones con `useQuery` que esperan, sección oculta sin cargar. La fixture `store` lo usa en la edición de productos, el listado, la portada y el panel |
| D3 — formularios avanzados | hecho | En tres partes. **D3a**: `widget: group \| repeater \| multiselect \| daterange \| combobox`, `options.search`, `defaults`; ids `CHK-FORM-DEFAULTS`, `CHK-OPTIONS-SEARCH`, `CHK-FORM-FIELD` en campos anidados. **D3b**: `steps` (paso en la URL) y `unsaved: confirm`; id `CHK-FORM-STEP`. **D3c**: `upload` (límites, subida aparte con progreso) y `validation.remote`; ids `OBL-UPLOAD-LIMITS`, `CHK-UPLOAD`, `CHK-REMOTE-VALIDATION`. feel-react: `FormSection` con grupos, filas, `Combobox`, `MultiSelect`, rango, `Steps` y `FileUpload`; `upload.ts`, `remoteValid`, `useDebouncedValue`; `format: binary` como `Blob`. La fixture `store` prellena y avisa en la edición, y gana `admin/product-new` (asistente con imagen y nombre comprobado en el servidor) |
| D4 — colecciones avanzadas | hecho | En tres partes. **D4a** (hecha): `sort` (`param`, `default`, `format`), `columns[].sortable` cableado, `search` (`param`, `live`, `label`) y `rowLink`; ids `CHK-SORT-PARAM`, `CHK-SEARCH-PARAM`, `REF-PAGE`/`REF-EXPR` en `rowLink`. feel-react: orden y búsqueda en la URL y en la lectura, `SearchBox`, `sort.ts`, enlace estirado en `DataTable`, `ItemList` y `CardGrid`. La fixture `store` ordena, busca en vivo y enlaza en el listado, y enlaza las tarjetas de la portada. **D4b** (hecha): `pagination` como objeto (`mode`, `pageSize`, `param`, `sizeParam`, `cursor`), scroll infinito por número o por cursor; id `CHK-PAGINATION`. feel-react: `<op>InfiniteQuery` en `api/`, `paging.ts`, `useSuspenseInfiniteQuery` y `prefetchInfiniteQuery`, componente `LoadMore`; desaparece el TODO de `infinite`. La fixture: las opiniones del detalle, por cursor; los destacados de la portada, de uno en uno. **D4c** (hecha): `selection`, `bulkActions` (expresión `selection.ids`), `kind: download` y columnas `hidden`/`toggleable`; ids `OBL-BULK-CONFIRM`, `CHK-SELECTION`, `CHK-DOWNLOAD`. feel-react: casillas en `DataTable`, `BulkBar`, `ColumnToggle` (elección en `ui.store`), `columns.ts` y `download.ts`. La fixture: el listado archiva en bloque, exporta a CSV y muestra la descripción a petición |
| D5 — navegación, overlays y documento | hecho | En dos partes. **D5a** (hecha): `document.title` (plantilla de la app y de la página), `breadcrumb` (`label`, `from`), `routing.redirects` y `routing.error`; ids nuevos ninguno (`REF-EXPR`, `REF-PAGE`, `CHK-ROUTE-DUP`, `CHK-DETAIL-FIELD` amplían su alcance). feel-react: hook de cabecera por página (`usePageHead`), `head.store.ts`, `breadcrumbs.gen.ts` en la región `breadcrumbs` del layout (desaparece su TODO), redirecciones y `defaultErrorComponent`. La fixture: título en la app, la edición de productos con su nombre en el título y en las migas, `/products` → el listado y `storefront/server-error`. **D5b** (hecha): `modals[].kind` (`modal`, `drawer`, `sheet`), `modals[].route` y `routed` en una sección `tabs`; id `CHK-MODAL-ROUTE`. feel-react: rutas hijas de la página, `use<Modal>Modal()` (abierto mientras coincide; cerrar vuelve), la acción `open` como enlace, pestañas por `useMatch`, componente `Drawer`. La fixture: el alta rápida es un drawer, una vista rápida con dirección (`preview/:id`) y las pestañas del detalle con subruta |
| D6 — datos vivos y caché | hecho | `refresh` (`every`, `onFocus`), `cache.fresh` y `realtime` (`sse`, `event`, `invalidates`) en las secciones que leen; `optimistic` (`true`, `remove`, `set`) en las `rowActions` `operation`; ids `CHK-LIVE-DATA` y `CHK-OPTIMISTIC`. feel-react: opciones de la query de la sección, `realtime.ts` (`useRealtime`) y `optimistic.ts` (`changeRows`, `withoutRow`, `patchRow`). Mocks: flujos SSE (`/__feel/emit`) y `delay` en los escenarios. La fixture: el listado escucha `/events/products` y borra al momento; el panel refresca sus indicadores cada minuto y al volver |
| D7 — i18n y formato | hecho | `i18n` (`default`, `locales`, `currency`, `timeZone`) y traducciones en `specs/<app>/i18n/<locale>.yaml` con las claves del árbol de textos (`gen/texts.js`); `feel i18n extract`; ids `OBL-I18N-MISSING`, `OBL-I18N-CURRENCY` y `CHK-I18N`. feel-react: `i18n.ts` (idioma fijo por carga, `localized`, `setLocale` recarga), catálogos, navegación, migas y título por idioma, `format.ts` con moneda y zona, `LocaleSelect` en la cabecera de los layouts, textos comunes en seis idiomas, skill `feel-react-i18n` y aviso de texto literal en `feel:check`. La fixture `store`: `es` y `en` (EUR, Europe/Madrid) con la portada en inglés |
| D8 — estado de cliente declarado | hecho | `state` en la app o en un módulo (`persist`: none, session, local; `shape`), acciones `set`, `add` (con `key`, sin repetir) y `remove`, `badge` en las acciones, `source` en `table`/`list`/`cards` y `state.*` en condiciones, `params` y `value`; ids `REF-STATE`, `CHK-STATE` y `CHK-STATE-SERVER`. feel-react: un store Zustand por estado (`update`, `reset`, persist), `client-state.ts` (`addTo`, `removeFrom`, `removeBy`), hooks suscritos y `Badge` en el botón o enlace. La fixture `store`: el carrito (`storefront/cart`), «Añadir al carrito» y «Carrito» con su número en el listado |
| D9 — política global de errores | hecho | `errors` en la app (`401`: signOut o `{ toast }`; `403` y `5xx`: forbidden/error, toast, `{ toast }` o `{ navigate }`; `offline`: banner o toast), región de layout `source: notifications` y `confirm` como objeto (`title`, `message`, `tone`, `confirmLabel`, `cancelLabel`); id `CHK-ERRORS`. feel-core: `gen/errors.js` (`errorPolicy`, `failurePolicy`, `confirmOf`). feel-react: `errors.gen.ts` (`reportError` en las acciones sin `on.error`, `reportReadError` en la `QueryCache`, sesión caducada que revalida las guardas, toast sin red), `onSessionExpired` en `http.ts`, `useOnline` y `OfflineBanner` (sembrado; en la región o en los providers), `ConfirmDialog` con título, botones y tono `warning`. La fixture `store`: 401 con aviso, 403 a `auth/forbidden`, 5xx con su toast, aviso sin red en sus dos layouts y el borrado del listado con su título y su botón |
| D10 — analítica y feature flags | hecho | `features` en la app (ids o `{ id, description, default }`), `feature` (`<id>` o `{ not: <id> }`) y `track` (`<evento>` o `{ event, props }`) en páginas, secciones y acciones; ids `REF-FEATURE`, `CHK-FEATURE` y `CHK-TRACK-DUP`. feel-core: `gen/features.js` (`withFeatures`, `featureShows`, `trackOf`, el contrato de `localStorage['<app>.features']` y del `CustomEvent` `feel:track`). feel-react: `features.gen.ts` (`isOn`, `VITE_FEATURES` en `env.ts`), `notFound` en la guarda y fuera de la navegación, `visible` derivado en secciones y acciones; `analytics.gen.ts` (`track`, `useTrackOnce`) y `analytics.ts` (del agente: `sendEvent`), eventos en `onEnter` de la ruta, al verse la sección y al pulsar la acción o enviar el formulario; sección en `docs/feel/architecture.md`. La fixture `store`: las opiniones de la portada tras `reviews` (encendida), «Pagar ahora» del carrito tras `new-checkout` (apagada), y eventos al ver un producto, al añadir al carrito y al verse los destacados |
| D11 — navegación móvil | hecho | `mobile.navigation` (`tabs`, `drawer`, `stack`) en la app y en los layouts, `modals[].mobile.presentation` (`modal`, `sheet`, `fullscreen`); ids `CHK-MOBILE-NAV` y `CHK-MOBILE-TABS`. feel-core: `gen/mobile.js`, la navegación de cada layout en `feel describe`. feel-expo (E3 de `PLAN-FEEL-EXPO.md`): pila, pestañas (`Tabs`, iconos con expo-symbols) o drawer (`NavigationMenu` sembrado, `DrawerButton`), cada módulo con su pila. feel-react no cambia (golden intacto). La fixture `store` no se toca: su heurística da drawer |

## Decisiones tomadas durante la implementación

### D11

- **Es diseño, no plataforma**: el bloque dice cómo se navega en un teléfono; cómo se pinta lo decide cada generador
  móvil. Los web lo ignoran, así que su golden no cambia.
- **Heurística sin bloque** (`mobileNavigation`): sin región `source: navigation` o sin entradas, `stack`; todas
  las entradas en el propio layout y entre 2 y 5, `tabs`; alguna en otro layout o más de 5, `drawer`; una sola,
  `stack`. Una barra de pestañas solo cambia entre lo suyo: una entrada de otro layout se perdería, el drawer
  puede llevar a cualquier sitio. La fixture `store` (Administración está en `admin-shell`) da `drawer`.
- **`mobile` de la app solo vale para los layouts con navegación**: uno sin ella (un login, un asistente) sigue
  en pila aunque la app pida pestañas. El del layout manda siempre; si pide pestañas o drawer sin la región, es
  `CHK-MOBILE-NAV`: las pestañas quedan en pila (no hay qué poner en la barra) y el drawer se mantiene (su menú
  lleva toda la navegación de la app).
- **5 pestañas como máximo** (`MAX_TABS`): es el límite de la barra de Android; pasarse es error. Una sola, una
  de otro layout o sin icono, aviso (`CHK-MOBILE-TABS`).
- **Iconos de Material Symbols**: `navigation.icon` es su nombre (`shopping_cart`). Es el vocabulario de diseño
  más extendido y lo pinta expo-symbols en Android y en la web; la tabla a SF Symbols (iOS) vive en feel-expo.
- **El modal en el móvil**: `sheet` para `kind: sheet` y `drawer` (no cabe un panel lateral); `modal` si no. Lo
  generará feel-expo en E5, con las páginas.
- **Evolución**: el `mobile` de la app y el de cada layout entran en la foto solo si se declaran (las fotos de
  antes no cambian).

### D10

- **Flags sin proveedor, con un contrato de lectura**: las encendidas son la lista JSON de
  `localStorage['<app>.features']` si existe; si no, las del build (`VITE_FEATURES`); si no, las de `default: true`.
  Se leen una vez por carga (cambiar una pide recargar, como el idioma en D7). localStorage manda para poder probar
  una flag en un navegador y en la aceptación sin otro build; una flag no es seguridad (para eso, roles y permisos).
- **`{ not: <id> }` además del plan**: lo viejo que convive con lo nuevo (la vista clásica mientras la nueva está
  apagada). No hay `features.*` en las condiciones: una flag decide si algo existe, no cómo se comporta.
- **Una página apagada no existe** (notFound en su guarda, antes del acceso) y su entrada de la navegación no sale;
  una sección apagada, como una con `visible` falso, no carga nada; una acción, se oculta (su `visible` la incluye).
- **Cuándo se registra un evento**: la página al entrar en su ruta (`onEnter`: props de `route.*`, `query.*`,
  `session.*`), la sección cuando se ve (tras cargar lo que lee, una vez por montaje), la acción al pulsarla (antes de
  confirmar) y el submit al enviar ya validado (con `form.*`). Las props son como `params` (`REF-EXPR`).
- **El evento es un `CustomEvent` `feel:track` en window** además de `sendEvent` (`analytics.ts`, del agente): así la
  aceptación lo ve sin código del generador y las herramientas de desarrollo también. Un proveedor que falla no rompe
  la página.
- **Fuera del plan, `CHK-FEATURE`**: una flag declarada dos veces (error) o que nada usa (aviso). `CHK-TRACK-DUP`
  compara el conjunto de claves de las props: el mismo evento con otras claves mide otra cosa.
- **Aceptación**: cada página se prueba con las flags por defecto (la suya encendida si la tiene, para probarla
  entera) y, con la flag al revés, la página no existe y la sección o la acción aparecen o desaparecen. Los eventos
  se comprueban por nombre y por las props que se saben de antemano (literales, `route.*`, `item.*` de la primera
  fila). Un `link` externo y un `submit` no tienen caso propio: el primero abre otra pestaña y el segundo pide
  rellenar el formulario.
- **Evolución**: las flags entran en la foto de la app; `feature` y `track` son parte del spec de la página.

### D9

- **El `on.error` de la acción manda; la política cubre lo que nadie recoge**: una acción sin `on.error` (operación,
  formulario, descarga, acción masiva) y las lecturas. Una clave sin declarar deja lo de siempre (el texto común en
  la acción, el error de la ruta en la lectura); sin `errors`, lo emitido es idéntico a lo de antes.
- **Lecturas: navegar siempre, avisar solo al refrescar.** Una lectura que falla al cargar ya enseña su error (la
  sección o `routing.error`): un toast encima repetiría el aviso. `toast` en una lectura es para la que falla con
  datos en pantalla (refresco, `refresh.every`). Los 5xx de una lectura se reintentan antes (como antes de D9).
- **Forma única en `gen/errors.js`**: los atajos (`forbidden`, `error`, `signOut`, `toast`, `banner`) se resuelven
  contra `routing` en el modelo (`model.errors`: `unauthorized`, `forbidden`, `server`, `offline`); un texto null es
  el común de cada generador. Los textos del spec van al árbol (`app.errors.<clave>.toast|banner`) y se traducen.
- **401 más que el ejemplo del plan**: `signOut` ya era lo que pasaba; con `errors.401`, la sesión que caduca y no se
  renueva además **revalida las guardas** (`router.invalidate`): una página autenticada lleva al login con la vuelta
  (`?redirect`) y una pública se queda. `{ toast }` lo dice. `http.ts` cierra la sesión una sola vez aunque fallen
  varias peticiones (`endSession`) y lo cuenta con `onSessionExpired`.
- **El router se registra, no se importa**: `errors.gen.ts` lo usa la `QueryCache` (`query-client.ts`), que importa
  el router; `router.gen.tsx` le pasa `navigate` e `invalidate` con `routeErrorsWith` y así no hay ciclo.
- **Sin conexión**: `banner` es `OfflineBanner` (del agente, sembrado; `useOnline` con `useSyncExternalStore`) en la
  región `source: notifications` de los layouts que la tienen o, si ninguno la tiene, en los providers; `toast`
  avisa al perder la red. Las peticiones que fallan sin red siguen la regla de siempre (no hay un tercer aviso).
- **`confirm` como objeto**: el texto suelto sigue valiendo (es el mensaje; `feel migrate` no lo reescribe). `tone`
  por defecto: `error` en un `DELETE`. `confirm()` acepta el texto o el objeto del catálogo de mensajes.
- **Fuera del plan, `CHK-ERRORS`**: atajos sin su página en `routing`, destinos con parámetros de ruta y dos regiones
  `notifications` en un layout (error); `401` sin `auth` o sin `routing.login`, una región `notifications` sin
  `offline: banner` y un layout sin ella cuando otros la tienen (aviso). Los destinos que no existen, `REF-PAGE`.
- **Aceptación**: confirmar busca el diálogo por su `title` y pulsa su `confirmLabel` (o los comunes); el fallo 500
  de una acción sin `on.error` espera lo de la política; por página, la primera lectura visible con 403 lleva a su
  destino y con 500 a `routing.error` si la política lo dice; una vez por app, una sesión caducada (la lectura y
  `auth.refresh` con 401) vuelve al login con la vuelta; en la portada, sin red (`context.setOffline`) aparece el
  aviso y se va al volver. El aviso es role=alert. El toast de refresco fallido no se prueba en el navegador (pide
  reloj y reintentos): lo cubre la forma del código (test de feel-react).

### D8

- **El ámbito es el sitio, no una clave.** El plan decía `scope: app | module`: un estado en `app.feel.yaml` vale en
  toda la app y uno en `module.feel.yaml`, solo en las páginas y layouts de ese módulo (su store va en el chunk del
  módulo). Así no hay dos formas de decir lo mismo. El `id` es camelCase (`state.<id>` es una expresión).
- **Más que el ejemplo del plan**: un estado que nadie puede ver no sirve, así que una colección pinta una lista del
  estado con `source` (sin operación, paginación, orden, búsqueda, filtros, selección ni datos vivos: el schema lo
  impide), `add` y `remove` llevan `key` (add reemplaza en su sitio el que tiene la misma; remove quita por ella)
  y `set` sin `value` vacía. Claves deducidas de los textos: `add-cart-items`, `set-cart-items`…
- **Dónde vale `state.*`**: condiciones (también `visible` de secciones, columnas y pestañas), `params` de acciones
  y de formularios y `value`. No en los `params` de una lectura ni en `options` (`REF-EXPR`): su clave de caché y
  su precarga en el loader no pueden depender de algo que cambia sin navegar. Un estado que no existe, de otro
  módulo o un campo que no tiene es `REF-STATE`. Fuera del plan, `CHK-STATE` (ids repetidos, un `badge` que no es
  un número, un literal de otro tipo). `CHK-STATE-SERVER` avisa de un objeto del `shape` con todos sus campos (dos
  o más) en la fila de la respuesta de una lectura.
- **El badge, dentro de la acción.** Su número va tras la etiqueta, en el botón o enlace, y con 0 no se ve: el
  nombre accesible es «Carrito» o «Carrito 1». La aceptación lo busca con `badged` (etiqueta y, opcional, el
  número); el resto de pasos siguen con el nombre exacto.
- **El badge del layout queda fuera.** Las acciones de las regiones de un layout se validan (también su estado y su
  `badge`), pero ningún generador las pinta todavía (ni antes de D8): el contador de la cabecera espera a que se
  generen. En la fixture, «Carrito» es una acción del listado.
- **feel-react**: un store por estado (`src/common/stores/<id>.store.ts` o `src/modules/<m>/stores/`; si el id choca
  con uno del proyecto, `<id>-state.store.ts`) con sus interfaces, `empty()`, `update(change)` y `reset()`; persist
  en sessionStorage o localStorage con la clave `<app>.<id>`. Los hooks se suscriben al store entero
  (`const cartState = useCartStore()`) cuando lo leen; las acciones lo cambian con `getState().update(…)` y solo son
  async si confirman o navegan. El schema Zod de un formulario lee el estado con `getState()` al validar.
- **Aceptación**: añadir suma uno en el badge que cuenta esa lista (y sigue tras recargar si se guarda); en la
  página con `source`, lo añadido desde otra página (llegando por su navegación, o por la dirección si se guarda)
  se ve, y se quita con `remove` o se vacía con `set`. Al cargar, el estado está vacío: las condiciones que lo
  leen se evalúan con él.
- **Evolución**: los estados entran en la foto de la app, y una página que usa uno cambia si cambia su declaración.
  El preview no cambia: ni el badge ni `source` cambian a dónde se navega.

### D7

- **Una sola parte.** El núcleo es neutral: `gen/texts.js` saca del spec un árbol de textos con las claves del diseño
  (`app`, `modules.<m>.pages.<p>.sections.<s>.fields.<campo>.label`…; las acciones, por su `id` o por la clave que
  se deduce: `delete-product`, `go-product-detail`, `submit`, `sign-out`). Es la fuente de `feel i18n extract`, de la
  validación y de los catálogos de feel-react, que lo traduce (`model.textsIn`) y le da la forma de su código
  (claves camelCase y `actionKeys`). Sin `i18n`, lo emitido es idéntico a lo de antes.
- **Traducciones anidadas, no planas** (el plan decía `<módulo>.<página>.<sección>.<campo>.label`): un campo
  `category.name` no rompe la ruta y quien traduce ve la estructura. `feel i18n extract` deja vacío lo nuevo con su
  original como comentario, conserva lo traducido y quita lo que sobra. Un texto vacío sale en el idioma por
  defecto. Ids nuevos fuera del plan: `CHK-I18N` (idioma por defecto fuera de `locales`, traducciones sin uso, claves
  de más, un `{marcador}` que el original no tiene) y `OBL-I18N-CURRENCY` (valores `format: currency` sin
  `i18n.currency`: es una decisión).
- **Un idioma por carga.** El plan decía «contexto + Intl» y el idioma en `ui.store`. Pero los textos se leen en
  constantes de módulo (catálogos, `texts` de los hooks, schemas de Zod, formateadores): cambiar de idioma en
  caliente obligaba a reescribir cada vista. `i18n.ts` fija `LOCALE` al cargar (lo elegido, guardado en
  `<app>.locale`; si no, el navegador; si no, `default`) y `setLocale` lo guarda y recarga: textos, formatos y
  mensajes de validación salen en él sin suscribirse a nada y las vistas no cambian. Por eso no va en `ui.store`.
  Cada catálogo lleva todos los idiomas (`localized({ es, en })`); partirlos por idioma es una optimización
  posterior.
- **Qué se traduce**: los catálogos de módulo, `APP_TITLE` y la navegación, las migas, la plantilla del título
  del documento y los textos comunes (`common/messages.ts`, del agente: se siembra con los de `en`, `es`, `fr`,
  `de`, `pt` e `it`; otro idioma, en inglés con un `TODO(feel)`). `format.ts` toma de `i18n.ts` el idioma, la moneda
  y la zona; `locale.ts` ya no se siembra con `i18n`. `<html lang>` es el del idioma.
- **Selector**: `LocaleSelect` (generado, fuera de `COMPONENTS`: no tiene variantes) en la cabecera de los layouts
  sembrados cuando hay más de un idioma. La skill `feel-react-i18n` y el `src/test/locale.ts` de Vitest (jsdom dice
  en-US) también solo entonces.
- **Aceptación**: un caso por app, en la portada (o la primera página con título cuyo layout tiene cabecera): el
  adaptador elige el idioma (`chooseLocale`, por la etiqueta del selector), `<html lang>` cambia, el h1 sale
  traducido y sigue así al recargar. Playwright navega con `locale` = el idioma por defecto, así el resto de casos
  no cambia.
- **Evolución**: los idiomas, la moneda y la zona entran en la foto de la app; las traducciones no (no cambian nada
  que escriba el agente). El preview sigue en el idioma por defecto.
- **`feel:check`** avisa (no falla) de texto escrito entre una etiqueta y su cierre en las vistas.

### D6

- **Una sola parte.** Las claves son opciones de la lectura que ya existe; no hay componentes nuevos ni cambios
  en las vistas sembradas (la guía del constructor solo dice que no se duplica en la vista).
- **La política de datos es neutral** (`liveDataOf`, `durationMs`: `500ms`, `30s`, `1m`, `2h`). Solo en secciones que
  leen: `form`, `hero`, `content`, `tabs` y `custom` la rechazan en el schema (`custom` porque su hook lo escribe el
  agente: el generador la ignoraría en silencio). `CHK-LIVE-DATA`, id nuevo fuera del plan: sin operación, una
  operación que no lee, `refresh` sin `every` ni `onFocus` o un `invalidates` que no lee.
- **feel-react**: `refresh`/`cache` son `refetchInterval`, `refetchOnWindowFocus` y `staleTime` sobre las queryOptions
  de la sección, solo en el hook: el loader precarga con las de siempre (misma clave). `onFocus` respeta
  `cache.fresh` (por defecto, los 30 s de `query-client.ts`): al volver, solo se pide lo que ya no está fresco.
- **`realtime`**: el evento solo avisa; los datos llegan por la lectura de siempre. `useRealtime(path, event, keys)`
  comparte un `EventSource` por flujo (relativo a la URL base de la API, con cookies; `EventSource` no manda la
  cabecera `Authorization`) e invalida por prefijo de operación (`[...catalogKeys.all, 'listProducts']`: todas sus
  variantes de búsqueda, orden y página), la de la sección más las de `invalidates`, que cuentan como usadas por la
  página (evolución). El plan decía SSE «con `invalidates`»; se añade `event` (por defecto, `message`).
- **`optimistic` es de las `rowActions` `operation`** de una colección (la fila que cambia es la de la sección; en
  otro sitio o en otra clase de acción, `CHK-OPTIMISTIC`). `optimisticOf` decide qué cambia: `remove` quita la fila,
  `set` le pone valores literales y `true` lo deduce (un `DELETE` quita; si la acción envía campos del cuerpo, se le
  ponen esos). Si no se puede deducir, `CHK-OPTIMISTIC` y un `TODO(feel)`. Las acciones masivas no son optimistas
  (por ahora).
- **El cambio no vive en `mutations.gen.ts`** (como decía el plan): las mutaciones son por servicio y no saben qué
  lectura pinta la página. Vive en el `run` de la acción, en el hook: `changeRows` cancela las lecturas en curso,
  cambia las filas de todas las variantes en caché (lista, sobre `{ items }` o páginas de un scroll infinito) y
  devuelve cómo deshacerlo; en el `catch`, `undo()` antes del `on.error`. Tras el éxito se invalida la operación
  (salvo que `on.success.reload` ya lo haga).
- **Mocks**: un flujo SSE no se queda abierto (la aceptación espera a la red quieta, `networkidle`): cada GET
  entrega los eventos pendientes de `/__feel/emit` y se cierra con `retry: 1000`, y el navegador vuelve a conectar.
  `mockData.events` lista las rutas. Un escenario lleva `delay` (ms) para que la prueba vea el estado intermedio.
- **Aceptación**: «X se vuelve a pedir cada N» instala el reloj de Playwright antes de entrar y salta el intervalo
  (`clock.fastForward`) esperando la petición; «un evento de /ruta vuelve a pedir X» emite y espera la petición;
  «Y quita la fila al momento y la devuelve si falla» (solo `remove`: lo que pone `set` depende del formato con que
  se pinte) con un 500 que tarda 1,5 s. `onFocus` y `cache` no tienen caso: los cubre el código generado.
- **Fixture**: el listado escucha `/events/products` y «Borrar» es optimista; el panel refresca los indicadores
  cada minuto y al volver a la pestaña, frescos 30 s.

### D5

- **Dos partes**: D5a (documento, migas, redirecciones, error) y D5b (drawers, modales con URL, pestañas con ruta).
- **El registro de la página es neutral** (`pageRecord`): el primer `detail`/`stats` de primer nivel o los `defaults`
  del primer formulario. Es lo que leen `item.*` en `document.title` y `breadcrumb.from`; no se inventa una raíz
  nueva. Las plantillas son texto con `{expr}` (`templateParts`); `{page}` solo en la de la app.
- **Las migas salen de las rutas** (`breadcrumbTrail`): las páginas cuya ruta es un prefijo de la de la página, por
  segmentos (también `/`, la portada). No se declara un árbol aparte: anidar rutas es el diseño. TanStack Router no
  las sabe (las páginas son hermanas bajo su layout), así que `breadcrumbs.gen.ts` lleva el rastro por id de ruta y
  `useBreadcrumbs()` toma el de la última coincidencia, con los params actuales.
- **Título y miga actual, desde la página**: `use<Página>Head()` (generado, en el archivo de la página; la vista lo
  llama arriba) lee el registro con `useQuery` (las mismas queryOptions que su sección: no suspende la página ni pide
  dos veces) y llama a `usePageHead(title, crumb)`, que pone `document.title` con la plantilla de la app y deja la
  miga en `head.store.ts` para el layout. No usa `head` de TanStack Router: sus loaders solo precargan (no devuelven
  datos) y el registro llega por Query. Una vista anterior a D5 sin la llamada no tiene título.
- **Redirecciones**: una ruta hija de la raíz con `beforeLoad` que lanza `redirect({ replace: true })`. Sin
  parámetros (`CHK-ROUTE-DUP` si los lleva, si tapa una página o se repite).
- **`routing.error`** es el `defaultErrorComponent` del router (perezoso, como el resto de páginas): una ruta que
  falla al pintar o al cargar. Las secciones siguen recogiendo sus errores en su `AsyncBoundary`. La aceptación no
  puede provocar ese fallo sin tocar la app: se prueba la página en su propia ruta (`/error`). Una página de error no
  debe leer la ruta ni la query (se pinta en la ruta que falló).
- **Aceptación**: el caso de carga comprueba el título del documento (`toHaveTitle`, con el registro del mock), «las
  migas llevan a X» (`labels.breadcrumbs`, cada miga y un clic en la primera) y «/antigua lleva aquí».
- **D5b, subrutas** (`childRoutes`): un modal con `route` y cada pestaña (salvo la primera) de una `tabs` de primer
  nivel con `routed` son rutas hijas de la página, sin componente: la página pinta el modal o la pestaña según
  coincidan (`useMatch` con `shouldThrow: false`); heredan la guarda y los search params. El plan decía
  `tabs[].routed`; va en la sección, porque la primera pestaña es la propia página y mezclar pestañas con y sin ruta
  no tiene una activa clara.
- **D5b, modales con dirección**: la acción `open` es un enlace (`search: true` conserva filtros y orden); sus
  secciones leen la ruta del modal (`getRouteApi` de la ruta hija: sus parámetros y los de la página). Cerrar navega
  a la página, salvo si ya no coincide (atrás cierra el `<dialog>`, y su `onClose` no debe volver a navegar).
  `CHK-MODAL-ROUTE`: una subruta con la forma de otra ruta (los parámetros cuentan como cualquier tramo), un `open`
  sin los parámetros del modal, `routed` fuera de sitio.
- **D5b, `kind`**: `drawer` es un componente sembrado nuevo (`<dialog>` nativo con `modal-end`); `sheet` es el `Modal`
  con `position="bottom"`.
- **D5b, aceptación**: abrir un modal con dirección comprueba la URL; «atrás cierra el modal» y «el modal se abre
  desde su dirección»; una pestaña `routed` comprueba su dirección y «se abre desde su dirección».
- **El registro de la página** también se busca en la primera pestaña (lo que se ve al entrar).
- **Fixture**: `document.title: "{page} · Store"`, `routing.redirects` (`/products` → el listado), `routing.error`
  (`storefront/server-error`, creada con `feel add page`) y la edición de productos con `document.title` y
  `breadcrumb.from` (`item.name`); su layout `admin-shell` ya tenía la región `breadcrumbs`. D5b: el alta rápida del
  listado es un `drawer`, «Vista rápida» abre `preview/:id` desde cada fila y las pestañas del detalle llevan
  `routed` (`/catalog/:id/reviews`).

### D4

- **Tres partes, un commit cada una** con `react-check` en verde: D4a (orden, búsqueda, `rowLink`), D4b (scroll
  infinito) y D4c (selección, acciones masivas, descarga, columnas que se ocultan).
- **La URL de una colección es neutral** (`collectionKeys` en `gen/model.js`): `<sección>Page` y `<sección>Sort`, y la
  búsqueda con el nombre de su parámetro (como los filtros). La comparten los generadores y la aceptación la
  comprueba. El orden va en la URL siempre como `-price`; `sort.format` (`signed`, `colon`, `comma`) solo cambia lo
  que recibe la API (`encodeSort`).
- **`collectionQuery(section, op)`** es la única lectura de `sort`/`search`: el parámetro del orden es el declarado o
  el primero de `sort`, `sortBy`, `orderBy`, `order_by`, `ordering` que tenga el contrato; una tabla con columnas
  `sortable` ordena aunque no declare `sort`. Sin parámetro en el contrato (`CHK-SORT-PARAM`, `CHK-SEARCH-PARAM`)
  el estado sigue en la URL y el hook deja un `TODO(feel)`: el generador no ordena ni filtra en el cliente.
- **Cambiar el orden o la búsqueda vuelve a la primera página.** La búsqueda en vivo reemplaza la entrada del
  historial y el hook lee la URL con `useDeferredValue`: la tabla sigue a la vista mientras carga la siguiente en
  lugar de suspenderse (y la caja no pierde el foco). `SearchBox` guarda lo escrito, espera 300 ms sin depender del
  hook de debounce (es un componente sembrado, está en todos los proyectos) y es `role=search` + `searchbox`.
- **`rowLink` es un enlace «estirado»**: el contenido de la primera celda (o el título de un elemento o tarjeta) va
  en un `Link` con `after:absolute after:inset-0` y la fila es `relative`; las acciones de la fila quedan encima
  (`relative z-10`). Nada de `onClick` en `<tr>`/`<li>` (`jsx-a11y` lo rechaza y no se navega con teclado). Sus
  params, como los de una acción `navigate` de la fila: los que faltan salen del campo que se llama igual.
- **El servidor de mocks lee la query**: `mockData` dice por operación con qué parámetros busca (texto en cualquier
  campo de la fila) y ordena una colección, y `mockRespond` recibe `query`. Sin esa pista, la responde como antes.
- **Aceptación**: «ordenar por X va a la URL y ordena las filas» (pulsa la cabecera, `aria-sort`, la primera fila
  según el mock), «buscar Y va a la URL y filtra» (`role=searchbox`; el texto de la segunda fila, la primera
  desaparece) y «un clic en Z lleva a su página». `labels.search` cuando `search` no trae `label`.
- **Componentes sembrados**: `DataTable`, `ItemList`, `CardGrid` y las secciones de colección ganan `rowLink` y
  `search`; un proyecto anterior a D4 compila (el hook devuelve más de lo que la vista usa) pero no pinta la caja
  ni el enlace hasta que su agente copie las piezas. `search-box` es un componente nuevo con su variante de tamaño.
- **D4b, la paginación es un dato neutral** (`paginationOf`): `pagination` sigue aceptando `none|pages|infinite` y,
  como objeto, `mode`, `pageSize`, `param`, `sizeParam` y `cursor: { param, next }`. Los parámetros salen del
  contrato si no se declaran (`page`, `pageNumber`, `page_number`; `size`, `pageSize`, `page_size`, `limit`,
  `perPage`, `per_page`). El cursor solo vale con `infinite` (no sabe volver atrás). Sin parámetro de página
  (`CHK-PAGINATION`) se carga una página y el hook deja un `TODO(feel)`.
- **D4b, el scroll infinito no va en la URL** (no hay página que compartir): la clave de caché lleva la
  paginación de la sección (`[...keys.op(params), 'infinite', paging]`) y las `infiniteQueryOptions` viven en
  `api/<servicio>/queries.gen.ts` (`<op>InfiniteQuery(params, paging)`) para que el loader de la ruta las comparta
  sin importar el módulo. `common/lib/paging.ts` pone la página (y el tamaño) en la query y decide la siguiente: el
  cursor de `next`; si no, la página más uno mientras no se pase de `total`, o mientras la página llegue llena
  (`pageSize`) o traiga filas. Invalidar la operación (reload) también vacía sus páginas.
- **D4b, `LoadMore`** (componente sembrado nuevo) pide la siguiente página cuando entra en pantalla
  (`IntersectionObserver`) y también al pulsarlo (teclado, entornos sin observer). Por páginas, con `pageSize` y sin
  total, «siguiente» se habilita mientras la página llega llena.
- **D4b, el servidor de mocks pagina** si sabe el tamaño (`pageSize`): por número (y reescribe `totalPages`,
  `pageCount` o `pages` del ejemplo) o por cursor (el desplazamiento como texto, en `cursor.next`). Aceptación:
  «pasa a la página siguiente» (`labels.next`, la URL y otra fila) y «carga más al llegar al final» (baja al final:
  la fila de la segunda página se añade a la primera), también en una pestaña.
- **D4c, la selección es estado del hook** (`useState` de los `rowKey`), no de la URL: es de la página y se vacía
  tras una acción masiva correcta. `selection` y `bulkActions` solo en `table` (`SCHEMA` en otro sitio). Las
  acciones masivas son `operation`, `download` o `custom` (`CHK-SELECTION`); `selection.ids` es una raíz nueva de la
  gramática, solo válida en sus `params` (`REF-EXPR` fuera). `OBL-BULK-CONFIRM` es el `OBL-DELETE-CONFIRM` de las
  masivas.
- **D4c, columnas**: `hidden` sin `toggleable` no se genera; las `toggleable` se eligen en `ColumnToggle` y la
  elección se guarda por tabla (`<página>#<sección>`) en `ui.store` (persistido), no en la URL: es una preferencia,
  no algo que se comparta. `common/lib/columns.ts` decide cuáles se ven.
- **D4c, `kind: download`** lee con un `fetch` propio (`common/lib/download.ts`, con la sesión y el error del
  cliente), porque el cliente tipado espera JSON y la respuesta es un archivo. Nombre: `Content-Disposition` o
  `downloadName` (`filename` o el id de la sección, y `format` o la extensión del tipo de la respuesta,
  `op.responseMedia`). No pide `on.success`; si falla, el aviso común. La aceptación espera el evento de descarga y
  su nombre.
- **D4c, aceptación**: «X se ejecuta sobre lo seleccionado» (marca la primera fila, pulsa, confirma, outcome) y su
  error, «X descarga el archivo» y «la columna Y se puede mostrar/ocultar» (`labels.columns`). Contrato de
  accesibilidad: una casilla por fila en su `row` y el botón `labels.columns` que abre una casilla por columna.
- **Fixture**: el listado cambia el filtro `q` por `search: { live: true }`, ordena por nombre (y precio) y enlaza
  cada fila al detalle; `listProducts` gana el parámetro `sort`. Las tarjetas de destacados de la portada enlazan.
  D4b: `listProductReviews` pagina por cursor (`cursor`, `limit`, `{ items, nextCursor }`) y las opiniones del detalle
  la recorren en scroll infinito de una en una; los destacados de la portada pasan a `pageSize: 1`. D4c: el listado selecciona varias filas y las archiva
  (`archiveProducts`, con confirmación), exporta a CSV (`exportProducts`, `text/csv`) y tiene «Descripción» oculta
  que se puede mostrar.

### D3

- **Tres partes, un commit cada una** con `react-check` en verde: D3a (campos compuestos, búsqueda y `defaults`),
  D3b (`steps`, `unsaved`) y D3c (`upload`, `validation.remote`).
- **Los campos de un `group` llevan el nombre relativo** (`width` → `dimensions.width`) y se aplanan con
  `formFields` (`gen/model.js`): con su nombre completo y heredando el `visible` (`all`), `disabled` y `readonly`
  (`any`) del grupo. Así validación, reglas, aceptación y schema trabajan sobre las hojas; solo la configuración de
  la vista conserva el árbol. `allFields` (= `nestedFields` de `lib/app.js`) recorre todo lo declarado (widgets,
  operaciones). Los fragmentos se expanden también dentro de grupos y filas.
- **Un `repeater` es una hoja** (una lista) y sus `fields`, los de cada fila con nombre relativo. Las filas solo
  llevan campos simples (el schema lo exige) y ni condiciones, ni `reset`, ni opciones que dependan del formulario
  (`CHK-CONDITION`): una fila con lógica propia es otra página o un modal (`references/forms.md`).
- **`validation.min`/`max` cuentan elementos** en `repeater` y `multiselect`; `required` es «al menos uno».
  `daterange` es `{ from, to }` con `to >= from`; opcional y vacío se envía `undefined`.
- **`combobox`** filtra en el cliente con `options` fijas o de una operación; con `options.search` busca en el
  servidor con el parámetro de query `q` (`CHK-OPTIONS-SEARCH` si no lo tiene o no es una lectura, o si `search`
  está en otro widget). Sin texto no busca. Con un valor prellenado y sin buscar, enseña el valor (no hay etiqueta).
- **`defaults`** es la lectura que prellena: `useSuspenseQuery` antes de `useForm` y `valueOr(initial, ruta,
  vacío)` por campo, que vuelve al vacío si el dato falta o no tiene el tipo del control (un número en un input va
  como texto). El loader de la ruta lo precarga. `CHK-FORM-DEFAULTS` avisa de lo que no trae la respuesta.
- **Aceptación**: los valores iniciales salen de la respuesta del mock de `defaults`, así que «aparece», «espera» y
  «no se envía sin» siguen al prellenado (el obligatorio prellenado se vacía antes de enviar; los casos que el
  prellenado hace imposibles no se emiten). Contrato de accesibilidad nuevo: un `group` y cada fila son `role=group`
  con nombre («Variantes 4»), los botones de fila usan `labels.add`/`labels.remove`, el combobox ofrece
  `role=option` y el segundo campo de un rango es «<etiqueta> <labels.until>». `acceptanceLabels(model)` dice qué
  textos debe exportar el adaptador. Caso nuevo: «añade y quita filas».
- **`collectionOf` distingue un sobre de colección (`envelope`)** de un registro con listas dentro: el detalle de
  un producto con `tags` y `variants` sigue siendo un registro. `valueKind` lleva el tipo de los elementos de una
  lista con enum (`items`), para validar un `multiselect` con los valores del contrato.
- **`FormSection` y `form-controls` son sembrados**: un proyecto anterior a D3 sigue compilando (su
  `FormSection` ignora `fields` anidados) pero no pinta los widgets nuevos hasta que su agente copie las piezas.
  Los textos comunes nuevos (`add`, `remove`, `until`, `noOptions`) van en `src/common/messages.ts` (sembrado).
- **D3b, `steps`**: cada campo de primer nivel en un paso (`CHK-FORM-STEP`; un group va entero). El paso es un
  search param (`<sección>Step`); el hook filtra `fields` al paso actual, `next()` hace `form.trigger` de sus campos
  y `back()` vuelve; los campos de otros pasos conservan su valor y el schema entero se comprueba al enviar en el
  último. La vista pinta `Steps` en el hueco nuevo `header` de `FormSection` y cambia el envío por «siguiente» hasta
  el último paso. Aceptación: lo que se ve al entrar es el primer paso, el envío rellena paso a paso
  (`labels.next`) y «no se envía sin» pasa a «no pasa de <paso> sin» en el primero.
- **D3b, `unsaved: confirm`**: `useBlocker` con el `confirm` común solo al cambiar de ruta (un paso o un filtro
  cambian el search param, no se bloquean) y aviso del navegador al cerrar. `isDirty` sale de `useFormState` (leído
  de `form.formState` en el callback no se calcula) y una marca `sent` deja pasar la navegación de `on.success`;
  después, lo enviado pasa a ser el valor inicial. Caso nuevo: «pide confirmación al salir con cambios» (escribe en
  el primer campo de texto y pulsa una navegación de la sección). `steps` y `unsaved` fuera de un `form` son
  `SCHEMA`.
- **D3c, archivos**: `upload` agrupa los límites (`accept`, `maxSize` como `2MB`; sin ninguno es `OBL-UPLOAD-LIMITS`)
  y, con `operation`, la subida aparte: `uploadFile` (XHR, porque fetch no informa del progreso de una subida) con
  la sesión y el error del cliente; el campo guarda `upload.value` de la respuesta (por defecto `id`). Sin
  `operation` el `File` viaja en el cuerpo del formulario, que debe ser multipart (`CHK-UPLOAD`); para que el tipo
  cuadre, openapi-typescript genera `format: binary` como `Blob`. Una subida con parámetros de ruta deja un
  `TODO(feel)`. `FileUpload` es un campo controlado: comprueba el tamaño, pinta el progreso y, al terminar, el nombre
  (la aceptación lo espera antes de enviar). Desaparece el `z.any()` con TODO de `file`.
- **D3c, validación remota**: un `refine` del schema que llama a la operación con el cliente tipado (no con
  `queryClient`: un módulo no importa de `app/`, y sin caché, porque la respuesta de antes no sirve). 2xx vale, 4xx
  muestra el mensaje; sin servidor (red, 5xx) se deja pasar: el envío se comprueba allí. El valor va en el parámetro
  de query `param`, el que se llama como el campo o el único (`remoteParam`; `CHK-REMOTE-VALIDATION` si no hay o no
  es una lectura). Caso nuevo: «<campo> rechazado por el servidor lo avisa» (escenario 409 del mock).
- **Fixture**: la edición de productos se prellena con `catalog.getProduct` y gana etiquetas (multiselect),
  medidas (group), variantes (repeater, máx. 5), disponibilidad (daterange) y producto relacionado (combobox que
  busca con `searchProducts`); el alta rápida, una categoría (combobox que filtra en el cliente), una disponibilidad y un
  producto relacionado obligatorios, para que la aceptación los rellene en el navegador. `ProductInput` gana esos campos y `featured` con `example: false` (el ejemplo del mock no
  lo marca y el caso «aparece» sigue; un `default` lo volvería obligatorio en los tipos generados). El caso «Subcategoría espera a Categoría» ya no se emite en esta página: la
  categoría llega prellenada (lo sigue cubriendo `conditions.test.js`). D3b: `admin/product-new` (creada con `feel
  add page`) es un alta en dos pasos con `unsaved`; la edición también lleva `unsaved`. D3c: el alta gana una imagen
  (`catalog.uploadImage`, multipart) y su nombre se comprueba con `catalog.checkProductName` (deja de usar el
  fragmento: un `use` no se sobrescribe).

### D2

- **Una condición tiene un solo operador** (`when` + uno de `eq|ne|in|has|empty`; el schema lo exige) y se
  combina con `all`/`any`/`not`. `when` usa la gramática de expresiones de D0. Los valores del formulario se
  comparan **como texto** (un select de números da `'3'`): así `eq: 3` y `eq: "3"` valen lo mismo.
- **Raíces por sitio**: campos de formulario, `form`/`session`/`route`/`query`; `required` solo `form` y
  `session` (se evalúa en el schema, al enviar, donde no hay ruta); secciones, columnas y pestañas,
  `session`/`route`/`query`; acciones, las de su sitio (`item` en `rowActions`, `form` en un formulario).
  Lo demás es `REF-EXPR`. El permiso por sección que D1 dejó para aquí es `visible: { when: session.permissions, has: … }`.
- **`CHK-CONDITION`** (aviso): comparar un campo con un valor fuera de sus opciones fijas o del enum del cuerpo;
  `disabled`/`readonly`/`required`/`reset` fuera de un formulario; cualquier condición en un filtro (comparten la
  definición de campo, pero un filtro no se genera con condiciones: mejor avisar que ignorar en silencio).
- **Neutral**: `gen/conditions.js` (parser, expresiones, comparaciones y un evaluador de tres valores: `null` si
  falta el dato). `fieldRules` separa `required` fijo de `requiredWhen`; un `required` condicional manda sobre el
  del contrato. La aceptación evalúa con lo que sabe (la sesión de la prueba, la fila, los valores que va
  poniendo): no pulsa acciones cuyo `visible` no se cumple seguro, el envío salta lo oculto, lo desactivado y lo
  que espera, y hay tres casos nuevos: «al elegir X aparece Y», «Y espera a X» y «Y se vacía al cambiar X».
  `chooseFirst` espera a que haya opciones (las remotas llegan tarde) y `chooseNext` cambia un select.
- **feel-react**: un único traductor condición → TypeScript (`src/scaffold/conditions.js`) sobre
  `common/lib/conditions.ts` (`same`, `oneOf`, `has`, `isEmpty`), que solo se emite si la app usa condiciones.
  Los campos y la fila se leen con `fieldValue` (rutas con punto, sin depender del tipo de la fila).
  - Un campo con `visible` queda **fuera de `fields`** (spread condicional), así `FormSection` no cambia para
    ocultar. `disabled`/`readOnly` van en `FieldConfig` y `FormSection` los pasa como atributos, no por
    `register` (con `register({ disabled })` el valor no se envía).
  - Un campo obligatorio que puede estar oculto, o con `required` condicional, es opcional en el schema más un
    `refine` que lo exige cuando se cumple la condición. Los campos ocultos se envían con su valor (el inicial).
  - Opciones con `form.*`: `useQuery` con el valor en la clave y `enabled` mientras falte (una query suspense no
    se puede pausar); el campo va desactivado mientras tanto. `reset` es una suscripción `form.watch` en un
    `useEffect` que pone el valor inicial a los campos que dependen.
  - Una sección con `visible` se parte en dos componentes: el que evalúa `use<Sección>Visible()` y el que carga y
    pinta. Oculta, no pide sus datos. Las acciones llevan `visible`/`disabled` (funciones de la fila en
    `rowActions`); un enlace desactivado se pinta como botón desactivado.
- **`FormSection` es sembrado**: un proyecto anterior a D2 no pasa `disabled`/`readOnly` hasta que su agente lo
  añada (dos atributos); lo demás (campos ocultos, `refine`, opciones que esperan) vive en el hook generado.
- **Preview sin cambios**: enseña todas las ramas (el diseñador revisa el diseño entero, no un estado).
- **Fixture**: la edición de productos gana subcategoría (opciones de `catalog.listSubcategories` por la
  categoría, con `reset`), texto de promoción que aparece al marcar «Destacado» y descripción obligatoria si es
  destacado; el listado oculta «Borrar» en los destacados; la portada enseña las ventas solo a `admin`; el panel,
  el gráfico con `any`. El contrato de prueba `catalog` gana `listSubcategories`, `subcategoryId` y `promoText`.

### D1

- **`OBL-AUTH-SIGNIN` solo en apps 0.2.** Un diseño 0.1 no tenía cómo declarar `auth` y sigue pasando `--ready`
  como antes (principio *aditivo*); `feel migrate` lo sube y entonces se pide.
- **`permissions` en módulo, página y acción, no en sección.** Ocultar una sección por permiso es una condición de
  visibilidad: llega con D2 (`visible: { when: session.permissions, has: … }`). Roles: basta uno; permisos: todos.
  La página tapa al módulo (como `roles`), no se suman.
- **`session.*` lee `id`, `name`, `roles` y `permissions`**, solo con `auth` (`permissions` con
  `auth.user.permissions`). En feel-react, un selector del store en el hook (`user?.id ?? ''`).
- **El usuario, con valores por defecto** (`id`, `name`, `roles`); `REF-AUTH-FIELD` contrasta con el *schema* de
  la respuesta de `me` (o de `signIn` si no hay `me`) lo declarado, `id` y `name`, y `roles` si alguna página
  los exige. `token.from` es obligatorio salvo con `storage: cookie` (se comprueba en la validación, no en el schema,
  para que el mensaje diga qué falta).
- **Id nuevo fuera del plan: `CHK-AUTH-FORM`** (aviso): la página de `routing.login` sin un formulario que envíe
  `auth.signIn`; sin él nadie abre la sesión.
- **Las operaciones de la sesión cuentan como usadas por la página de login** (`usedBy`): un cambio de contrato en
  `me` o `refresh` marca esa página en `EVOLUTION.md`. Las claves nuevas de la foto (`permissions`, `auth`,
  `routing.forbidden`) solo entran si se usan, así que un proyecto de antes no ve cambios en su primer `--refresh`.
- **El servidor de mocks guarda la sesión** (`mockData.auth`): el login la abre y pone `mock-token` en
  `token.from`; `me` y `refresh` dan 401 sin ella; el logout la cierra. `POST /__feel/session { roles,
  permissions, signedIn }` fija el usuario. CORS devuelve el origen con credenciales, para `storage: cookie`.
- **Aceptación**: entrar en una página es `signIn(page, roles, permissions?)`: el adaptador abre la sesión en el
  servidor de mocks y deja el store persistido, y la app la confirma con `me` al arrancar, como con el backend. El
  login se prueba con el usuario que pide su destino (`mocks.session`), con vuelta a `?redirect` y con un 401; sin
  el rol o el permiso, a `routing.forbidden`; `kind: signOut`, al login.
- **feel-react**: el formulario de `auth.signIn` usa `useMutation({ mutationFn: signIn })` de `auth.gen.ts` en vez
  de la mutación del contrato, así el token y el usuario nunca pasan por la vista. `restoreSession` (con `me`) se
  espera en `main.tsx` antes de pintar; con solo `refresh`, `auth.gen.ts` se importa al arrancar para registrar
  la renovación (`onUnauthorized` en `http.ts`, una renovación compartida y la petición repetida una vez; las URLs
  de login y refresh no se reintentan). `canAccess` vive en `session.store.ts` (`common/`): lo usan las guardas,
  la navegación y las acciones. Salir es `useSignOut()`, que además vacía la caché de Query.
- **Fixture**: el antiguo `routing.login: storefront/home` (un login de mentira) pasa a `auth/login`. Las apps de
  prueba de los tests que conservan ese login de mentira se declaran 0.1.

### D0

- **El parser vive en `gen/model.js`** (`parseExpression`, `EXPRESSION_ROOTS`; `parseParam` queda como alias) y
  `validate-app.js` lo importa de ahí, igual que `collectionOf`. `gen/` no importa la validación, así que no hay
  ciclo.
- **`session.*`, `state.*` y `env.*` están reservadas**: el parser las reconoce, pero hasta que D1, D8 y D10
  declaren de dónde se leen son `REF-EXPR`, y el traductor de feel-react (`valueOf`) las deja como `TODO(feel)` en
  lugar de tratarlas como un literal.
- **`REF-EXPR` sigue a lo que el generador sabe resolver**: `item.*` solo en `rowActions` (y sus `on`); `form.*`
  solo en el `params` y el `on` de una sección `form`, con un campo suyo; `route.x` si la ruta tiene `:x`.
  `form.*` en `options.params` es `REF-EXPR` hasta D2, que cablea las opciones dependientes.
- **Fragmentos**: en `specs/<app>/fragments/<f>.fragment.feel.yaml`; su tipo lo da la clave (`fields` o
  `sections`, nunca las dos). `with` solo admite `prefix` (minúsculas y dígitos, válido como campo y como id):
  campos `street` → `<prefix>.street` (también `validation.match` y `form.*` que los citen); secciones `summary` →
  `<prefix>-summary`. Un `use` no sobrescribe nada del fragmento: si cada página necesita tocarlo, no es el mismo
  fragmento (`references/fragments.md`).
- **La expansión guarda el origen**: `loadApp` deja lo escrito en `raw` (es lo que se valida contra el schema, así
  un `use` mal escrito es `SCHEMA`) y `sourceOf(section)` dice en qué archivo y ruta está cada sección. `feel contract
  fake` lo usa: una demanda dentro de un fragmento se deriva una sola vez y se reescribe en el fragmento.
- **El contraste con la respuesta usa el schema, no el ejemplo** (`schemaHasPath` en `lib/contracts.js`): un
  `example` puede omitir propiedades opcionales. `collectionOf` sobre la respuesta de ejemplo solo localiza la
  colección. Lo que no se puede saber (sin schema, propiedades abiertas) no avisa. `CHK-DETAIL-FIELD` cubre
  `detail` y `stats`, las dos secciones de registro de feel-react.
- **Id nuevo fuera del plan: `CHK-DSL-VERSION`** (aviso), para que usar fragmentos con `feel: "0.1"` lleve a
  `feel migrate`. `feel new` ya crea apps 0.2; `feel migrate` tiene una tabla de saltos (`MIGRATIONS`) y de 0.1 a
  0.2 solo cambia la versión, conservando comentarios y orden.
- **Comando nuevo `feel add fragment <f> [--sections]`**, para cambiar la fixture con la CLI como pide el repo.
- **feel-react**: `SUPPORTED_DSL` = 0.1 y 0.2. El traductor ya era uno (`valueOf`); el cambio es que un campo de
  cuerpo sin resolver deja `TODO(feel)` en vez de desaparecer en silencio. Aceptación, mocks y preview no cambian:
  ven las páginas expandidas. La evolución tampoco: cambiar un fragmento cambia el hash de las secciones de las
  páginas que lo usan.
- **Fixture**: `product-fields` (nombre y precio) en el alta rápida y en la edición. El alta rápida gana
  `required: true` en el nombre, que el contrato ya exigía: el golden no cambia.
