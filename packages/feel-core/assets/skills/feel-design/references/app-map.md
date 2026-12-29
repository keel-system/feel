# Mapa de la app: cómo decidir módulos, páginas y layouts desde Figma

Catálogo de criterios para el paso **Mapa de la app** de `/feel-design`. No es un algoritmo: es lo que miras,
en qué orden te fías y qué preguntas cuando las señales no bastan. **El mapa lo propones tú con evidencia y lo
confirma el diseñador**; ninguna decisión de esta lista se escribe en silencio.

## 0. Las señales, de más a menos fiable

| # | Señal | Qué te dice | Por qué se fía o no |
|---|---|---|---|
| 1 | **La navegación dibujada** (menú lateral, tabs de cabecera, barra inferior) | Qué módulos existen y en qué orden | El diseño los enumera literalmente: es la intención del producto. |
| 2 | **El chrome compartido** (cabecera, barra lateral, pie que se repiten entre frames) | Qué layouts hay y qué páginas cubre cada uno | Es estructura visible, no organización del archivo. |
| 3 | **Las fronteras de acceso** (pantallas sin sesión, zonas solo de administración) | Módulos de acceso (`auth`, `admin`) y `access`/`roles` | Cambian quién llega a la página: no se mezclan en un módulo. |
| 4 | **Nombres y rutas visibles** (títulos, breadcrumbs, URLs dibujadas en una barra de navegador) | Nombres de página, `basePath`, jerarquía padre-hijo | Útiles para nombrar; ambiguos para agrupar. |
| 5 | **La organización del archivo de Figma** (páginas y secciones del archivo, nombres de frames) | Pistas | **La menos fiable**: los archivos se ordenan por sprint, versión, flujo o persona. Úsala para encontrar frames, no para decidir módulos. |

Si dos señales se contradicen, gana la de número menor y la contradicción se pregunta.

**Entregas parciales.** Cuando el diseño llega por partes, el mapa ya confirmado es una señal más, y fuerte: una
entrega nueva se encaja en él. Solo se reabre una decisión (mover una página de módulo, partir un layout) si la
entrega trae evidencia nueva de las señales 1 a 3, y se pregunta como cualquier otra duda.

## 1. Módulo

**Qué es.** Una zona funcional con su ruta base, su acceso y (casi siempre) su entrada en la navegación.

**Regla.**
- Cada entrada de la **navegación principal** suele ser un módulo (`Catálogo` → `catalog`, `Pedidos` → `orders`).
- Si no hay navegación dibujada: un módulo por **capacidad de negocio o entidad principal** (lo que el usuario
  gestiona: productos, pedidos, clientes).
- Una **frontera de acceso** es un módulo propio aunque sean dos pantallas: login, registro y recuperar
  contraseña → `auth` (`access: public`); la zona de administración → `admin` (`roles`).
- Errores (404, 403, mantenimiento) → módulo `errors`, y `routing.notFound`.
- Tamaño orientativo: **1 a 10 páginas**. Un dashboard suelto del nivel superior puede ser un módulo de una
  página. Más de 10 suele esconder dos módulos.

**Casos dudosos y qué preguntar.**
- Una entrada de menú con subentradas (`Catálogo › Productos`, `Catálogo › Categorías`): ¿un módulo con varias
  páginas o varios módulos? Recomienda **un módulo** salvo que las subentradas tengan acceso distinto.
- La página de perfil o de ajustes: ¿módulo `account` propio o páginas de otro? Recomienda `account` si hay más
  de una pantalla de cuenta.

## 2. Página, o no

**Es página si merece una URL**: el usuario puede compartirla, volver a ella con «atrás» y recargarla sin perder
dónde estaba.

| El frame es… | Va a | Señal |
|---|---|---|
| Una vista con su propia URL | **página** | Contenido distinto a pantalla completa dentro del chrome |
| Un modal, un drawer, un popover con formulario | **`modals`** de la página que lo abre | Fondo oscurecido, se superpone a otra pantalla |
| La misma pantalla vacía, con error o cargando | **`empty`, `on.error`, `loading`** de la sección | Mismo layout y estructura, cambia el contenido |
| La misma pantalla en móvil, tablet o escritorio | **la misma página** | Mismo contenido, otra anchura |
| Un estado de interacción (hover, menú abierto, tab activa) | **nada nuevo**: es la misma página | Diferencia mínima con otro frame |
| Exploraciones, versiones viejas, componentes sueltos, notas | **descartado** → `design.excluded` con el motivo | Nombres como `v1`, `old`, `wip`, `archive`, `explore`; frames fuera de flujo |

**Casos dudosos y qué preguntar.**
- **Un wizard** (pasos 1, 2, 3): ¿una página con pasos (`tabs` o secciones) o una página por paso? Recomienda
  **una página** salvo que cada paso deba poder recargarse o compartirse.
- **Detalle y edición** del mismo registro: ¿dos páginas (`/:id` y `/:id/edit`) o edición en sitio? Pregunta; si
  el diseño los dibuja como pantallas distintas, recomienda dos páginas.
- **Un frame que no encaja** en ningún módulo: pregunta antes de descartarlo.

## 3. Layout

**Qué es.** La estructura que se repite alrededor de las páginas (`regions`), con una sola `outlet`.

