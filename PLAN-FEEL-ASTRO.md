# Generador Astro (`@feel-system/feel-astro`) y corridas de agentes en la nube

**Objetivo:** `feel-astro build <app>` genera `apps/<app>-astro/` del mismo diseño que React y Angular, y los agentes que terminan esas apps se evalúan en paralelo en la nube, con Figma.

## Arquitectura propuesta
- **HTML en el servidor, JavaScript solo donde hace falta.** Rutas y layouts en `.astro`; **todas las secciones son los componentes React de feel-react**. Una de solo lectura se pinta en el servidor sin hidratar (no carga JavaScript); formularios, tablas con filtros y modales son islas.
- **Islas en React,** para reutilizar la lógica y los componentes de feel-react. Se hidratan con `client:load`: con `client:visible`, una sección oculta no respondería nunca (corregido en S3). Una sección y los modales locales que abre van en la misma isla.
- **Render bajo demanda** con `@astrojs/node`, en todas las páginas: menú, sesión, idioma y flags dependen de la petición. Prerenderizar queda para apps sin nada de eso.
- **Sesión en el servidor:** cookie `httpOnly`, middleware para las guardas y un proxy hacia la API. El token no llega al navegador.
- **Estado:** la URL para filtros y página; TanStack Query para datos dentro de las islas; los stores de Zustand de feel-react para lo compartido entre islas (carrito, avisos): las islas de una página comparten el módulo, así que Nanostores no hace falta.
- Mismas carpetas, nombres y anclas `data-feel-*` que los otros generadores: `src/pages/` solo compone lo que hay en `src/modules/`.

## Versiones (consultadas hoy en npm; S0 las mide juntas)
- **Node 26 LTS,** la LTS activa; también se admite la 24, en mantenimiento.
- **Astro 7.5.3:** no encontré una línea LTS de Astro, así que uso la última estable. `@astrojs/node` 11.2.2 y `@astrojs/react` 7.1.11.
- React 19.3.1, Tailwind 4.3.5, Vitest 5.1.2, Zod 4.6.7 y ESLint 10 (con `eslint-plugin-jsx-a11y-x`: `eslint-plugin-jsx-a11y`, el de feel-react, no admite la 10; medidos juntos en S0). **TypeScript 6.0.3, no 7:** `@astrojs/check` y `typescript-eslint` aún no admiten la 7.

## Incrementos del generador (un commit por cambio, sin push)
1. **S0, prueba técnica desechable:** una página con lista, filtro, formulario y sesión. Resuelve cómo pasan los datos del servidor a la isla, cómo sobreviven carrito y avisos al cambiar de página, y cómo entra la aceptación con sesión.
2. **S1, compartir:** sacar de feel-react lo que usarán las islas, sin que cambie un byte de los goldens.
3. **S2, base:** paquete, CLI (`build`, `check`, `plan`), tema, layouts, rutas, guardas y sesión.
4. **S3, páginas:** API, mocks, secciones, formularios, acciones y modales; después i18n, tiempo real, subidas, features y analítica.
5. **S4, puertas:** `feel:check`, aceptación, fidelidad, `astro-check`, presupuesto de JavaScript por página y paridad con React a 1280, 768 y 390 px.
6. **S5, agente y visor:** `/feel-generate-astro`, builder, revisores, skills, docs, evolución y el plan en `feel preview` con los nombres reales.
7. **S6, redes:** grupo `astro` en `nets.js`; `store` y las tres sondas en verde en la nube.

