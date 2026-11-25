# Autenticación: qué operación es el login, roles frente a permisos

Criterios para declarar `auth` en `app.feel.yaml` (DSL 0.2) y decidir quién ve cada módulo, página o acción. El
generador lo cablea todo (guardar el token, preguntar quién soy, renovar en un 401, volver a la página de la que
venía, mandar a 403): el diseño solo tiene que decir **qué operaciones** y **qué campos**. Formato:
`{{feel:docs}}/dsl-reference.md` (*Autenticación*).

## Cuándo hace falta

Si alguna página o módulo es `access: authenticated`, la app necesita `routing.login` (`OBL-AUTH-LOGIN`) y, en 0.2,
`auth.signIn` (`OBL-AUTH-SIGNIN`). Si todo es público, no declares `auth`.

## Las operaciones, del contrato de identidad

Pide el contrato de identidad como cualquier otro (*Contrato bajo demanda*) y busca en él:

| Clave | Qué es | Señales en el contrato | Si no existe |
|---|---|---|---|
| `signIn` | El login: recibe credenciales y devuelve el token (o pone la cookie) | `POST /auth/login`, `/sessions`, `/token`; cuerpo con `email`/`username` y `password` | Obligatoria: sin ella no hay sesión |
| `me` | Quién soy: id, nombre, roles, permisos | `GET /me`, `/users/me`, `/session` | El usuario se lee de la respuesta de `signIn` |
| `refresh` | Renueva el token caducado | `POST /auth/refresh`, cuerpo o cookie con un refresh token | Un 401 cierra la sesión y manda al login |
| `signOut` | Cierra la sesión en el servidor | `POST /auth/logout`, `DELETE /sessions/current` | Salir solo olvida la sesión en el navegador |

El formulario de la página de `routing.login` es una sección `form` con `operation: <auth.signIn>` y los campos
del cuerpo de esa operación (`CHK-AUTH-FORM` avisa si no lo hay). Su `on.success.navigate` es a dónde va quien
entra directamente; quien llegó desde una página protegida vuelve a ella solo.

## El token y el usuario

- `token.from`: el campo de la respuesta de `signIn` (y de `refresh`) con el token (`accessToken`, `token`,
  `data.jwt`). Con `storage: cookie` el backend pone una cookie httpOnly y no hay `from`.
- `token.storage` es una decisión del diseñador, con consecuencias que debe oír:
  - `session` (recomendado por defecto): la sesión dura lo que la pestaña.
  - `local`: «recuérdame»; sobrevive a cerrar el navegador.
  - `cookie`: la más segura si el backend la soporta; pregunta al backend antes de elegirla.
- `user`: dónde están `id`, `name`, `roles` y `permissions` en la respuesta de `me` (o de `signIn`). Los nombres
  por defecto son `id`, `name` y `roles`; `permissions` hay que declararlo si algo los exige. `REF-AUTH-FIELD` dice
  qué campo no está.

## Roles frente a permisos

| | Roles | Permisos |
|---|---|---|
| Qué son | Quién es el usuario (`admin`, `editor`) | Qué puede hacer (`orders:write`, `catalog:read`) |
| Regla | Basta **uno** de los de la lista | Hacen falta **todos** los de la lista |
| Úsalos para | Módulos enteros, zonas de la app (`roles` del módulo) | Páginas y acciones concretas (`permissions` de la página o de la acción) |

- Si el backend ya devuelve permisos, prefiérelos para lo fino: un rol nuevo no obliga a tocar el diseño.
- La página tapa al módulo: `roles` o `permissions` en la página sustituyen a los del módulo, no se suman.
- Una acción que solo ven algunos lleva `access` (roles) o `permissions`; la aceptación no la pulsa.

## 403 y cerrar sesión

Pregunta con `AskUserQuestion` qué ve quien tiene sesión pero no el rol o el permiso:

- **una página de «sin permiso»** (recomendado: el usuario entiende qué pasa) → `routing.forbidden`, una página
  pública con el mensaje y, a menudo, una acción `{ label: Cambiar de cuenta, kind: signOut }`;
- **nada** (la página «no existe», 404): sin `routing.forbidden`.

El botón de salir del layout lo pone el generador en la cabecera; una acción `kind: signOut` solo hace falta si el
diseño tiene otro sitio para salir. Tras salir se vuelve a `routing.login`.
