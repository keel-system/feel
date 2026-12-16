# Plan: `@feel-system/feel-expo`, el generador móvil (Android + iOS) de feel

## Context

feel diseña una app sin framework (DSL YAML validado) y `feel-react` la genera como SPA. Falta llevar el **mismo
diseño** a una app móvil nativa publicable en App Store y Google Play. `feel-expo build specs/<app>` debe emitir
`apps/<app>-expo/`: un proyecto Expo + React Native que arranca contra mocks, con agentes que completan las vistas
fieles a Figma, pruebas derivadas del spec y **todo el camino a las tiendas cableado con los servicios de Expo
(EAS)**, explicado de forma progresiva para quien no conoce Expo.

Decisiones del usuario: estilos con **NativeWind + `common` propio** (tokens de feel-ui), aceptación **web
(Playwright existente) + Maestro** (nativo), **bloque opcional `mobile` en el DSL**, y alcance de servicios:
**Build, Submit, Update, Workflows, Notificaciones push, Metadata de tiendas y Observabilidad**.

Este plan se guarda en el repo como `PLAN-FEEL-EXPO.md` (mismo formato que `PLAN-FEEL-REACT.md`: incrementos,
tabla *Estado*, decisiones).

## Versiones (Expo no tiene LTS: se fija el último SDK estable)

Expo saca ~3 SDK al año y cada SDK fija React Native y React; **solo el SDK vigente y el anterior reciben
parches**. La práctica de la industria es: versión exacta del SDK en un catálogo, `npx expo install` (elige las
versiones compatibles de cada módulo), `npx expo-doctor` en CI y subir de SDK una vez por versión.

| Pieza | Versión | Nota |
|---|---|---|
| Node | **22 LTS** (≥ 22.13, lo exige el SDK 58) | El repo pide hoy ≥ 20.12: `feel-expo` comprueba la versión al arrancar |
| Expo SDK | **58** (`expo ~58.1.1`) | React Native 0.88.1, React 19.3.0, RN Web 0.21, TypeScript 6.0 |
| Arquitectura | **New Architecture** (Fabric/TurboModules, por defecto desde SDK 53) | Sin opción de desactivarla en lo generado |
| Router | **Expo Router** (rutas por archivo, deep links y web gratis) | Sustituye a TanStack Router |
| Datos | TanStack Query 5 + `openapi-fetch` + `openapi-typescript` | Igual que feel-react; `fetch` nativo; `expo/fetch` para SSE (streaming) |
| Estado | Zustand 5; `persist` sobre **`expo-secure-store`** (token) y **MMKV** (resto) | `localStorage` no existe en nativo |
| Formularios | React Hook Form + Zod 4 | Iguales; controles nativos |
| Estilos | **NativeWind 4.2.7** + Tailwind CSS 3.4 + cva | Medido en E0: la v5 (Tailwind 4) sigue en RC; tokens de feel-ui convertidos a RGB |
| Listas | `@shopify/flash-list` | Tablas del DSL → listas de tarjetas |
| Gráficos | `react-native-svg` | Port del `BarChart` SVG de feel-react |
| Pruebas | Jest 30 + `jest-expo` + RNTL 14; Playwright (web); **Maestro** (nativo) | Vitest no es el estándar en RN: jest-expo sí |
| Calidad | TypeScript strict, ESLint (`eslint-config-expo` flat), `expo-doctor` | |

Las versiones exactas viven en `packages/feel-expo/src/lib/stack-catalog.js` (como el de feel-react) y se
validan con `npm run expo-check`.

## Buenas prácticas que el generador impone (y por qué)

1. **Development build, no Expo Go**: `expo-dev-client` desde el primer día. Expo Go no sirve en cuanto hay push,
   MMKV o cualquier módulo nativo propio; la industria trabaja con builds de desarrollo.
2. **CNG (Continuous Native Generation)**: no se versionan `android/` ni `ios/`; todo lo nativo se declara en
   `app.config.ts` y config plugins y se regenera con `npx expo prebuild`. Upgrades de SDK sin dolor.
3. **Configuración por entorno**: `app.config.ts` lee `APP_VARIANT` (`development | preview | production`):
   bundle id, nombre e icono distintos por variante (se instalan las tres a la vez en un móvil). Secretos en
   **EAS Environment Variables**, nunca en el repo; públicas con prefijo `EXPO_PUBLIC_`.
4. **Tres perfiles en `eas.json`** (`development`, `preview` → distribución interna/APK, `production` → tiendas)
   alineados con **canales de EAS Update** del mismo nombre; `autoIncrement` del número de build en remoto
   (`appVersionSource: remote`).
5. **OTA con red de seguridad**: `runtimeVersion.policy: appVersion` (lo que Expo recomienda hoy; `fingerprint`
   sigue siendo experimental), actualizaciones primero a `preview`, despliegue gradual (`--rollout-percentage`) y
   `eas update:rollback`. Nunca se cambia código nativo por OTA.
6. **CI/CD con EAS Workflows** (`.eas/workflows/*.yml`): PR → typecheck, lint, tests, aceptación web; `main` →
   fingerprint → build o *repack* → Maestro; tag → build de producción + submit; hotfix → `update`.
7. **Credenciales gestionadas por EAS** (keystore Android, certificados y perfiles iOS); la clave de servicio de
   Google Play y la API key de App Store Connect se suben a EAS, no al repo.
8. **Accesibilidad nativa**: `accessibilityRole`/`accessibilityLabel` en todo control (además lo exige la
   aceptación, que localiza por rol y etiqueta).
9. **Seguridad**: token solo en `expo-secure-store`; HTTPS; sin secretos en el bundle JS (todo `EXPO_PUBLIC_*`
   es público).
10. **Cumplimiento de tiendas** desde el generador: privacy manifest de iOS, `targetSdkVersion` que exige Play,
    permisos declarados con su texto, borrado de cuenta si hay login (requisito de Apple), cifrado declarado
    (`ITSAppUsesNonExemptEncryption`).

## Arquitectura del proyecto generado (`apps/<app>-expo/`)

```
src/
  app/                             Expo Router (rutas por archivo; generadas, sin lógica)
    _layout.tsx                    providers (Query, tema, i18n, toasts), fuentes, splash
    (auth)/login.tsx …             grupo sin pestañas
    (tabs)/_layout.tsx             Tabs | Drawer según `mobile.navigation`
    (tabs)/<module>/<page>.tsx     reexporta la página del módulo
    <module>/[id].tsx              rutas con parámetros; modales con presentation: modal|formSheet
    +not-found.tsx
  common/                          components (variantes NativeWind), sections, stores, lib (http, env, format…)
  api/<service>/                   igual que feel-react (tipos, cliente, keys, queries, mutations)
  modules/<module>/pages/<page>/   use-<page>.gen.ts (lógica) + <page>-screen.tsx (vista del agente)
  theme/                           tokens.gen.ts + theme.css/tailwind.config (única fuente del diseño)
  notifications/ observability/    push y Sentry (E8, E10)
accept/                            Playwright sobre la web exportada (reutiliza gen/acceptance.js)
.maestro/                          flujos Maestro generados desde acceptancePlan
.eas/workflows/                    CI/CD
app.config.ts  eas.json  store.config.json  feel-stack.json  feel-generated.json
docs/expo/                         ruta de aprendizaje progresiva (ver abajo)
.claude/ .opencode/                skill /feel-generate-expo, skills de la pila y de EAS, agentes
```

Las mismas reglas que feel-react: dueños por archivo (`@generated` vs. semilla del agente), un módulo nunca
importa otro, variante antes que componente, colores solo desde el tema, todo el payload en inglés.

## Mapeo del DSL web a móvil

| DSL | En feel-expo |
|---|---|
| layout con `navigation` | Tabs (≤ 5 entradas) o Drawer, según `mobile.navigation` o heurística |
| `table` | Lista de tarjetas (FlashList) con las columnas como campos; `sortable`/`search` en una barra |
| `modals[].kind` modal / drawer / sheet | `presentation: modal` / drawer / `formSheet` de Expo Router |
| `breadcrumb`, `document.title` | Título de la cabecera nativa y botón atrás (las migas no se pintan) |
| `upload` | `expo-image-picker` / `expo-document-picker` + subida con progreso |
| `kind: download` | `expo-file-system` + `expo-sharing` |
| `realtime: sse` | `expo/fetch` con streaming |
| `refresh.onFocus` | `focusManager` de Query sobre `AppState` |
| `errors.offline` | `@react-native-community/netinfo` + `onlineManager` |
| `state.persist`, `features` (localStorage) | MMKV |
| `i18n` | `expo-localization` + los mismos catálogos |
| `track` | mismo contrato de eventos; el agente conecta el proveedor |
| `routing.redirects`, deep links | `scheme` de `app.config.ts` + Expo Router (`+native-intent` si hace falta) |

## Implementación por incrementos

Cada incremento cierra con tests de node, golden y `npm run expo-check` en verde; y con su documento en
`docs/expo/` del proyecto generado (ver *Documentación progresiva*).

### E0 — Spike y catálogo
Proyecto Expo SDK 58 mínimo a mano: NativeWind con tokens de `feel-light`/`feel-dark`, Expo Router, Query,
build web y un build de desarrollo Android. Fija versiones en `stack-catalog.js` y decide NativeWind v4 vs v5.
Sale una tabla de decisiones medidas (como las de `PLAN-FEEL-REACT.md`).