## Agentes en la nube (N1 y N2 en paralelo a S1–S3; N3 al cerrar S5)
- **N1, `cloud-runs.js` para cualquier generador:** `--generator react|angular|astro`; hoy `react` está escrito a mano en la preparación, el juicio y la recogida.
- **N2, login de Figma asistido:** preparar el sandbox, abrir la red a Figma sin perder los demás dominios, pausar, comprobar la conexión y lanzar el agente. Un script te da la URL y canjea la respuesta al momento, porque el código caduca enseguida (el canje tarda unos 4 s). Al terminar: juicio sin el agente, cierre de la sesión de Figma y borrado del sandbox.
- **N3, evaluación:** primero una corrida de `tienda` en Astro; si el circuito funciona, `tienda` en React, Angular y Astro a la vez. Se comparan puertas, fidelidad, tiempo y coste; cada fallo se arregla en su generador y se repite la corrida.
- **Tu parte:** autorizar Figma **una vez por sandbox**: 1 en la primera corrida y 3 en la comparación. Te aviso solo entonces, con todo listo.

## Al aprobar este plan das por hecho
- **Islas en React.** La alternativa, solo `.astro` y scripts propios, carga menos JavaScript pero obliga a reescribir la lógica interactiva.
- **Cambió tu decisión del 17 de diciembre** (nube solo para checks): actualizo la skill y la memoria. Las corridas gastan cuota de tu suscripción; propongo un tope de **8** sin volver a preguntarte.
- `tienda` se usa en una copia; tu proyecto y tu diseño no se tocan. Expo queda fuera de esta comparación.

## Riesgos
- **Paridad:** Astro recarga la página al navegar; avisos, foco y cambios sin guardar son lo más delicado, y por eso van en S0.
- **Credenciales:** el agente puede leer la sesión de Figma de su sandbox; no se guarda en plantillas ni se copia entre sandboxes.
- **Cuota:** tres agentes a la vez pueden agotar el límite de uso; en ese caso la corrida se conserva y se reanuda.

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| S0 — prueba técnica | hecho (2026-12-26) | `store` con sus hooks y vistas intactos sobre Astro 7.5.3 y Node 22.23.4 |
| S1 — compartir | hecho (2026-12-26) | `feel-react/web`, el `Link` de las vistas por plataforma y la opción `served` de la aceptación; goldens sin cambios |
| N1 — corridas de cualquier generador | hecho (2026-12-26) | `--generator` en `cloud-runs.js` y `local-run.js`; usado en la primera corrida de N3 |
| S2 — base | hecho (2026-12-26) | paquete, CLI, tema, layouts, rutas, guardas, sesión, idioma y flags; las páginas llevan título y anclas, sin secciones. Golden `store-astro` |
| N2 — login de Figma asistido | hecho (2026-12-26) | `launch --figma` → `authorize` → `start`; usado con Figma real en la primera corrida de N3 |
| S3 — páginas | hecho (2026-12-26) | datos leídos en el servidor, secciones, formularios, modales, mocks y aceptación; `store` pasa 112 de 112 |
| S4 — puertas | hecho (2026-12-26) | `astro-check` en verde con `store` y las tres sondas; 78 pantallas iguales que en React |
| S5 — agente y visor | hecho (2026-12-26) | payload completo en los dos harnesses; usado en la primera corrida de N3 |
| N3 — evaluación | en curso: 4 de 8 corridas | `tienda` en Astro, cuatro veces: [primera](docs/corridas/2026-12-26-tienda-astro.md) (F23–F34), [segunda](docs/corridas/2026-12-27-tienda-astro.md) (F35–F41), [tercera](docs/corridas/2026-12-27-tienda-astro-2.md) (F42–F53) y [cuarta](docs/corridas/2026-12-28-tienda-astro.md) (F54–F61), siempre con las ocho puertas en verde y con defectos que ninguna medía. Corregidos F30 (D20 en el DSL), F35–F41, F42–F53 y F54–F61; faltan F31–F33. Después, repetirla y la comparación con React y Angular |
| S6 | pendiente | |