**Regla.**
- **Un layout por cada chrome distinto**, nunca uno por pantalla. Dos frames con la misma cabecera y la misma
  barra lateral comparten layout aunque el contenido cambie por completo.
- Diferencias menores en el chrome (el título de la cabecera, el ítem activo del menú) **no** son otro layout:
  salen de la página y de la navegación.
- **Dónde vive:**
  - usado por más de un módulo → `specs/<app>/layouts/` (de la app);
  - usado por un solo módulo → `modules/<módulo>/layouts/` (del módulo);
  - el más usado de la app → `routing.layout`; el de un módulo, `layout` de su `module.feel.yaml`.
- **La cabecera y el pie se declaran, no se describen:** sus enlaces, submenús (`menu`), buscador (`kind: search`), contador (`badge`)
  e importe (`total`) son `actions` de su región. En `notes` cada generación los resolvería a su manera. Un enlace dibujado sin
  destino conocido se pregunta; mientras no lo tenga, `kind: custom` con `disabled: true`. Lo que no es una acción (el copyright, el
  `alt` de una tira de logos) va en `texts` de la región.
- **En un móvil la cabecera se pliega, y se declara:** `collapse` en su región (desde qué ancho, qué queda a la vista, en qué panel) y
  una acción `kind: open` que lo abre. Si el diseño no dibuja la versión móvil, pregúntalo: sin declararlo, `feel validate` avisa
  (`CHK-LAYOUT-NARROW`) y cada generación lo resolvería a su manera.
- Pantallas **sin chrome** (impresión, pantalla completa, un visor) → `layout: none` en la página.
- Las pantallas de `auth` suelen tener su propio layout (centrado, sin navegación): `auth`, del módulo `auth`
  salvo que lo use otro módulo.

**Casos dudosos y qué preguntar.**
- Un layout que hoy solo usa un módulo pero tiene pinta de reutilizarse: ¿de la app o del módulo? Recomienda
  **del módulo**; subirlo a la app es mover un archivo el día que haga falta.
- Una pantalla con el chrome principal pero sin barra lateral: ¿otro layout o el mismo con la región oculta?
  Pregunta; si es una sola pantalla, recomienda `layout: none` o el mismo layout con una nota.

## 4. Rutas

- `basePath` del módulo desde la navegación o los breadcrumbs (`/catalog`); si no hay, el nombre del módulo.
- Listado en la raíz del módulo (`route: /`), detalle `/:id`, edición `/:id/edit`, alta `/new`.
- Una página pertenece al módulo de **su entidad**, aunque se llegue a ella desde otro (el detalle de un pedido
  va en `orders` aunque se abra desde el perfil del cliente).

## 5. Cómo presentarlo

Antes de ejecutar ningún `feel add`, enseña:

1. **El árbol**:
   ```
   app backoffice                          routing.layout: main
   ├─ layouts/main        (header + sidebar)
   ├─ auth                /auth   public   layout: auth (del módulo)
   │  ├─ login            /auth/login
   │  └─ forgot-password  /auth/forgot-password
   └─ catalog             /catalog
      ├─ product-list     /catalog          modals: product-quick-view
      └─ product-edit     /catalog/:id/edit
   ```
2. **La tabla de evidencia**: cada frame, qué es y por qué.

   | Frame | Decisión | Señal |
   |---|---|---|
   | `Productos – listado` | página `catalog/product-list` | entrada «Catálogo» del menú; chrome `main` |
   | `Productos – vacío` | `empty` de `product-list` | mismo frame sin filas |
   | `Vista rápida` | modal de `product-list` | se superpone, fondo oscurecido |
   | `Login v1 (old)` | descartado | versión vieja de `Login` |

3. **Las preguntas**: solo lo dudoso, cada una con tu recomendación (`AskUserQuestion`).

## Documento, migas y direcciones (DSL 0.2)

- **Título de la pestaña**: si el diseño lo enseña (o la marca lo pide), `document.title` en la app («{page} ·
  Tienda») y, en las páginas de un registro, el suyo con su dato («Pedido {item.number}»).
- **Migas**: si un layout tiene una región `breadcrumbs`, el rastro sale de las rutas: anida las de detalle bajo las
  de su listado (`/orders` → `/orders/:id`). Pregunta el texto de cada miga si no es el título, y si la actual
  enseña el dato del registro (`breadcrumb.from: item.number`).
- **Direcciones antiguas** que deben seguir funcionando (enlaces de correos, marcadores): `routing.redirects`.
- **¿Modal, drawer o página?** Un modal o un drawer cuando se vuelve a la lista al cerrarlo; si el diseño lo enlaza
  desde fuera (un correo, otra página) o se comparte, `route` (dirección propia). Si tiene sus propias acciones,
  pestañas o navegación, es una página. `drawer` para detalles al lado de una lista, `sheet` en móvil.
- **Pestañas con dirección**: `routed` si cada pestaña se enlaza o se comparte (`/pedido/42/historial`).
- **Error**: una página `routing.error` cuando el diseño tiene pantalla de «algo falló» (sin datos propios).

Con el mapa confirmado, crea el esqueleto con `feel add` y registra lo descartado en `design.excluded` de
`app.feel.yaml` (URL del frame y motivo), para no volver a preguntarlo en la siguiente sesión.