### E1 — Extraer lo compartido de feel-react
Muchos renderizadores de feel-react emiten React **sin DOM** (`api.js`, `state.js`, `conditions.js`,
`features.js`, partes de `errors.js`, `i18n.js`, `paging.js`, `common/lib/form-schema.ts`). Se exportan desde
`@feel-system/feel-react/shared` parametrizados por un mapa de rutas (como `render.js`), con un test que vigila
que lo compartido no emite JSX de DOM ni `window`/`document`. Así feel-expo no duplica la capa de datos y un
arreglo vale para los dos. Lo neutral de verdad (modelo, aceptación, mocks) ya está en `feel-core/src/gen/`.

### E2 — Paquete y proyecto que arranca
`packages/feel-expo/` (bin `feel-expo`, `build`/`check`, `--refresh --prune --force --defaults
--accept-unready`), sobre `gateDesign`, `planMaterialize`/`applyMaterialize`, `resolveStack`,
`buildAppModel` de `@feel-system/feel-core/gen`. Añadir `expo: '@feel-system/feel-expo'` a `KNOWN_GENERATORS`
(`packages/feel-core/src/lib/assets.js`). Emite `package.json`, `app.config.ts` (variantes, scheme, bundle id
preguntado y guardado en `feel-stack.json`), `eas.json`, Expo Router con layouts, guardas (`Redirect` en
`_layout`), home/login/404 y una pantalla vacía por página. `npm run start` contra el servidor de mocks neutral
(`gen/mock-server.js` como `npm run mocks`, accesible desde el emulador por IP de la LAN).

### E3 — DSL: bloque `mobile` (D11 en feel-core)
Opcional en `app.feel.yaml` y en layouts: `navigation: tabs | drawer | stack`, entradas de pestaña e iconos (de
`module.icon`), `presentation` de modales. Schema, validación (`CHK-MOBILE-*`), `feel describe`, la skill
`/feel-design` y `PLAN-DSL.md`. Sin el bloque, heurística documentada. feel-react lo ignora.

### E4 — Tema y `common`
Tokens de los temas de `@feel-system/ui` (se leen como en `src/scaffold/theme.js`) → variables de NativeWind con
modo claro/oscuro (`useColorScheme`). Componentes base con variantes literales (Button, Card, FormField, Input,
Select, Modal/Sheet, ConfirmDialog, Toast, EmptyState, AsyncBoundary, ItemList, CardGrid, DetailView, Tabs,
StatGrid, BarChart) y `catalog.json`. Un renderer por tipo de sección.

### E5 — Páginas, formularios y estado
`use-<page>.gen.ts` (reutilizado de E1) + `<page>-screen.tsx` sembrada. Formularios con controles nativos
(teclado, `KeyboardAvoidingView`), outcomes (toast, navigate, reload, close, confirm), estado declarado con MMKV,
features, i18n y política de errores (offline con NetInfo, 401 con refresco de sesión).

### E6 — Aceptación web y Maestro
- **Web**: `expo export -p web` + la aceptación existente (`acceptanceFiles` de `gen/acceptance.js`) con un
  `accept/adapter.ts` propio. React Native Web traduce `accessibilityRole`/`accessibilityLabel` a ARIA, así que
  las pruebas por rol y etiqueta sirven tal cual. Es la puerta rápida y local.
- **Maestro**: nuevo emisor **neutral** `maestroFlows(acceptancePlan(model))` en `feel-core/src/gen/` (no nombra
  frameworks) → `.maestro/*.yaml`, contra el mismo servidor de mocks con escenarios. Corre en local con emulador y
  en EAS Workflows.
- Capturas de diseño (`design:screens`) a ancho móvil para el revisor de diseño.

### E7 — EAS Build y Submit (primer viaje a las tiendas)
`eas.json` con los tres perfiles, `appVersionSource: remote`, `autoIncrement`; iconos y splash
(`expo-splash-screen`) desde assets del diseño; `store.config.json` para **EAS Metadata** (ficha de App Store);
checklist de cumplimiento (privacy manifest, permisos, borrado de cuenta si hay `auth`, cifrado). Scripts
`build:dev`, `build:preview`, `build:prod`, `submit:ios`, `submit:android`.

### E8 — Notificaciones push
`expo-notifications` + config plugin; `src/notifications/` (permiso en el momento oportuno, token de Expo Push,
registro en el backend, apertura por deep link). Credenciales: FCM v1 (Android) y APNs key (iOS) en EAS. Si el
diseño lo pide, DSL `mobile.push` con la operación de registro del contrato (o `needs` si aún no existe:
encaja con contratos provisionales). Mock del registro en el servidor de mocks.

### E9 — EAS Update y Workflows
`expo-updates` con `runtimeVersion.policy: appVersion`, canales = perfiles, comprobación de actualización al
volver al primer plano. `.eas/workflows/`: `pr.yml` (calidad + aceptación web), `preview.yml` (fingerprint →
build/repack → Maestro → update a `preview`), `release.yml` (build producción + submit), `hotfix.yml` (update a
`production` con rollout gradual).

### E10 — Observabilidad
`@sentry/react-native` con su config plugin (subida de source maps en EAS Build/Update, `release` = versión +
build), `ErrorBoundary` de Expo Router reportando, y **EAS Insights** para la adopción de updates. El DSN es
variable de entorno de EAS.

### E11 — Payload del agente y puertas
Skill `/feel-generate-expo` (misma orquestación que I10: shell + un constructor por módulo, revisión de código,
aceptación, revisión de diseño), agentes `feel-expo-builder`, `feel-expo-code-reviewer`,
`feel-expo-design-reviewer`, skills de la pila (`feel-expo-ui`, `-data`, `-routing`, `-forms`, `-state`) y
**skills de servicio** (`feel-expo-eas-build`, `-submit`, `-update`, `-workflows`, `-push`, `-release`).
Recomendar en el README instalar las **skills oficiales de Expo** (`expo/skills`) para dudas genéricas.
`feel-check.js` adaptado (cross-módulo, colores fuera del tema, generados editados). Proyección con
`emitHarnessFiles` (`packages/feel-core/src/lib/harness.js`).

### E12 — Fixture, golden y `expo-check`
La fixture `store` de feel-react (con un bloque `mobile` añadido con la CLI) → `test/golden/store-expo/`.
`npm run expo-check`: genera, instala, `expo-doctor`, typecheck, lint, `feel:check`, jest, `expo export -p web`,
aceptación web, y `npx expo prebuild --no-install` para validar la config nativa. Maestro y builds de EAS quedan
como paso manual/CI (necesitan emulador o cuenta).

## Documentación progresiva (`docs/expo/` en el proyecto generado, en inglés)

Una ruta de niveles; cada documento explica **qué es el servicio, por qué existe, qué genera feel-expo, qué
tienes que hacer tú (cuentas, claves) y cómo comprobar que funciona**. Cada uno tiene una skill que lo ejecuta
paso a paso con el agente.

| Nivel | Documento | Lo que se aprende |
|---|---|---|
| 0 | `00-concepts.md` | Expo vs React Native, SDK, CNG/prebuild, Expo Go vs development build, EAS |
| 1 | `01-run-locally.md` | Node 22, emulador Android/simulador iOS, `npm run mocks` + `start`, web |
| 2 | `02-development-build.md` | `eas login`, `eas init`, primer `eas build --profile development`, instalarlo |
| 3 | `03-environments.md` | Variantes, `app.config.ts`, EAS Environment Variables, secretos |
| 4 | `04-internal-distribution.md` | Perfil `preview`, APK/ad hoc, compartir con testers, TestFlight interno |
| 5 | `05-store-accounts.md` | Apple Developer (99 USD/año), Google Play Console (25 USD), App Store Connect, primera subida manual a Play |
| 6 | `06-submit.md` | `eas submit`, API key de ASC, service account de Play, tracks (internal → production) |
| 7 | `07-store-listing.md` | EAS Metadata, capturas, privacidad, clasificación por edades, revisión de Apple |
| 8 | `08-updates.md` | EAS Update, runtime version, canales, rollout y rollback |
| 9 | `09-push.md` | FCM, APNs, permisos, Expo Push Service, pruebas |
| 10 | `10-ci-cd.md` | EAS Workflows, Maestro en la nube, fingerprint y repack |
| 11 | `11-observability.md` | Sentry, source maps, Insights |
| 12 | `12-upgrading-sdk.md` | Cómo subir de SDK (`expo install --fix`, `expo-doctor`) |

## Archivos críticos

- Nuevo: `packages/feel-expo/` (`src/cli.js`, `src/commands/build.js`, `src/lib/stack-catalog.js`,
  `src/scaffold/{render,project,app,router,theme,common,sections,pages,eas,notifications,observability,maestro,agent}.js`,
  `assets/`, `fixtures/`, `test/golden/store-expo/`), `PLAN-FEEL-EXPO.md`.
- feel-core: `src/lib/assets.js` (`KNOWN_GENERATORS`), `src/gen/` (emisor Maestro neutral), schemas en
  `assets/core/schema/` + validación para `mobile`, skill `/feel-design`, `completed_plans/PLAN-DSL.md` (D11).
- feel-react: subpath `./shared` y su test (E1); el golden no debe cambiar.
- Raíz: `README.md` (tabla de paquetes y guía móvil), `CLAUDE.md` (mapa y comandos), `package.json` (workspace).