### Lo que midió S2
- **Siete apps generadas** (las cuatro de la fixture, `shop` y dos sin `me`, `refresh` ni `signOut`): `astro check`, lint, tests y build en verde.
- **`scripts/server-check.mjs`** contra `store` (token) y `shell-edge` (cookies del backend): guardas, proxy, 404 y 500, y 300 peticiones que mezclan idioma, sesión y flags sin un cruce. Ocho peticiones con la sesión caducada la renuevan una sola vez. En Chromium, sin errores de hidratación.
- **Corregido respecto al prototipo:** detrás de un dominio real, Astro cree estar en `localhost` y habría rechazado todos los envíos; el origen se comprueba con `Sec-Fetch-Site` o con `Origin` y `Host`. El proxy pasa la ruta sin decodificar.

### Lo que midió S3
- **Aceptación derivada del diseño,** la misma que en React: `store` 112 de 112, `shell-edge` 25 de 25, `forms-edge` 18 de 18, `shop` 20 de 20 y las dos variantes con la autenticación mínima, enteras. `contract-edge`, 28 de 33: los cinco que faltan son los de `probes.accept-known.json`, que en React tampoco pasan hasta que el agente resuelve sus `TODO(feel)`.
- **Siete apps** con tipos, lint, tests y build en verde.
- **Aislamiento de lo leído:** 150 fichas simultáneas de tres visitantes, cada una con la suya, también en el título (`server-check.mjs`).
- **JavaScript por página de `store`:** de 89 kB (sin permiso) a 149 kB gz (tabla con filtros, formulario y modales), sin contar los datos.

### Cómo quedaron las páginas (S3)
- **Los datos viajan una vez en el documento** y todas las islas comparten la caché, en vez de una copia por isla.
- **Lo que un visitante no ve no se lee por él:** la lectura lleva la condición de su sección (flag, sesión, dirección). Lo que depende del estado del navegador lo pide el navegador.
- **Un bloque es solo HTML** si nada de él responde y la página no escribe. Si su lectura falla, se hidrata para ofrecer Reintentar.
- **Un modal local vive en la isla que lo abre;** uno con dirección, en la suya.
- **Diseño sin `auth` con páginas privadas:** quién entró lo dice la cookie `<app>.user`, que escribe lo que el proyecto añada para entrar. Solo decide qué se enseña, como `localStorage` en React: los datos los protege el backend.
- **Corregido en feel-core:** la prueba de un enlace de una página pública a una privada entraba sin sesión y fallaba en cualquier generador.

### Lo que queda para después
- **S6:** el grupo `astro` de `nets.js`. La paridad de Astro ya entra sola en el grupo `parity`.

### Cómo quedó el agente (S5)
- **La orquestación es la de feel-react** (`agentPayload`): el mismo ciclo, los mismos jueces y el mismo informe; cada generador pone sus nombres, sus archivos y sus puertas. El payload de React no cambió ni un byte. Angular conserva su copia.
- **Dos clases de texto:** arquitectura, islas, datos, direcciones y estado están escritos para Astro (`assets/`); agentes, formularios, idiomas, estilos y feel-ui se adaptan de los de feel-react con `patch`, que falla al generar si cambia el trozo que toca.
- **`feel-astro-islands`** es la skill nueva: qué va en el marco y qué en un bloque, cuándo hace falta `client:load`, qué no puede quedar en un módulo y que una imagen importada es un objeto (`logo.src`), no un texto como en Vite.
- **El límite de JavaScript** es una puerta de cada unidad y del final.
- **Instrucciones probadas a mano en `store`:** una isla propia en el layout, imágenes en el marco y en una isla, dos secciones en rejilla y la sección `custom` dibujada pasan las puertas y responden en el navegador.
- **Visor:** cada página enseña su dirección, su marco, su lógica y el archivo de sus bloques; `EVOLUTION.md`, también el de sus bloques.

### Lo que midió S4
- **Paridad con React a 1280, 768 y 390 px:** 78 pantallas de `store` y las tres sondas, iguales en píxeles, cajas y árbol de accesibilidad; la peor cambia un 0,06 %. Con una variante saboteada, la red falla.
- **JavaScript por página:** de 86 a 149 kB gz en las cuatro apps. El límite es **175 kB**; una página puede pasarlo con un motivo en `accept/javascript-budget.exceptions.json`.
- **Fidelidad:** probada con capturas de la propia app como frames: pasa intacta y falla en la sección que se quita. Falta verla con un frame real de Figma (N3).