## Verificación

- `npm test` (feel-core, feel-react sin cambios en su golden, feel-expo con golden `store-expo`).
- Test de neutralidad: `feel-core/src/gen/` sigue sin nombrar frameworks (el emisor Maestro incluido).
- `npm run expo-check -w @feel-system/feel-expo` (con red): instala, `expo-doctor`, typecheck, lint,
  `feel:check`, jest, export web + aceptación Playwright, `expo prebuild` sin errores.
- Manual (documentado en `docs/expo/`): development build en emulador Android y simulador iOS contra
  `npm run mocks`; `maestro test .maestro/`; un build `preview` instalado en un móvil real; un `eas update` a
  `preview` que llega a ese móvil; un push de prueba; y un submit a los tracks internos (TestFlight / Play
  internal testing).

## Estado

| Incremento | Estado | Notas |
|---|---|---|
| E0 — spike y catálogo | hecho | Spike SDK 58 (en local, fuera del repo): NativeWind con los tokens de feel-ui en claro y oscuro, Expo Router, Query, Zustand + MMKV; `tsc`, `expo lint`, `expo-doctor` 20/20, jest-expo, `expo export -p web` probado en Chromium y `expo prebuild` de Android. En el repo: `packages/feel-expo` con `src/lib/stack-catalog.js`, `src/lib/color.js` y sus tests |
| E1 — extraer lo compartido de feel-react | hecho | `@feel-system/feel-react/shared` (`src/shared.js`): capa de API (`apiFiles`, con `http.ts` y los mocks MSW), store de sesión, estado declarado, condiciones, paginación y optimistas; `src/scaffold/platform.js` (`WEB`: almacenamiento de los stores persistidos) y `rebrand` en `render.js`. `test/shared.test.js`: con una plataforma nativa no queda nada de la web ni del router, y con la web sale lo mismo que en feel-react. Golden sin cambios |
| E2 — paquete y proyecto que arranca | hecho | CLI `feel-expo build`/`check` (`--app-id`, `--refresh`, `--prune`), `src/scaffold/` (`project`, `theme`, `app`, `routes`, `screens`, `shared`, `tests`, `docs`), `docs/expo/` niveles 0–2; `expo` en `KNOWN_GENERATORS`; `record.ts` pasa a lo compartido de feel-react. Probado sobre la fixture `store`: `npm install`, typecheck con rutas tipadas, lint, jest (4), `expo export -p web`, `expo-doctor` 20/20, `expo prebuild` de Android y navegación en Chromium (portada, detalle, redirección, guarda → login, 404) contra el servidor de mocks; tests en `test/scaffold.test.js` |
| E3 — DSL: bloque `mobile` (D11) | hecho | feel-core: `mobile.navigation` en la app y en los layouts, `modals[].mobile.presentation`, `gen/mobile.js` (heurística), `CHK-MOBILE-NAV`/`CHK-MOBILE-TABS`, `feel describe`, `references/mobile.md` de `/feel-design`; D11 en `completed_plans/PLAN-DSL.md`. feel-expo: cada página en el subgrupo de su módulo; el `_layout` del grupo es `Stack`, `Tabs` o `Drawer` (`navigation.gen.ts`, `NavigationMenu` sembrado, `DrawerButton`), con una pila por módulo. La fixture `store` sale en drawer. Probado sobre ella en drawer y con `mobile: { navigation: tabs }`: typecheck, lint, jest, `expo export -p web`, `expo-doctor` 20/20 y en Chromium (menú y pestañas sin Administración sin sesión, navegación, enlace profundo, guarda → login) |
| E4 — tema y `common` | hecho | `src/scaffold/common.js` (`COMPONENTS` con piezas y `compoundVariants`, `catalog.json`) y las vistas en `assets/common/` (21 componentes, 11 secciones, infraestructura generada: `cn`, interop de `expo-image`, `useThemeColor`, `AsyncBoundary`); de feel-react/shared, `commonInfrastructure` (formato, tipos de sección con `PickedFile`, stores de toasts y confirmaciones) y `commonMessagesContent`; `i18n.ts` mínimo (idioma del teléfono); `ThemeScope`; `Toaster` y `ConfirmDialog` en el layout raíz. Probado sobre `store`: typecheck, lint, jest (11), `expo export -p web`, `expo-doctor` 20/20 y una pantalla de muestra en Chromium en claro y oscuro (tonos, controles, modal, tabla en tarjetas, formatos en es/EUR). `scripts/dump-store.mjs` vuelca el proyecto para iterar |
| E5 — páginas, formularios y estado | hecho | Hooks de página de feel-react con la plataforma Expo (router, archivo, vista); `router.ts` + `routes.gen.ts` sobre Expo Router; vistas sembradas nativas con el mismo `pageView`; subrutas (pestaña routed, modal con route como pantalla); cabecera, sesión, columnas, descargas, subidas, SSE con `expo/fetch`, NetInfo; dependencias opcionales según el diseño. Probado sobre `store`: typecheck, lint, jest, export web, `expo-doctor` 20/20 y flujos en Chromium |
| E6 — aceptación web y Maestro | hecho | Web: `acceptanceFiles` de feel-core con un **dialecto** (`MOBILE_DIALECT` en `src/scaffold/accept.js`: tarjetas, hojas de opciones, selector de archivos, sin migas ni título), adaptador, Playwright a 412 px y servidor estático del export. Maestro: emisor neutral `gen/maestro.js` → `.maestro/` (63 flujos de 97 casos; el resto, listados en `.maestro/README.md`). Arreglos que destapó: grupos y repeaters con `role=group`, `aria-invalid`, `track` al entrar en la página, modal con route como `dialog`, `Link`/`navigate` que preguntan por cambios sin guardar, aviso sin conexión en la web. Medido sobre `store`: typecheck, lint, jest y **105/105 en Chromium** (94 casos + 11 capturas). Maestro sin ejecutar: necesita un build de preview (E7, cuenta de Expo) |
| E7 — EAS Build y Submit | hecho | `src/scaffold/store.js` + `src/lib/png.js`: iconos (uno por variante, adaptativo y monocromo) y splash claro/oscuro provisionales con los colores del tema; `app.config.ts` con privacy manifest, permisos del selector de fotos (sin cámara ni micrófono, también en Android), `supportsTablet: false` y guarda de producción sin backend; `eas.json` con submit (Play: interna, borrador); `store.config.json` (EAS Metadata) y `docs/expo/store-compliance.md` sacada del diseño; scripts `submit:*` y `metadata:*`; docs 03–07. feel-core: la materialización admite archivos binarios. Medido sobre `store`: typecheck, lint, jest, export web, `expo-doctor` 20/20, `expo prebuild` de Android (targetSdk 36, iconos, permisos), `eas metadata:lint` válido y `eas.json` leído con `@expo/eas-json`. Sin ejecutar: builds y submits en EAS (cuentas del usuario) |
| E8 — notificaciones push | hecho (falta probarlo en un teléfono) | feel-core: `mobile.push` (`register`, `unregister`, `ask`) en el schema de la app, `pushOf` en `gen/mobile.js`, `model.mobile.push`, `CHK-MOBILE-PUSH`, `feel describe` y `references/mobile.md`. feel-expo: `src/scaffold/push.js` → `src/notifications/push.gen.ts` (permiso según `ask`, token de Expo Push, registro y borrado al cerrar sesión, `data.url` al tocar), `<PushNotifications />` en el layout raíz, `expo-notifications` + `expo-device` solo con push, plugin con el icono monocromo y el color de la variante, `google-services.json` opcional (o `GOOGLE_SERVICES_JSON` de EAS), `docs/expo/09-push.md`. Medido sobre `store` con un contrato `devices`: typecheck, lint, jest, export web, `expo-doctor` 20/20 y `expo prebuild` de Android (icono y color en el manifest, plugin de Google Services con el archivo). Sin probar: un push real (Firebase del usuario) e iOS (cuenta de Apple) |
| E9 — EAS Update y Workflows | hecho y medido en un teléfono (`e2e.yml` pide plan de pago) | `src/common/lib/updates.ts` (`AppUpdates` en el layout raíz: busca al volver al primer plano, como mucho cada 15 min, y aplica en el siguiente arranque); scripts `update:preview`, `update:production` (10 %), `workflow:checks`, `workflow:e2e`; perfil `e2e` en `eas.json` (la app de preview contra los mocks: APK y simulador de iOS, canal propio) con `EXPO_PUBLIC_E2E`; `expo-build-properties` para permitir `http` solo en builds que no son de producción y van a los mocks o a un servidor `http://`; producción exige `https://`. `src/scaffold/workflows.js` → `.eas/workflows/` (semillas): `checks.yml` (PR: `check` + aceptación web), `preview.yml` (push a main: las mismas comprobaciones → fingerprint → get-build de preview → update al canal preview si el nativo no cambió, build de preview si cambió), `e2e.yml` (a mano, plan de pago: fingerprint → get-build → repack o build → Maestro en emulador con los mocks en el mismo worker), `release.yml` (tag `v*`: build + submit) y `hotfix.yml` (a mano: update a producción al 10 %). Docs 08 y 10, y «When it does not work» en la 02. feel-core: los scripts de Maestro van a los mocks por `localhost`. Medido sobre `store`: typecheck, lint, jest, export web, `expo-doctor` 20/20 y `expo prebuild` de Android por variante (cleartext solo en e2e; el manifest de debug lo mantiene para Metro). **`checks.yml` medido en EAS** (`workflow:run`): verde en ~5 min, `npm ci`, typecheck, lint, jest 11/11, export web y aceptación web **94/94** en el Chromium que instala `playwright install --with-deps` en la máquina de EAS. `eas workflow:validate` acepta `checks`, `preview`, `release` y `hotfix`. **`e2e.yml` no corre en el plan gratuito** (`Running maestro_test jobs requires a paid plan`: EAS rechaza el workflow entero antes de empezar, sin coste). **`preview.yml` medido**: comprobaciones → huella → sin build con esa huella → build de preview de Android (la huella del build coincide con la del job: la próxima vez actualizará). **Actualización real medida**: `npm run update:preview` (sin build) llega a Store (Preview) en el teléfono al segundo arranque, como se espera de `fetchUpdateAsync` + aplicar en el siguiente. Sin backend, el entorno `preview` de EAS apunta a los mocks del PC (`http://<IP>:4318`, `CLEARTEXT` por `http://`) |
| E10 — observabilidad | hecho (sin cuenta de Sentry: sin eventos reales) | `@sentry/react-native` y `expo-insights` siempre; `src/common/lib/observability.ts` (Sentry desactivado sin `EXPO_PUBLIC_SENTRY_DSN` y en desarrollo; entorno = canal de EAS; etiquetas de la actualización y el runtime; usuario solo por id con auth; trazas de navegación al 20 %), `ErrorBoundary` del layout raíz (informa y deja reintentar, con su tema) y `withErrorReporting(RootLayout)`; Metro con `getSentryExpoConfig` (debug ids) y el plugin de Sentry con `disableAutoUpload` sin `SENTRY_AUTH_TOKEN`; la privacidad declara diagnósticos; doc 11. Medido sobre `store`: typecheck, lint, jest, export web, `expo-doctor` 20/20, `expo prebuild` de Android (`shouldSentryAutoUploadGeneral = false` sin token: el build no falla) y **aceptación web 94/94** con Sentry en el layout. Sin probar: un evento real (cuenta de Sentry del usuario) |
| E11 — payload del agente y puertas | hecho | `src/scaffold/agent.js`: `/feel-generate-expo` sintetizada por app (unidades de `workUnits`, ahora en feel-react/shared; los layouts muestran su navegador generado y, en drawer, `navigation-menu.tsx`), agentes `feel-expo-builder`, `-code-reviewer` (con la regla `native`: lo que pasa en la web y rompe en el teléfono) y `-design-reviewer` (412 px, ítem `touch`), skills de la pila (`feel-expo-ui`, `-data`, `-routing`, `-forms`, `-state`, con las versiones del catálogo sin el `~`) y de servicio (`feel-expo-eas-build`, `-submit`, `-update`, `-workflows`, `-release`; `-push` solo con `mobile.push`), `docs/feel/` (arquitectura y convenciones de Expo) y el contexto por harness. Skills y MCP oficiales de Expo: `.mcp.json` (`https://mcp.expo.dev/mcp`) y `enabledPlugins` (`expo@claude-plugins-official`) como semillas, con la regla de que mandan los docs del proyecto. `scripts/feel-check.mjs` adaptado a NativeWind (colores solo en `src/theme/`, fracciones sí, `style` solo con valores calculados, catálogo por piezas) y en `npm run check`. `EVOLUTION.md` en `--refresh` con el `evolution.js` de feel-react parametrizado (`target`). Arreglos que destapó: `navigation-menu.tsx` con `className` de plantilla y `'white'` fijo, `text-[10px]` en `Badge`. Medido sobre `store` (con el `node_modules` del proyecto de EAS): typecheck, lint (0 errores), `feel:check` y aceptación web; `test/agent.test.js` (CLI real, `feel:check` y evolución) |
| E12 — fixture, golden y `expo-check` | hecho | La fixture `store` con su bloque `mobile` (drawer, vista rápida como hoja); `test/fixture.test.js` contra `test/golden/store-expo/` (303 archivos), con el bloque `mobile` en el proyecto, todos los tipos de sección usados y `feel:check` en verde; `scripts/expo-check.js` (`npm run expo-check`). Arreglos que destapó: `doctor` con `npx expo-doctor@latest` y `testTimeout` de 15 s en jest (el primer test de formulario recién instalado pasaba de 5 s). **Medido con `npm install` real** (13 min en Windows): `npm ci --dry-run` acepta el lockfile, expo-doctor, typecheck, lint, `feel:check`, jest 11/11 con la caché vacía, export web, **aceptación 94/94** en Chromium, 11 capturas y `expo prebuild` de Android (`com.example.store.dev`, esquema `store-development`); después, `npm run expo-check` de punta a punta en verde |

## Decisiones tomadas durante la implementación

- **Sin `theme.dark`, un solo modo** (I15 de `PLAN-FEEL-REACT.md`): `tokens.ts` solo con `light`, `ThemeProvider` sin
  mirar el modo del teléfono, `userInterfaceStyle: 'light'` y el splash sin variante oscura.

### Requisito de uso

- **Los builds nativos se hacen en la nube con EAS Build**: feel-expo no pide Android Studio ni Xcode en el equipo
  del desarrollador. En local solo corren typecheck, lint, tests, la web y `expo prebuild`. Hace falta una cuenta
  de Expo (gratuita para empezar) desde el primer build nativo; las de Apple y Google, desde la subida a las
  tiendas (E7). Debe constar en el README de feel-expo, en el del repo y en `docs/expo/`.

### E1

- **Se comparte por ruta, no por copia**: los renderizadores compartidos escriben en `src/api/<servicio>/`,
  `src/common/lib/` y `src/common/stores/`, y el proyecto Expo usa esas mismas rutas. Lo que dependa de la
  plataforma lo decide un objeto `platform`; hoy solo el almacenamiento de los stores persistidos
  (`storage(kind, purpose)` → expresión para `createJSONStorage`, archivo del que se importa y cómo lo cuenta el
  comentario). `WEB` reproduce lo de siempre, así que feel-react no cambia.
- **La cabecera `@generated` lleva el nombre del generador** (`HEADER(app, generator)`); `rebrand` la cambia en
  lo que emiten los renderizadores compartidos, sin tocarlos uno por uno.
- **No se comparten** (cada generador emite su archivo con la misma API): `env.ts` (Vite frente a
  `EXPO_PUBLIC_*`), `i18n.ts`, `features.gen.ts` y `analytics.ts` (`localStorage`, `window`), `realtime.ts`
  (`EventSource`), `upload.ts`, `download.ts`, `use-online.ts` y los componentes.
- **Los hooks de página (`pages.js`) se quedan en feel-react por ahora** (resuelto en E5: adaptador de plataforma): atan a TanStack Router en unos 32 puntos
  (`getRouteApi`, `useNavigate`, `useMatch`, `Link`). Abstraer el router antes de tener Expo Router generado
  (E2) sería adivinar su forma: se decide en E5, con las dos formas delante, entre un adaptador de router en
  `pages.js` o un renderizador de páginas propio de feel-expo.
- **Riesgo anotado para E5**: `http.ts` usa `AbortSignal.any` y `AbortSignal.timeout`. RN 0.88 los implementa
  (`src/private/webapis/dom/abort-api`) y su `URL` toma tal cual una URL absoluta; falta confirmarlo en un build real.

### Fidelidad del diseño (I13 de feel-react)

- **Las imágenes de los ejemplos del contrato** (`feel contract examples`) se publican igual que en feel-react, en
  `public/feel-media/<servicio>/` (`mediaFiles` de feel-react/shared): la exportación web, la aceptación y las
  capturas las enseñan. **En nativo no cargan**: la URL es relativa al servidor web. Para verlas en el teléfono, los
  mocks tendrán que dar la URL absoluta del servidor de desarrollo (pendiente).
- **La puerta de fidelidad (`design:fidelity`) no se emite en Expo**: mide el DOM de la web por sus anclas
  `data-feel-*`, y las vistas de React Native no las llevan. Los agentes de Expo sí reciben la guía de contenido
  estático (logo, imágenes, iconos y enlaces del frame, exportados con `feel-react figma export`).

### E12

- **Una sola fixture para los dos generadores**: la `store` de feel-react gana el bloque `mobile` (`navigation: drawer`
  en la app, porque sus entradas llevan a dos layouts, demasiadas para pestañas; y la vista rápida de `product-list`
  como `presentation: sheet`). Se editó en un workspace temporal y pasó `feel validate store --ready`; feel-react
  lo ignora, así que su golden no cambia.
- **El golden `test/golden/store-expo/` deja fuera** el payload del agente (assets estáticos: los cubre
  `agent.test.js`), las imágenes (PNG que pinta zlib: sus bytes pueden cambiar con la versión de Node; los cubre
  `store.test.js`) y `feel-generated.json` (hashes). Los tokens del tema sí entran: salen igual del CSS fuente que
  de feel-ui compilado.
- **`doctor` es `npx expo-doctor@latest`**, no `expo-doctor`: no es una dependencia (Expo lo ejecuta siempre con
  npx, en su última versión, como `eas-cli`). `expo-check` lo destapó: el script no se encontraba.