### Cómo quedaron las puertas (S4)
- **`feel:check` es el de feel-react,** adaptado a `.astro` al generar (`scaffold/check.js`), con dos reglas propias: `request` (ninguna variable de módulo) e `islands` (ni `client:visible`, ni `media`, ni `only`). Un archivo de `src/pages/` que no salga del diseño es un error: sería una dirección de más.
- **Compartido con Angular:** el reparto de la aceptación y la comparación con React (`feel-react/scripts/lib/`), y el plano de la regla `structure` (`feel-core`).
- **Corregido en feel-core:** la puerta de fidelidad encendía las flags en `localStorage`; en una app servida habría medido la página equivocada.
- **Las vistas sembradas se desbordan a 390 px** en algunas páginas de la fixture, igual que en React: lo ajusta el agente contra el diseño.

### Lo que hay que saber de N2
- **La red de un sandbox solo se fija al crearlo.** Se pasan todos los dominios de la cuenta más los de Figma y se comprueban antes de preparar nada; así funcionó en la primera corrida.
- **Los conectores de claude.ai de la cuenta** (Google Drive, entre otros) aparecían conectados en el sandbox, con el agente sin pedir permisos. Se apagan al lanzarlo (`ENABLE_CLAUDEAI_MCP_SERVERS=false`): en la primera corrida solo estaba `figma`.
- **Si se agota la cuota,** el sandbox se detiene con la sesión de Figma abierta para poder seguir; `remove` la cierra.

### Lo que midió S0
- **Aceptación de `store`: 99 de 99.** Sin las 13 de `product-edit`, que no se montó. Las pruebas son las de feel-react; cambian el adaptador, las flags por cookie, el prefijo `/api` y cómo se lee la transición.
- **200 peticiones simultáneas** que mezclan idioma y sesión: ninguna recibió lo de otra. Ocho páginas en dos idiomas, sin errores de hidratación.
- **El token no llega al navegador:** el proxy lo saca de la respuesta del login y lo guarda en la cookie. Un POST desde otro origen recibe 403.
- **JavaScript por página:** de 87 kB (sin permiso) a 143 kB gz (tabla con filtros, formulario y modales). El suelo son React y Query, que cargan las islas del layout (idioma, salir, avisos).

### Reglas que deja para el generador
1. **Navegación entre documentos,** sin `ClientRouter`: otra página es otro documento; filtros, pestañas y modales con ruta son entradas del historial. Lo da un router propio con la API de TanStack Router, como en feel-expo.
2. **Los avisos** pasan a la página siguiente por `sessionStorage`; el carrito, por su store persistido.
3. **Cambios sin guardar:** preguntan los enlaces de las islas y los del layout, que son HTML; cerrar la pestaña, con `beforeunload`.
4. **Datos:** la página lee en el servidor y pasa la caché a la isla. Un 403 redirige antes de pintar. Si una lectura falla, su sección se hidrata aunque sea de solo lectura, para mostrar el error y Reintentar.
5. **Nada de la petición en variables de módulo:** el proceso es de todos los visitantes. Sesión, idioma y flags salen de `AsyncLocalStorage`, y los textos se resuelven al leerlos. Un `localized()` de un texto suelto, no de un objeto, tiene que emitirse como función.
6. **Idioma y flags van en cookies,** no en `localStorage`: el servidor tiene que pintar lo mismo que hidrata el navegador.
7. **El proxy renueva la sesión** en un 401 y repite la petición; el middleware hace lo mismo antes de las guardas.
8. **La analítica de entrada** a una página, que en React lanza el router, va en una isla.
9. **Transiciones** con `@view-transition` y `pagereveal`.

El prototipo se borró al cerrar S3.