- **`testTimeout: 15000` en el jest del proyecto**: recién instalado (CI, o Windows con el antivirus), el primer test
  que monta un formulario pasaba de los 5 s por defecto mientras jest-expo transforma React Native; en caliente,
  menos de uno.
- **`expo-check` instala de verdad** (~20 min en Windows): `npm install`, `npm install --package-lock-only` y
  `npm ci --dry-run`, lo que hará EAS (el bug del lockfile de la cuenta de Expo). Para iterar,
  `--node-modules <dir>` enlaza (junction) un `node_modules` instalado con el mismo `package.json` y copia su
  lockfile (expo-doctor lo pide). Con el enlace, **`expo prebuild` se omite**: `withPackageRefactor` busca con un
  glob de tinyglobby que entra por el enlace y no termina (medido: 50 min colgado; el mismo glob, 0,0 s con un
  `node_modules` real). Cada paso tiene un tiempo máximo para que un cuelgue falle en lugar de esperar.
- **Al limpiar, primero se quita el enlace** (sin seguirlo) y solo después se borra la carpeta temporal: un borrado
  recursivo que lo atravesara vaciaría el `node_modules` enlazado.
- **Los puertos 4317 y 4318 se comprueban antes de la aceptación**: Playwright en CI no reutiliza servidores, y un
  `npm run mocks` olvidado daba un fallo confuso.
- **`expo prebuild` solo de Android fuera de macOS** (`--platform all` en macOS); comprueba el `applicationId` y el
  esquema de deep links de la variante `development`. Maestro y los builds de EAS siguen siendo manuales o de CI.

### E11

- **Skills y MCP oficiales de Expo: se declaran, no se copian.** Las `expo/skills` (23: `expo-router`, `eas-update`,
  `eas-workflows`, `eas-app-stores`, `eas-observe`…) cubren lo genérico de Expo y EAS; las del proyecto, lo que
  feel-expo ya cableó, el orden de `docs/expo/` y dónde se para por la cuenta del usuario. Algunas oficiales empujan
  a otra cosa (`expo-data-fetching` con SWR o loaders, `expo-design-system` con Tamagui, `expo-project-structure`),
  así que el contexto fija la precedencia: **mandan los docs y skills del proyecto**.
- **`eas-cli` primero; el MCP de Expo, opcional.** Medido el 2026-12-05 en `eas-cli@latest`: la CLI ya trae
  `workflow:logs`, `workflow:validate`, `workflow:runs`/`view`/`status`, `observe:errors`/`metrics-summary`/… y
  `build:view --json`, así que las skills de servicio usan la CLI. El MCP solo añade lo que la CLI no lee: el log
  completo de un build (`build_logs`), issues de Sentry, cuelgues y comentarios de TestFlight y reseñas de las
  tiendas; sin él, el agente pregunta al usuario qué ve en la consola. Escribir en las tiendas (contestar reseñas) es
  público: lo aprueba el usuario.
- **Declaración por harness**: en Claude Code, `.mcp.json` (servidor `expo`, http) y `enabledPlugins` en
  `.claude/settings.json`. Medido en la documentación de Claude Code: `enabledPlugins` no instala el plugin (cada
  persona ejecuta `claude plugin install expo@claude-plugins-official --scope project`, que el proyecto expone como
  `npm run agent:setup`: viaja con cada clon, lo anuncian la salida de `build` y el README, y `/feel-generate-expo`
  avisa una vez si falta; `build` no lo ejecuta porque un generador solo escribe archivos), y el servidor del plugin y
  el de `.mcp.json` comparten URL, así que se conecta una vez. Las dos son semillas. En opencode no se emite
  `opencode.json` (el formato de `mcp` cambia entre la v1 y la v2): su `AGENTS.md` da la URL y `npx skills add expo/skills`.
- **Sin `expo-mcp` local** (capturas y toques en el dispositivo con `EXPO_UNSTABLE_MCP_SERVER=1`): es inestable, pide
  la cuenta y el último SDK, y en iOS solo funciona en macOS. La revisión de diseño sigue sobre el export web a 412 px.
- **Toda acción que gasta cuota o llega a clientes se pregunta** (build, submit, update a producción, workflow, tag,
  `metadata:push`); las cuentas (Expo, Apple, Google, Firebase, Sentry) las abre el usuario.
- **`feel-check.mjs`** (el proyecto no es `"type": "module"`): las reglas de feel-react con NativeWind. Colores solo en
  `src/theme/`; valores arbitrarios solo como fracción (`w-[48%]`: la escala no la tiene); `style` solo con valores
  calculados (insets, progreso); el catálogo une los ejes de las piezas de un componente (`badgeVariants` +
  `badgeTextVariants`) y lista uno a uno los controles de `form-controls`. Entra en `npm run check` (y por tanto en
  `checks.yml`).
- **El revisor de código mira lo que la web deja pasar** (regla `native`): textos fuera de `<Text>`, elementos del DOM,
  `window`, clases que el teléfono ignora y `Link` importado de `expo-router`. La aceptación corre en la web y no los ve.
- **`EVOLUTION.md` compartido**: `lib/evolution.js` de feel-react recibe un `target` (generador, vista de página,
  archivo del layout y si es semilla, tema, navegación); el de React es el de siempre, así que su golden no cambia.

### E10

- **Sentry siempre instalado y apagado sin DSN**: no es parte del diseño, y una app de tienda sin informe de errores
  es la excepción. Sin `EXPO_PUBLIC_SENTRY_DSN` no envía nada; en desarrollo tampoco (los errores se ven en Metro).
- **El plugin de Sentry siempre, la subida solo con token** (`disableAutoUpload: !SENTRY_AUTH_TOKEN`): sin cuenta, el
  build sale igual (medido en `expo prebuild`). Org y proyecto por variables de EAS, no en el código.
- **Entorno = canal de EAS y la actualización como etiqueta**: un error de una actualización se arregla con
  `update:rollback`; uno del build, con otro build. `Updates.isEmbeddedLaunch` lo distingue.
- **`ErrorBoundary` exportado del layout raíz** (Expo Router): sustituye todo el árbol, así que trae su
  `ThemeProvider`; usa los textos comunes `error` y `retry`.
- **Source maps de las actualizaciones**: el job `update` de los workflows los sube solo; desde el PC,
  `npx sentry-expo-upload-sourcemaps dist` (doc 11).
- **EAS Insights es solo instalar `expo-insights`**: arranques por versión y adopción de cada actualización.

### E9

- **Un perfil `e2e`, no el de preview**: el de preview es el de los testers y apunta a su backend (variables del
  entorno `preview` de EAS); los flujos de Maestro necesitan los datos de los mocks. `e2e` es la variante preview
  (mismo id y esquema, los de los flujos) con `EXPO_PUBLIC_E2E=true`, que manda sobre cualquier URL, y canal propio
  para que ninguna actualización le llegue. Android en APK; iOS como app de simulador (sin cuenta de Apple).
- **Sin Metro, los mocks están en el equipo que corre el emulador**: `10.0.2.2` en Android y `localhost` en el
  simulador de iOS (`env.ts`). El servidor de mocks se arranca en el `before_maestro_tests` del job `maestro`.
- **Los scripts de Maestro (`runScript`) corren en el equipo, no en el teléfono**: `MOCKS_URL` por defecto es
  `localhost` (corrige E6, que ponía `10.0.2.2`).
- **`http` solo donde hace falta** (`expo-build-properties`, `usesCleartextTraffic`; `NSAllowsLocalNetworking` en
  iOS): builds que no son de producción y van a los mocks (`e2e`) o a un backend `http://` de la red local.
  Producción falla en EAS sin `https://`. El manifest de debug (development build) lo permite siempre para Metro.
- **La huella del job `fingerprint` lleva el `env` del perfil `e2e`** (`APP_VARIANT`, `EXPO_PUBLIC_E2E`): cambian
  `app.config.ts`, y con otro `env` nunca encontraría el build e2e. Medirlo en la primera ejecución.
- **Maestro en EAS pide un plan de pago** (medido): un workflow con un job `maestro` no arranca en el plan gratuito,
  y antes iba en el mismo workflow que llevaba el cambio a los testers. Se separa: `preview.yml` (gratis) lleva el
  cambio tras las mismas comprobaciones que un PR (la aceptación web cubre los casos de Maestro salvo los de
  `.maestro/README.md`) y `e2e.yml` queda a mano. Llevar a los testers por huella: con el mismo nativo, update; con
  otro, un build (una actualización sobre otro nativo rompería su app; `runtimeVersion` por `appVersion` no lo evita).
- **Workflows como semillas**: como `eas.json`, se ajustan a cada equipo. `release.yml` lleva iOS (se borra sin
  cuenta de Apple); `e2e.yml` solo Android (el emulador basta y gasta menos).
- **Las actualizaciones se aplican en el siguiente arranque**, nunca recargando con el usuario dentro; producción
  empieza al 10 % (`update:edit` sube, `update:rollback` deshace).
- **Cambiar de idioma dentro de la app sigue pendiente**: `i18n.ts` también lo lee la aceptación web en Node, y
  guardar la elección (MMKV) o recargar (`expo-updates`) desde ahí la rompería. Hace falta separar la lectura del
  idioma guardado en un archivo que la aceptación sustituya, como `expo-localization`.

### E8

- **`mobile.push` en la app, no en las páginas**: registrar el dispositivo es de la app entera. `register` es una
  escritura con `token` en el cuerpo JSON (y `platform` si lo declara); `unregister`, con el token en la ruta
  (`{token}`) o en el cuerpo. `ask`: `signIn` por defecto con `auth` (el backend sabe de quién es el teléfono),
  `launch` sin ella, `manual` si una pantalla lo explica antes de pedirlo (lo que recomiendan Apple y Google).
- **Sin `needs` para push, por ahora**: `feel needs` y `feel contract fake` recorren páginas y secciones; la
  operación de registro tiene que estar en un contrato (real o provisional escrito a mano). Revisarlo si hace falta.
- **Tocar una notificación abre `data.url`** (una ruta de la app, nunca `//` ni otro esquema) con `router.push`:
  las guardas deciden como con un enlace. Arranque en frío con `getLastNotificationResponse` (síncrono en el SDK 58).
- **El borrado va antes de cerrar la sesión** (`useSignOut`): la llamada necesita el token de la sesión. Una sesión
  caducada (401) no lo borra: ya no hay con qué.
- **Nunca lanza**: `registerForPush()` devuelve `registered | denied | unavailable | failed`; web, simulador y
  emulador sin Google Play son `unavailable`. En desarrollo escribe el token en la consola de Metro para probarlo en
  expo.dev/notifications.
- **`google-services.json` opcional**: sin él la app compila (el plugin de Google Services falla si el archivo no
  existe) y Android no da token. `app.config.ts` usa `GOOGLE_SERVICES_JSON` (variable de archivo de EAS) o el archivo
  junto a él. Por eso `app.config.ts` importa `node:fs` y pasa al tsconfig de Node (`tsconfig.accept.json`, con
  `resolveJsonModule`): el de la app no carga los tipos de Node.
- **Icono de la notificación = el monocromo de E7**, con el color de la variante: el plugin lo escala.
- **ESLint (`import/namespace`) no ve `Notifications.AndroidImportance`** (enum de un `.types`): import con nombre.
- **La fixture `store` no lleva push**: su contrato `identity` no tiene registro de dispositivos y añadirlo cambia
  el golden de feel-react. Los tests usan una variante con el contrato `devices` de los tests de feel-core.

### Cuenta de Expo y primer build (entre E7 y E8)

- **`apps/<app>-expo/` fuera de los workspaces y del git del monorepo**, con su propio repo: EAS sube el repositorio
  que contiene el proyecto (desde el monorepo, todo; con la carpeta ignorada, nada) y npm metería Expo en la raíz.
- **El primer `npm install` deja un lockfile que `npm ci` rechaza** (bug de npm con *peers* opcionales: `ajv` de
  `@hookform/resolvers` queda en el 6 de ESLint) y EAS instala con `npm ci`. Se arregla con `npm install
  --package-lock-only`. Para E12: `expo-check` corre `npm ci --dry-run` y `02-development-build.md` lo cuenta.
- **Un build de preview no llega a los mocks**: sin Metro no hay `hostUri`, `localhost` es el teléfono y Android bloquea
  `http://` en release. Para E9: los flujos de Maestro en EAS Workflows levantan el servidor de mocks en el mismo job
  (o el perfil `preview` apunta a un backend de prueba con HTTPS).
- **Los radios del tema, números en px** (corrige E0/E4): NativeWind da a `borderRadius` el valor de la variable tal
  cual y un `TextInput` de Android cierra la app con `'0.5rem'` (en la web y en jest no se ve). `tokens.ts` lleva px
  y `ThemeProvider` les pone la unidad en la web. Un proyecto ya generado tiene que cambiar su `tokens.ts` (semilla).
- **El JS de Metro y el build instalado deben coincidir en módulos nativos**: servir la rama con push a un build sin
  `expo-notifications` rompe el layout raíz (`Cannot find native module 'ExpoDevice'`).
- **Medido**: proyecto `@asuridev/store` en EAS, development build de Android en la nube terminado (keystore de
  `.dev` creado por EAS, `versionCode` remoto).

### E7

- **Iconos y splash de partida, generados**: el DSL no tiene iconos, y sin ellos el primer build no sale. `src/lib/png.js`
  (PNG sin dependencias: zlib y `crc32` de Node 22) pinta un círculo con los colores del tema: icono opaco en RGB
  (App Store rechaza el canal alfa), capa delantera transparente del icono adaptativo con la marca en el 66 % central,
  monocromo para el icono temático de Android 13+, splash claro y oscuro sobre `base-100` y favicon. Son **semillas**
  (del usuario: se cambian por los de Figma) y cada variante tiene su color (`primary`, `secondary`, `neutral`)
  para distinguir las tres instaladas. Se dibujan una vez por proceso (caché).
- **La materialización de feel-core admite binarios** (`content` Buffer): compara bytes; el hash de un texto es el de
  sus bytes UTF-8, así que los manifiestos de antes siguen valiendo y el golden de feel-react no cambia.
- **Privacy manifest**: las tres APIs de motivo obligatorio de la plantilla de React Native (UserDefaults CA92.1,
  FileTimestamp C617.1, SystemBootTime 35F9.1). Lo que recoge la app (cuenta, archivos, eventos de `track`) no va en
  el manifest sino en las respuestas de App Privacy y Data safety: la lista de cumplimiento lo deduce del diseño.
- **Permisos medidos con `expo prebuild`**: `expo-image-picker` añade CAMERA y RECORD_AUDIO en Android aunque solo se
  use la galería; `cameraPermission: false` / `microphonePermission: false` solo los quitan en iOS (el micrófono
  también en Android), así que van además en `android.blockedPermissions`. Solo con campos file (`use: files`).
- **`supportsTablet: false`**: el diseño es de teléfono; con iPad, App Store pide capturas y revisión de iPad. El iPad
  la abre igual, en una ventana de teléfono.
- **Android: targetSdk 36 / compileSdk 37** con el SDK 58 (medido): lo que exige Play. Sin `expo-build-properties`.
- **Submit de Play a la pista interna en borrador**: una app nueva solo admite borradores por la API, y la primera
  subida es a mano en Play Console (Google no deja a una herramienta crear la primera versión): lo explica
  `05-store-accounts.md`. iOS sin `ascAppId`: el primer `eas submit` crea la app y la clave de la API; después se
  escribe en `eas.json` (necesario para CI, E9).
- **`store.config.json` mínimo y válido**: `eas metadata:lint` (local, sin cuenta) rechaza campos vacíos y exige el
  cuestionario de edad entero (`advisory`) y el contacto de `review`; la semilla lleva solo el título y la
  descripción del idioma por defecto y URL de ejemplo. Lo demás se completa con la doc 07 o con `metadata:pull`.
- **Lista de cumplimiento generada** (`docs/expo/store-compliance.md`, del generador): appId provisional y borrado de
  cuenta (Apple 5.1.1(v), Play) **bloquean**; el borrado se da por cubierto si el diseño llama a un DELETE sobre
  `/me`, `/account` o `/profile`. La fixture `store` tiene login y no borra cuenta: sale bloqueante, a propósito.
- **Guarda de producción**: `app.config.ts` falla en EAS Build (`EAS_BUILD`) si la variante es `production` y no hay
  `EXPO_PUBLIC_API_BASE_URL`: sin ella, la app de tienda llamaría a los mocks de un ordenador que no está.
- **Pendiente**: ejecutar el primer `build:preview`/`build:prod` y los submits con las cuentas del usuario; revisar
  entonces la iOS (privacy manifest agregado, iconos) que en Windows `expo prebuild` no genera.

### E6

- **Un dialecto, no otra aceptación**: los casos siguen siendo los de `acceptancePlan` (datos neutrales);
  `acceptanceFiles(model, { dialect })` deja al generador escribir a su modo los pasos que en el móvil se pintan de
  otro modo (`step(step, scope)`: código, `null` si no tiene equivalente, `undefined` para el de la web), saltar
  casos (`skipCase`), sumar exports de su adaptador y fijar el ancho de las capturas. Sin dialecto sale lo de
  siempre: golden de feel-react sin cambios. El paso `option` lleva además el texto de la opción (`option`).
- **Medido antes de escribir el dialecto**: sin él pasaban 57 de 97. Lo que es del móvil va al dialecto (h1 duplicado
  por la cabecera nativa, tabla en tarjetas `listitem` y barra de orden, hojas de opciones, `filechooser` de
  expo-document-picker en la web, botón «cargar más», sin migas, sin `document.title` ni `<html lang>`); lo que era
  un fallo de la app se arregló en el generador (las vistas sembradas pasan la aceptación tal cual).
- **Sesión en la web**: `memoryStorage` (persist `session`) es `sessionStorage` en la web, su equivalente real; así
  el adaptador entra como el de feel-react. `local` es MMKV, que en la web guarda en `localStorage` con la clave
  `<id><nombre>`.
- **El idioma es el del teléfono**: `chooseLocale` del adaptador cambia `navigator.languages` antes de cargar y
  recarga (expo-localization lo lee al arrancar). Cambiar de idioma dentro de la app sigue pendiente (E9).
- **Las pruebas corren en Node con su tsconfig** (`tsconfig.accept.json`, `@types/node`): el de la app excluye
  `accept/`. El adaptador lee `messages.ts`, que con varios idiomas importa expo-localization: `paths` lo cambia por
  un sustituto con el idioma por defecto. `typecheck` revisa los dos.
- **`expo serve` no hace de SPA** con `output: single` (404 en una ruta profunda): `accept/web-server.mjs` sirve el
  export (`dist-accept/`) con `index.html` de respaldo.
- **Salir con cambios sin guardar**: en una pila, ir a otra página la apila y nada se quita, así que `usePreventRemove`
  no pregunta. `router.ts` registra los bloqueadores de `useBlocker` y `useNavigate` y el `Link` que exporta (las
  vistas lo importan de ahí, no de expo-router) les preguntan antes de moverse, como el bloqueador de TanStack; al
  cerrar la pantalla (atrás, gesto) sigue preguntando `usePreventRemove`.
- **Sin conexión, una sola fuente**: el `onlineManager` de Query. En el teléfono lo alimenta NetInfo; en la web, su
  propio oyente de `online`/`offline` (el módulo web de NetInfo, si existe `navigator.connection`, solo escucha su
  `change`, que no salta al perder la red). `useOnline` lo lee con `useSyncExternalStore`.
- **Maestro, neutral y honesto**: `maestroFlows` traduce cada caso a un flujo (`openLink` con el esquema de la app,
  `scrollUntilVisible` antes de mirar o pulsar porque Maestro no desplaza, `runScript` con `http.post` al servidor de
  mocks). Entrar con sesión es entrar por el formulario de `routing.login` con el usuario que fija `/__feel/session`.
  Lo que Maestro no comprueba igual en Android e iOS (red, reloj, atrás, descargas, archivos, analítica, flags,
  idioma, filas de un repeater, `aria-invalid`, opciones que dependen de datos) queda en la aceptación web y se
  lista en `.maestro/README.md`. Corren contra el build de **preview** (`<appId>.preview`, esquema
  `<app>-preview`): uno de desarrollo abre su lanzador. Sin ejecutar todavía: necesitan ese build (E7).
- **Pendiente**: revisar los flujos de Maestro en un emulador con el primer build de preview y ajustar lo que haga
  falta (esperas, teclado); las capturas de diseño salen a 412 px.

### E5

- **Adaptador en `pages.js`, no un renderizador propio**: los hooks de página (~2400 líneas de lógica: lecturas,
  mutaciones con outcomes, formularios, estado, condiciones) se comparten con `pageHook(model, page, { platform })`.
  La plataforma de feel-react/shared decide, además del almacenamiento, `router` (de qué módulo se importan
  `getRouteApi`, `useNavigate`, `useMatch` y `useBlocker`, cómo se escribe una ruta y el id de una ruta y de una
  subruta), `file` (tipo y schema del archivo elegido) y `view` (las piezas de la vista sembrada). La web emite lo
  mismo que antes: golden sin cambios y `test/shared.test.js` lo vigila.
- **Superficie de TanStack Router sobre Expo Router** (`src/common/navigation/router.ts`, generado): el código de
  los hooks es el mismo en las dos plataformas. El id de una ruta es su patrón de Expo Router (`/catalog/[id]`); sus
  params salen del patrón con tipos de plantilla y sus search params del registro `routes.gen.ts` (el schema de
  `pageSearch`, con `z.coerce.number()`: en la URL de Expo todo es texto). Cambiar search params es
  `router.setParams` (medido en web: `undefined` quita el parámetro); `navigate` apila (`push`), salvo
  `search: true` (moverse dentro de la página: pestaña routed) y `href` (vuelta del login), que reemplazan;
  `useMatch` compara el patrón de `useSegments`; `useBlocker` es `usePreventRemove` (SDK 58) preguntando al soltar.
- **Vista sembrada con el mismo `pageView`** y las piezas nativas de `EXPO_VIEW`: `onPress`, `<Link href={hrefOf(…)}
  asChild>` alrededor de un `Button`, botones del formulario con `submit`, filtros que se aplican al terminar de
  escribir, `ScrollView` con encabezado. Un modal con route (D5) es **una pantalla aparte** (`<X>ModalScreen` en el
  mismo archivo de la vista, ruta propia con `presentation` según `modalPresentation`) que se cierra volviendo atrás
  (`useCloseScreen`); los modales sin route, `Modal` centrado u hoja desde abajo. Una pestaña routed es otra ruta que
  pinta la misma pantalla.
- **Lo de la plataforma, con la API de feel-react**: `document.ts` (`usePageHead` pone el título de la cabecera
  nativa; la miga, si hay, gana: en el móvil no hay migas), `use-sign-out.ts`, `ui.store.ts` (columnas, MMKV),
  `download.ts` (`File.downloadFileAsync` + hoja de compartir; en web, descarga del navegador), `upload.ts` (XHR con
  `{ uri, name, type }` en el `FormData`), `realtime.ts` (SSE leídos con `expo/fetch` en streaming: a diferencia de
  `EventSource`, lleva el token) y `picked-file.ts`. Neutrales y compartidos tal cual: `auth.gen.ts`,
  `errors.gen.ts`, `features.gen.ts` (con `EXPO_PUBLIC_FEATURES`) y `analytics.gen.ts`.
- **Arranque**: el layout raíz espera a hidratar la sesión y a `restoreSession()` con el splash puesto, registra la
  política de errores con `router.replace` (las guardas son componentes: una sesión caducada no necesita invalidar
  nada) y el `QueryCache` informa de las lecturas fallidas. `errors.offline` usa NetInfo: `onlineManager` de Query,
  `useOnline` y el aviso (banner sobre la pantalla o toast).
- **Dependencias opcionales** (`use` en `stack-catalog.js`): los selectores (`expo-image-picker`,
  `expo-document-picker`), `expo-file-system` + `expo-sharing` y NetInfo solo se instalan si el diseño tiene campos
  file, descargas o `errors.offline` (un módulo nativo de más pesa y puede pedir permisos en las tiendas).
  `file-upload.tsx` es del generador por eso: con `--refresh` pasa a tener o no los selectores.
- **`Button` acepta etiqueta + `Badge`** (texto y componente mezclados): cada texto lleva el estilo de la variante.
- **Pendiente**: cambiar de idioma dentro de la app (feel-react recarga la página; en el móvil hará falta
  `expo-updates` `reloadAsync`, E9). Aviso de lint del React Compiler en `form.watch` (`reset` de campos
  dependientes, código compartido): no es error; revisarlo con `useWatch`/`subscribe` de RHF.
- **Medido sobre `store`** (Windows, ~16 min de `npm install`): typecheck, lint (0 errores), jest (11; la primera
  pasada puede agotar 5 s por la caché fría de Babel), `expo export -p web`, `expo-doctor` 20/20 y en Chromium a
  400 px contra los mocks: búsqueda y orden en la URL (y quitarlos), enlace de fila, detalle, pestaña routed (y
  vuelta), modal con route como pantalla, insignia del carrito, validación en un modal, guarda → login → vuelta al
  `redirect` con toast, y asistente por pasos con el campo de imagen.

### E4

- **Un componente son varias piezas (slots), cada una con su cva**: en React Native el color del texto no se hereda de
  la vista, así que la caja y su texto llevan clases aparte (`buttonVariants`, `buttonTextVariants`). Los ejes son
  comunes a las piezas y `<X>Variants` es la intersección de sus `VariantProps`.
- **Nunca dos clases para la misma propiedad**: NativeWind no resuelve conflictos por orden como el CSS. Lo que combina
  dos ejes (tono × apariencia, marcado × inválido) va en `compoundVariants`; los ejes sueltos no llevan color.
- **Mismos nombres y props que feel-react** (`DataTable`, `ItemList`, `FormSection`…, `section-types.ts` compartido):
  los hooks de página de E5 alimentan a los dos igual. Lo que cambia en el móvil: la tabla es una lista de tarjetas (la
  primera columna es el título; las ordenables, una barra de chips), las cuadrículas tienen una o dos columnas,
  `Select`/`MultiSelect`/`Combobox` abren una hoja inferior, `Range` es un paso a paso (−/+, `adjustable` para lectores
  de pantalla), `FormSection` no tiene `<form>` (sus `actions` reciben `submit`) y liga cada campo con `Controller`.
- **Las colecciones pintan todas sus filas** (van dentro del `ScrollView` de la pantalla, junto a otras secciones); una
  pantalla que solo es una lista larga o infinita puede pasarla a FlashList. `BarChart` son vistas con ancho en %:
  `react-native-svg` queda para gráficos de verdad.
- **Las vistas son archivos reales** (`assets/common/`), no plantillas: no dependen del modelo. Lo generado lleva la
  cabecera al emitirse.
- **`role` y `aria-*`** (RN ≥ 0.71, RN Web 0.19+) en los componentes nuevos; los controles se nombran con
  `aria-label` = etiqueta del campo (no hay `<label for>`). En la web RN Web ya hace `dialog` el modal de arriba (con
  las props sobrantes, así que se nombra con `aria-label` en `<Modal>`): el panel solo es `dialog` en el móvil. Medido:
  sin eso salían tres `dialog`, uno de ellos el de una hoja cerrándose.
- **`ThemeScope`**: en la web `<Modal>` se monta en un portal, fuera de las variables CSS de `ThemeProvider`, y salía
  sin estilos; el modal vuelve a poner los tokens. En el móvil las variables de NativeWind viajan por contexto.
- **`useThemeColor`** para las pocas props que piden un color y no una clase (`ActivityIndicator`,
  `placeholderTextColor`); `cssInterop` de `expo-image` para que `Image` acepte `className`.
- **i18n adelantado a lo mínimo**: `format.ts` y `messages.ts` (compartidos) leen `./i18n`, así que feel-expo emite ya
  `i18n.ts` con los idiomas, moneda, zona e idioma del teléfono (`expo-localization`). Cambiar de idioma en la app llega
  con E5. Los textos propios de feel-expo (`goHome`, `choose`…) se añaden a los comunes con `extra`.
- **Archivos subidos**: `FieldConfig.upload` recibe un `PickedFile` (uri, nombre, tipo, tamaño), no un `File`; el
  selector (expo-document-picker / expo-image-picker) llega con las subidas en E5.
- **Sin `feel:catalog`/`feel:check` todavía**: el catálogo se siembra y el agente lo mantiene; su sincronización y la
  regla de colores fuera del tema llegan con `feel-check.js` (E11). Mientras, `test/common.test.js` vigila que las
  vistas solo usen colores del tema.

### E3

- **Cada página en el subgrupo de su módulo** (`src/app/(main)/(catalog)/catalog/[id]/index.tsx`), siempre: con
  pestañas o drawer, el subgrupo es la pestaña (o la entrada del menú) con su propia pila; con stack no lleva
  `_layout`. Así cambiar `mobile.navigation` solo reescribe `_layout`, sin mover rutas (ni el `feel-generated.json`).
- **Pestañas JS (`Tabs` de expo-router), no `NativeTabs`**: las nativas piden un layout aparte para la web
  (`_layout.web.tsx` con las pestañas sin estilo) y una pestaña que se oculta o aparece al cambiar la sesión
  remonta el navegador. Las JS funcionan igual en web (aceptación). Revisar al cerrar E6 si las nativas compensan.
- **Nunca `href: null` para ocultar una pestaña**: medido en el SDK 58 (web), saca la ruta del enlazado y su
  dirección acaba en `/` (el login de un módulo sin entrada no se abría). Se oculta el botón con
  `tabBarItemStyle: { display: 'none' }` (y la barra en las páginas del módulo sin entrada); la guarda sigue
  decidiendo el acceso.
- **Drawer de expo-router** (desde el SDK 56 va dentro de `expo-router/drawer`; no hace falta
  `@react-navigation/drawer`). Su contenido es `NavigationMenu` (del agente: es vista) y la cabecera de la primera
  pantalla de cada pila lleva `DrawerButton` (`DrawerActions.toggleDrawer()` de `expo-router/react-navigation`).
  Con drawer, toda pila tiene página inicial: la de su entrada o, si el módulo no tiene, la de ruta más corta.
- **`unstable_settings.initialRouteName`** en la pila de cada módulo: un enlace profundo a un detalle deja debajo la
  página de la entrada, y atrás vuelve a ella.
- **Iconos con expo-symbols** (`SymbolView` con `{ ios, android, web }`): el DSL nombra Material Symbols (lo que
  pinta en Android y web) y `src/lib/icons.js` lo traduce a SF Symbols; uno desconocido va con `circle` en iOS y un
  `TODO(feel)`.
- **Las entradas, generadas** (`navigation.gen.ts`: `ENTRIES`, `useNavigationEntries`, `isActive`) con el mismo
  acceso que la guarda: pestaña oculta o entrada fuera del menú para quien no puede abrirla.
- **Textos de la navegación en el idioma por defecto**: su traducción llega con i18n en E5.

### E2

- **Rutas generadas, pantallas del agente**: cada página es `src/app/(<grupo>)/<segmentos>/index.tsx` (del generador:
  guarda, título de la cabecera y la pantalla) y `src/modules/<m>/pages/<p>/<p>-screen.tsx` (semilla). El grupo es el
  layout efectivo (`(main)`, `(admin-admin-shell)` para el de un módulo); E3 le dará pestañas o drawer.
- **La guarda es un componente** (`common/navigation/guard.tsx`) y no un `_layout` por grupo: en un mismo layout
  conviven páginas públicas y con roles. Sin sesión → login con `?redirect=`; sin rol → `routing.forbidden`.
- **La sesión se hidrata antes de la primera pantalla** (`useSyncExternalStore` sobre `persist.hasHydrated`, con el
  splash puesto): SecureStore es asíncrono y la guarda redirigiría antes de leer el token.
- **Almacenamiento en el móvil**: `persist: local` → MMKV; `session` → memoria hasta cerrar la app (no hay
  pestañas); token con `storage: local` → SecureStore (cifrado), y en web, el almacenamiento del navegador.
- **Mocks en desarrollo sin configurar nada**: `env.ts` apunta, si no hay `EXPO_PUBLIC_API_BASE_URL`, al servidor de
  mocks (`npm run mocks`, el de feel-core) en el host desde el que el móvil carga Metro (`hostUri`). El servidor ya
  respondía CORS, así que la web también funciona.
- **Rutas tipadas también en CI**: Expo solo genera `.expo/types` al arrancar el servidor; `scripts/typegen.cjs` llama
  a su generador (módulo interno de `@expo/cli`) antes de `tsc`. Si una versión del SDK lo mueve, avisa y sigue sin
  rutas tipadas. Revisarlo en cada subida de SDK.
- **appId**: `--app-id` (validado como identificador inverso) en `feel-stack.json`; sin él, `dev.feel.<app>` con aviso.
  Variantes: `.dev` y `.preview` en id, nombre y esquema de deep link.
- **`eas-cli` fuera del proyecto, global y requisito** (2026-12-05): `expo-doctor` lo marca si va en el proyecto. Los
  scripts usaban `npx eas-cli@latest`, pero consulta el registro en cada ejecución (medido: más de 3 min el primero,
  sin red no arranca) y el agente encadena muchos comandos. Ahora se instala con `npm install -g eas-cli`, los
  scripts, skills y docs llaman a `eas`, `npm run doctor` empieza por `eas --version` y `eas.json` fija la versión
  mínima; la nube trae la suya. Quitarlo ahorró 275 paquetes. `eas.json` y `eas-project.json` (owner y projectId, que
  `eas init` no puede escribir en un `app.config.ts` dinámico) son del usuario.
- **Jest sin MMKV**: Nitro (de MMKV 4) arrastra `nitro-core`, solo ESM, que jest-expo no transforma. En lugar de
  copiar su `transformIgnorePatterns` (cambia con el SDK), `src/test/setup.ts` sustituye MMKV por memoria.
- **`npm install` del proyecto: ~22 min en Windows** la primera vez (1810 paquetes con eas-cli). Pesa en `expo-check`
  (E12): conviene cachear `node_modules` entre ejecuciones.

### E0

- **NativeWind 4.2.7 con Tailwind CSS 3.4**, no la v5: la v5 (Tailwind 4) está en RC y no se genera sobre una RC. La
  guía oficial de 4.2.7 es para el SDK 57; con el 58 funciona igual (metro `withNativeWind`, babel con
  `jsxImportSource: 'nativewind'` + `nativewind/babel`, `nativewind/preset`). Revisar al salir la v5 estable.
- **El daisyUI de feel-ui no corre en nativo**, pero sus tokens sí: los colores van en `oklch()`, que React Native no
  entiende, y el generador los convierte a canales RGB (`--color-primary: 45 105 222`) con `culori` (ya lo usa el
  repo), ajustando la gama en oklch. Tailwind los lee como `rgb(var(--color-x) / <alpha-value>)`, así funcionan las
  opacidades (`bg-primary/50`). Radios tal cual (`rounded-box`, `rounded-field`, `rounded-selector`).
- **Tema por `vars()` de NativeWind en la vista raíz**, elegido con `useColorScheme()`: el mismo código en nativo y
  en web. Medido en Chromium: el botón primario es `rgb(45, 105, 222)` en claro y `rgb(96, 149, 250)` en oscuro.
- **La plantilla del SDK 58 pone las rutas en `src/app/`** y trae `typedRoutes` y `reactCompiler` en
  `experiments`: el proyecto generado sigue esa forma.
- **Accesibilidad en web**: `accessibilityRole` llega a ARIA (`header` → `heading`, `button` → `button`). Un
  `<Link asChild>` expone a su hijo como `link`, igual que las acciones de navegación de feel-react, así que la
  aceptación por rol y nombre sirve tal cual.
- **TypeScript 6 cambia dos cosas**: exige declarar los imports de efecto (`declare module '*.css'` en
  `nativewind-env.d.ts`) y ya no carga los `@types` globales (`"types": ["jest"]` en el tsconfig).
- **Testing Library 14: `render` es asíncrono** (`await render(...)`).
- **MMKV 4** necesita `react-native-nitro-modules` como dependencia directa; en web persiste sobre `localStorage`
  (comprobado: el estado de Zustand sobrevive a una recarga).
- **Versiones de los módulos del SDK como las escribe `npx expo install`** (`~58.0.x`): es el contrato de
  compatibilidad de Expo y `expo-doctor` lo vigila; el lockfile fija la exacta. El resto, exactas.
- **Web con `output: single`** (SPA estática) para la aceptación: la plantilla trae `server`, que necesita un
  servidor de Expo para servir la app.
- **En Windows `expo prebuild` solo genera Android**: la configuración de iOS se valida en EAS Build o en macOS.
  Esta máquina no tiene Android SDK, así que el primer build nativo (E2/E7) se hará en EAS con la cuenta del usuario.
