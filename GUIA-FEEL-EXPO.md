# Guía feel-expo: del diseño a la app en el teléfono (y en las tiendas)

Esta guía cuenta, paso a paso, lo que hace un desarrollador para convertir un diseño de feel en una app móvil
Android + iOS con **feel-expo**. Cada paso dice qué ejecutar y, sobre todo, **qué está pasando por debajo**: cuando
algo falle, sabrás en qué capa mirar.

Para el detalle de cada servicio de Expo, el proyecto generado trae su propia ruta de aprendizaje en inglés,
`docs/expo/00…11`. Aquí se resume y se enlaza (las fuentes están en
[`packages/feel-expo/assets/docs/expo/`](packages/feel-expo/assets/docs/expo/)). El estado y las decisiones del
generador están en [`PLAN-FEEL-EXPO.md`](PLAN-FEEL-EXPO.md).

---

## 0. El mapa

```
 TU PC                                                     NUBE DE EXPO (EAS)
 ─────                                                     ──────────────────
 ① diseño validado   specs/<app>/*.feel.yaml
        │  feel-expo build
        ▼
 ② apps/<app>-expo/  (repo git propio)
        │  npm install · npm run mocks · npm run web
        ▼
 ③ la app en el navegador, contra mocks            ④ eas login --device · eas init
                                                           │
                                                           ▼
                                                    ⑤ development build ──► QR ──► 📱
        ┌──────────── Metro (npm start) sirve el JS ─────────────────────────────┘
        ▼
 ⑥ /feel-generate-expo: los agentes completan las pantallas
        │
        ▼                                           ⑦ build de preview ──► testers
                                                    ⑧ eas update ──► JS nuevo sin build
                                                    ⑨ EAS Workflows (CI)
                                                    ⑩ submit ──► TestFlight / Google Play
```

**La regla de oro: los builds nativos se hacen en la nube.** Compilar una app Android pide el SDK de Android y
Gradle; una de iOS pide un Mac con Xcode. feel-expo no te pide ninguno de los dos. En tu equipo corre todo lo que
es JavaScript (typecheck, lint, tests, la versión web, la aceptación) y **EAS Build** compila los binarios en
servidores de Expo. La contrapartida es que necesitas una cuenta de Expo desde el primer build para el teléfono.

### Qué es EAS

**EAS** son las siglas de **Expo Application Services**: los servicios en la nube de Expo, la empresa que hace el
framework. Conviene separar dos cosas que llevan el mismo nombre:

- **Expo, el framework.** Gratis y de código abierto; corre en tu PC. Es el SDK, Expo Router, Metro, `expo start` y
  `expo prebuild`.
- **EAS, los servicios.** Corren en los servidores de Expo y piden una cuenta. Tienen un plan gratuito con límites y
  planes de pago.

Los servicios de EAS que usa esta guía:

| Servicio | Qué hace | Comando |
|---|---|---|
| **EAS Build** | Compila el binario nativo (APK, AAB o IPA) en la nube | `eas build` |
| **EAS Submit** | Sube un build a Google Play o a App Store Connect | `eas submit` |
| **EAS Update** | Manda JavaScript nuevo a las apps ya instaladas, sin pasar por la tienda | `eas update` |
| **EAS Workflows** | CI/CD: encadena comprobaciones, builds, updates y envíos | `eas workflow:run` |
| **EAS Metadata** | Sube la ficha de la App Store (textos, capturas) | `eas metadata:push` |

**`eas-cli`** es la herramienta de terminal que habla con esos servicios. Se instala global y se invoca como
**`eas`**: por eso los comandos son `eas build`, `eas update`… La configuración de los builds vive en **`eas.json`**.

---

## 1. Requisitos

| Qué | Por qué |
|---|---|
| **Node 22.13 o posterior** y **git** | Lo exige el SDK 58 de Expo; git, porque EAS sube el repositorio del proyecto |
| **feel-system instalado** (ver abajo) | Los paquetes aún no están en npm: se usan desde este repo |
| **EAS CLI global**: `npm install -g eas-cli` | Los scripts del proyecto (`build:*`, `update:*`, `workflow:*`, `submit:*`) llaman a `eas`. Detalle en el paso 6 |
| **Cuenta de Expo** (gratuita) | Desde el primer build para el teléfono. [expo.dev/signup](https://expo.dev/signup) |
| **Un teléfono Android** | Para empezar. No hace falta cuenta de Google para instalar builds de desarrollo |
| *(Opcional)* **Apple Developer Program**, 99 USD/año | Apple solo deja instalar builds en un iPhone físico con una cuenta de pago |
| *(Para publicar)* **Google Play Console**, 25 USD una vez | Solo para subir a la tienda |

```bash
git clone <este repo> feel-system && cd feel-system
npm install
npm run build                                          # compila @feel-system/ui (los tokens del tema salen de aquí)
npm link -w packages/feel-core -w packages/feel-expo   # comandos `feel` y `feel-expo` globales
npm install -g eas-cli                                 # comando `eas` global
```

**Qué está pasando.** `npm link` crea en tu instalación global de npm un enlace a cada paquete, así `feel` y
`feel-expo` funcionan desde cualquier carpeta sin publicarlos. `npm run build` compila la librería CSS de la que
feel-expo lee los colores, radios y tipografía del tema.

> En **Git Bash sobre Windows**, `export MSYS_NO_PATHCONV=1`: si no, Git Bash convierte argumentos como `/` en
> rutas de Windows.

---

## 2. Partir de un diseño listo

El generador no inventa nada: traduce un diseño **validado**. Si aún no lo tienes, el
[README](README.md#guía-paso-a-paso) cuenta los pasos 1 a 3: `feel init`, `/feel-design` con el diseñador y los
contratos de los backends. Lo importante:

```bash
feel validate <app> --ready
```

**Qué está pasando.** `--ready` comprueba que el diseño está completo, no solo bien escrito:
- cada página y layout está aprobado (`status: ready`);
- cada sección con datos cita una operación real de un contrato (o de uno provisional, con aviso);
- las rutas no chocan.

Si pasa, cualquier generador (React o Expo) puede producir una app que arranca.

### El bloque `mobile` (opcional)

El mismo diseño sirve para la web y el móvil. Lo que solo tiene sentido en el teléfono va en un bloque `mobile`.
**Sin bloque, una heurística ya decide**, y `feel describe <app>` te muestra qué eligió:

```yaml
# specs/<app>/app.feel.yaml
mobile:
  navigation: tabs        # tabs (barra inferior) · drawer (menú lateral) · stack (sin navegación)
  push:                   # solo si la app manda notificaciones
    register: devices.registerDevice
    unregister: devices.unregisterDevice
    ask: signIn           # signIn · launch · manual
```

- **`tabs`** cuando hay entre 2 y 5 destinos del mismo layout; cada módulo necesita su `navigation.icon` (Material
  Symbols).
- **`drawer`** cuando son más, o alguna entrada lleva a otro layout. Por ejemplo, una zona de administración: una
  barra de pestañas no podría saltar a ella.
- Un modal puede declarar `mobile: { presentation: sheet | fullscreen }`. En el teléfono sube desde abajo o
  ocupa la pantalla.

Los criterios completos están en la skill `/feel-design`
([`references/mobile.md`](packages/feel-core/assets/skills/feel-design/references/mobile.md)). Tras tocar el bloque,
`feel validate <app> --ready` otra vez: hay reglas propias (`CHK-MOBILE-NAV`, `CHK-MOBILE-TABS`, `CHK-MOBILE-PUSH`).

---

## 3. Generar el proyecto

Desde el workspace de diseño:

```bash
feel-expo build specs/<app> --app-id com.tuempresa.app
```

Te pregunta el stack (`--defaults` toma lo de por defecto) y crea **`apps/<app>-expo/`**.

**Qué está pasando.** feel-expo carga el modelo de la app (el mismo que usa feel-react) y escribe un proyecto
**Expo SDK 58 + React Native 0.88**:

- **Rutas de Expo Router** en `src/app/`. Hay un grupo por layout del diseño y, dentro, un subgrupo por módulo con
  su pila. El `_layout.tsx` de cada grupo es la navegación que decidió el bloque `mobile`: `Tabs`, `Drawer` o
  `Stack`. Las páginas con acceso restringido pasan por una guarda que manda al login o a "prohibido".
- **Datos y estado**: TanStack Query para el servidor y Zustand para el estado local. Lo que persiste va en
  MMKV, y la sesión en SecureStore o en memoria. Las capas de API, sesión y paginación son **las mismas** que en
  feel-react, compartidas, no copiadas.
- **Formularios**: React Hook Form + Zod, con la validación que dice el diseño.
- **Tema**: los tokens de `@feel-system/ui` convertidos a RGB para **NativeWind** (Tailwind en React Native),
  en claro y oscuro.
- **Mocks**: un servidor con estado derivado de los contratos. La app arranca sin backend (en qué se diferencia de
  feel-react: paso 5).
- **Servicios de EAS cableados**:
  - `app.config.ts` con tres variantes: development, preview y production;
  - `eas.json` con los perfiles de build y de submit (qué son: paso 7);
  - iconos y splash provisionales con los colores del tema;
  - la ficha de la tienda;
  - EAS Workflows;
  - Sentry;
  - push, si lo declaraste.
- **El payload del agente**: skills, agentes revisores y `docs/feel/` con las convenciones (paso 10).

Cada archivo tiene **dueño**, y lo registra `feel-generated.json`:
- **Generador**: llevan la cabecera `@generated` y se reescriben en cada `--refresh`. No se editan: se cambia el
  diseño.
- **Agente o tú**: las pantallas (`*-screen.tsx`), los componentes de `common/`, el tema y `eas.json`. Se siembran
  una vez y después son tuyos.

**Sobre `--app-id`.** Es el identificador en las tiendas: el `bundleIdentifier` de iOS y el `package` de Android.
Se guarda en `feel-stack.json` y **no se puede cambiar después de publicar**: para la tienda sería otra app. Sin
él, el proyecto usa uno provisional (`dev.feel.<app>`) que sirve para desarrollar, y la lista de cumplimiento te lo
marcará como bloqueante.

> ¿Quieres ver qué haría sin escribir nada? `feel-expo check specs/<app>`.

---

## 4. El proyecto en su propio repo git e instalar

```bash
cd apps/<app>-expo
git init && git add -A && git commit -m "Proyecto generado por feel-expo"
npm install                         # ~10–20 min la primera vez en Windows
npm install --package-lock-only     # reescribe el lockfile para que npm ci lo acepte
npm ci --dry-run                    # comprueba lo que hará EAS
git add package-lock.json && git commit -m "lockfile"
```

**Qué está pasando.**

- **Repo propio, fuera de cualquier monorepo.** EAS Build no sube una carpeta: sube el **repositorio git** que la
  contiene, respetando el `.gitignore`.
  - Dentro de un monorepo subiría todo el monorepo.
  - En una carpeta ignorada por git no subiría nada.
  - Con un repo propio, sube exactamente el proyecto.
- **El baile del lockfile.** EAS instala con `npm ci`, que exige que `package.json` y `package-lock.json`
  coincidan al milímetro. El primer `npm install` deja un lockfile que `npm ci` rechaza: es un bug de npm con las
  dependencias *peer* opcionales. `--package-lock-only` lo reescribe sin tocar `node_modules`, y `npm ci --dry-run`
  te confirma en segundos que EAS no fallará en "Install dependencies". Si te saltas esto, lo descubres tras
  esperar en la cola de EAS.

---

## 5. Verlo funcionar en local, sin cuenta

```bash
npm run mocks     # terminal 1: servidor de mocks con estado en el puerto 4318
npm run web       # terminal 2: la app en el navegador
npm run check     # typecheck, lint, feel:check, tests y export web
```

**Qué está pasando.**

- `npm run mocks` levanta un servidor HTTP que responde lo que dicen los contratos y **recuerda** lo que haces. Si
  creas un producto, aparece en la lista. Es el mismo servidor que usan las pruebas de aceptación.
- `npm run web` arranca la app con **react-native-web**: tus componentes de React Native pintados como HTML. No es
  idéntico al teléfono (fuentes, gestos, teclado), pero sirve para iterar rápido y es donde corre la aceptación
  automática.
- `npm run check` es la puerta de calidad local:
  - **typecheck**, también con las rutas tipadas de Expo Router;
  - **lint**;
  - **feel:check**, las reglas de arquitectura que ESLint no ve: imports entre módulos, colores fuera del tema y
    archivos generados editados a mano;
  - **jest**;
  - **el export web**: si compila para producción, compila.

**Cómo sabes que salió bien.** La portada carga con datos de los mocks, navegas entre módulos, una página protegida
te lleva al login y `npm run check` termina sin errores.

### ¿Y en feel-react? Los mocks funcionan distinto

En los dos generadores la app arranca sin backend, pero por caminos distintos:

| | feel-react (web) | feel-expo (móvil) |
|---|---|---|
| Dónde viven los mocks | **Dentro del navegador**: con `VITE_API_MOCKS=true`, `main.tsx` carga **MSW**, un *service worker* que intercepta cada `fetch` y responde con los `src/api/<servicio>/mocks.gen.ts` | **En un servidor aparte** de tu PC (`accept/mock-server.mjs`, puerto 4318): la app lo llama por HTTP |
| Qué arrancas | Solo `npm run dev` | `npm run mocks` **y** la app |
| El servidor con estado | Existe también, pero solo para la aceptación: Playwright lo levanta solo en `npm run accept` | Es el que usa la app, el de la aceptación y el de Maestro |
| Backend real | `VITE_API_MOCKS=false` + `VITE_API_BASE_URL` | `EXPO_PUBLIC_API_BASE_URL` (en `.env` o en el entorno de EAS) |

**Por qué.** Un teléfono no tiene *service workers*, así que las llamadas tienen que salir de verdad hacia un
servidor. La app lo busca en tu PC: en desarrollo, en la misma IP que usa para llegar a Metro; en la web, en el host
de la página. El proyecto Expo también trae los `mocks.gen.ts` de MSW, porque la capa de API es compartida con
feel-react, pero no los usa para arrancar.

---

## 6. Login en Expo con `--device`

```bash
eas login --device
eas whoami          # debe imprimir tu usuario
```

**Qué está pasando.** `eas login` tiene varias formas de autenticarte:

| Forma | Cómo | Cuándo |
|---|---|---|
| *(por defecto)* navegador | El CLI abre tu navegador y espera la vuelta en un puerto local | Cuando el terminal puede abrir el navegador y recibir la respuesta |
| **`--device`** | El CLI te da una **URL y un código**. Los abres en el navegador de **cualquier dispositivo** (el PC, el móvil), apruebas el acceso con tu cuenta y el CLI, que estaba consultando a Expo, recibe la sesión | **La que funciona siempre**: Git Bash, WSL, terminales sin navegador, redes que bloquean el puerto de vuelta |
| `--no-browser` | Usuario y contraseña en el terminal | Cuentas sin SSO ni 2FA complicada |
| `--sso` | Inicio de sesión único de tu organización | Cuentas de empresa |

Con `--device` el CLI no necesita que el navegador "vuelva" a él. El login se completa del lado de Expo y el CLI
solo pregunta "¿ya aprobó?" hasta que la respuesta es sí; es el mismo flujo que usan las teles para iniciar
sesión. La sesión queda guardada en tu carpeta de usuario y sirve para todos tus proyectos hasta que hagas
`eas logout`.

**¿Por qué global y no una dependencia del proyecto?** Es lo que recomienda Expo, y tiene tres razones:
- **No es una dependencia.** `expo-doctor` lo marca si va en `package.json`, y engordaría el `npm install` de cada
  clon y de la CI.
- **`npx eas-cli@latest` es lento.** Consulta el registro de npm en cada ejecución (aquí llegó a tardar más de 3
  minutos) y sin red no arranca. El agente, que encadena muchos comandos, lo sufre más que nadie.
- **Las versiones están cubiertas.** `eas.json` fija la versión mínima (`cli.version`) y la CLI se niega a trabajar
  con una más vieja. Además, ella misma avisa cuando hay una nueva: actualízala con `npm install -g eas-cli@latest`.

Los scripts del proyecto (`npm run build:dev` y compañía) llaman a `eas`. `npm run doctor` empieza por
`eas --version`, así que si falta, falla ahí. En la nube (EAS Build y Workflows) no hace falta nada: las máquinas de
Expo traen la suya.

---

## 7. Crear el proyecto en EAS

```bash
eas init
```

Crea el proyecto en tu cuenta y te imprime su **project id**. Cópialo, junto con tu usuario, en
`eas-project.json`:

```json
{ "owner": "tu-usuario-de-expo", "projectId": "el-id-que-imprimió-eas-init" }
```

```bash
git add eas-project.json && git commit -m "Proyecto de EAS"
```

**Qué está pasando.** Normalmente `eas init` escribiría el id en `app.json`. Aquí la configuración es
**`app.config.ts`**, código que se evalúa en cada build, y EAS no puede editar código. Por eso `app.config.ts` lee
`eas-project.json`. No es un secreto: versiónalo.

**Las tres variantes.** `app.config.ts` produce tres apps distintas que conviven en el mismo teléfono:

| Variante | appId | Nombre | Para qué |
|---|---|---|---|
| development | `com.tuempresa.app.dev` | *App (Dev)* | Desarrollo: carga el JS desde tu PC |
| preview | `com.tuempresa.app.preview` | *App (Preview)* | Testers: la app real, sin tu PC |
| production | `com.tuempresa.app` | *App* | Las tiendas |

Cada una tiene su icono (con otro color, para distinguirlas), su esquema de enlaces profundos y su canal de
actualizaciones. La variante la elige la variable `APP_VARIANT`, que pone cada perfil de `eas.json`.

### `eas.json`: perfiles de build y de submit

`eas.json` le dice a EAS **cómo compilar** la app (sección `build`) y **cómo subirla a las tiendas** (sección
`submit`). Un **perfil** es una receta con nombre dentro de cada sección: `eas build --profile preview` compila con la
receta `preview`. Los scripts ya llevan el perfil dentro: `npm run build:dev` usa `development`, `build:preview` usa
`preview` y `build:prod` usa `production`.

**Perfiles de build** (qué se compila):

| Perfil | Qué produce | Opciones clave |
|---|---|---|
| `development` | La app *(Dev)* con las herramientas de desarrollo: carga el JS desde Metro | `developmentClient: true`, `distribution: internal` (se instala por enlace o QR) |
| `preview` | La app real para testers, sin tu PC | `distribution: internal`; en Android un **APK** (instalable desde un enlace) |
| `production` | La versión para las tiendas | En Android un **AAB** (el formato que exige Google Play); `autoIncrement` sube solo el número de build |
| `e2e` | La app de preview conectada a los mocks, para Maestro (paso 13) | Además, en iOS, un build de **simulador** |

Cada perfil fija también:
- **`APP_VARIANT`**: la variante de la tabla anterior.
- **`environment`**: qué variables de entorno de EAS usa (paso 11).
- **`channel`**: el canal por el que esa app recibe las actualizaciones (paso 12).

**Qué es submit.** *Submit* es **subir un build ya compilado a una tienda**. `eas build` te da el archivo de la app;
`eas submit` lo entrega a **Google Play Console** o a **App Store Connect** (TestFlight), donde se revisa y se
publica. Sin EAS Submit se hace a mano:
- en Android, subiendo el AAB en la web de Play Console;
- en iOS, con Xcode o Transporter, **en un Mac**.

Con EAS Submit se hace desde la nube, con las credenciales guardadas en EAS, y se puede automatizar (`release.yml`).

El **perfil de submit** `production` dice a dónde va cada plataforma:
- **Android**: a la pista **`internal`** (testing interno, solo los testers que invites) y como **`draft`**
  (borrador). Google solo admite borradores por la API en una app nueva, y tú decides en Play Console cuándo pasarla
  a revisión o a producción.
- **iOS**: a **TestFlight**. Está vacío porque el primer `eas submit` pide la cuenta de Apple y crea la app; después
  se apunta ahí su `ascAppId`.

`eas.json` es **tuyo** (semilla): cámbialo cuando tu equipo lo necesite (otra pista de Play, más perfiles).

### Cómo se conecta todo: tu cuenta, el proyecto y el repo

Hay tres enlaces distintos, y se hacen en momentos distintos:

| Enlace | Cuándo | Dónde queda guardado |
|---|---|---|
| **Tu terminal ↔ tu cuenta** | Paso 6: `eas login --device` | En tu PC (la sesión del CLI). **No** está en el repo |
| **El proyecto ↔ un proyecto en EAS** | Este paso: `eas init` | En **`eas-project.json`**, dentro del repo y versionado |
| **Tu repo de GitHub ↔ el proyecto en EAS** (opcional) | Paso 13: expo.dev → tu proyecto → **Project settings → GitHub** | En expo.dev |

El enlace que importa es el segundo:
- `eas init` crea el proyecto en expo.dev (por ejemplo, `@tu-usuario/store`) y te da su `projectId`.
- Tú lo copias a `eas-project.json`.
- `app.config.ts` lo lee en cada arranque y lo expone como `extra.eas.projectId` y `owner`.
- Desde ese momento, cualquier comando `eas …` que lances en esa carpeta sabe a qué proyecto pertenece.

Son dos llaves que se complementan:
- **La sesión dice quién eres.**
- **`eas-project.json` dice a qué proyecto va el trabajo.**

Si otra persona del equipo clona el repo y hace login con una cuenta que tiene acceso al proyecto (por ejemplo, de la
misma organización de Expo), trabaja sobre el mismo proyecto: mismos builds, mismas credenciales, mismos updates.

El tercer enlace, el de GitHub, **no hace falta para compilar**. Solo sirve para que los workflows de
`.eas/workflows/` arranquen solos con tus push y pull requests (paso 13).

### Cómo se lanza cada proceso

**A mano, desde tu terminal.** Los scripts de `package.json` son atajos de `eas-cli` con el perfil ya puesto:

```bash
npm run build:dev -- --platform android      # eas build --profile development
npm run build:preview -- --platform android  # eas build --profile preview
npm run update:preview -- -m "qué cambió"    # eas update --channel preview
npm run submit:android                       # eas submit --profile production --latest
```

Qué ocurre al escribir `npm run build:dev -- --platform android`:

1. **Elige la receta.** El CLI lee `eas.json` y toma el perfil `development`: development build, distribución
   interna y `APP_VARIANT=development`.
2. **Calcula la configuración.** Evalúa `app.config.ts` con esa variante: el appId con sufijo `.dev`, el esquema
   `store-development` y el proyecto de `eas-project.json`.
3. **Sube el proyecto.** Empaqueta la carpeta (respetando `.gitignore`) y la sube a EAS. **No necesita GitHub**: sube
   lo que tienes en tu disco.
4. **Compila en la nube.** El build entra en la cola de Expo. Una máquina de EAS hace `npm ci`, el prebuild y Gradle,
   y deja el APK en expo.dev con un QR (paso 8).

**Con EAS Workflows.** Los archivos de `.eas/workflows/` se lanzan de dos formas:
- **Bajo demanda:** `npm run workflow:checks`, `workflow:preview` o `workflow:e2e`. Suben la carpeta igual que un
  build.
- **Solos, por eventos de git**, una vez conectado GitHub:

| Workflow | Disparador |
|---|---|
| `checks.yml` | Pull request hacia `main` |
| `preview.yml` | Push a `main`: fingerprint y, según el resultado, un update o un build nuevo |
| `release.yml` | Push de un tag `v*` |
| `hotfix.yml`, `e2e.yml` | Solo a mano (`workflow_dispatch`) |

**El development build no está en ningún workflow**, y es a propósito: se lanza pocas veces, la primera vez y cuando
cambia algo nativo. El resto del tiempo el teléfono carga el JavaScript desde Metro (`npm start`, paso 9) y no se
lanza nada en la nube.

---

## 8. El primer development build (Android)

```bash
npm run build:dev -- --platform android
```

La primera vez EAS pregunta si **genera un keystore**: responde que sí.

**Qué está pasando en la nube:**

1. **Subida.** El CLI empaqueta tu repo git (lo versionado, respetando `.gitignore`) y lo sube.
2. **Cola.** En el plan gratuito, tu build espera turno en una cola de menor prioridad: unos minutos, a veces más.
3. **`npm ci`.** El servidor instala las dependencias exactas del lockfile. De ahí el baile del paso 4.
4. **Prebuild (CNG).** Expo genera la carpeta nativa `android/` a partir de `app.config.ts` y de los **config
   plugins**: appId, permisos, iconos, splash, esquema de enlaces y Sentry. Por eso el proyecto no versiona
   `android/` ni `ios/`: se regeneran en cada build (*Continuous Native Generation*).
5. **Gradle** compila y **firma** con el keystore. EAS lo genera y lo custodia. **No pierdas el acceso a tu cuenta
   de Expo**: la versión de tienda debe firmarse siempre con la misma clave.
6. **Artefacto.** Al terminar (10–20 min), el terminal muestra un **QR y un enlace**.

Abre el enlace en el teléfono e instala. Android pedirá permitir instalaciones desde el navegador. Verás
**App (Dev)** en el cajón de apps.

> **iOS** (con Apple Developer Program): primero `eas device:create` para registrar tu iPhone
> (abres el enlace en el iPhone), y después `npm run build:dev -- --platform ios`. EAS te pide la cuenta de Apple y
> crea el certificado y el perfil. En el iPhone, activa **Ajustes → Privacidad y seguridad → Modo desarrollador**.

Detalle: [`docs/expo/02-development-build.md`](packages/feel-expo/assets/docs/expo/02-development-build.md).

---

## 9. Trabajar con el teléfono

```bash
npm run mocks     # terminal 1
npm start         # terminal 2: Metro (expo start --dev-client)
```

Abre **App (Dev)** en el teléfono. Encontrará el Metro de tu PC (misma Wi-Fi), o escanea el QR del terminal.

### Antes de seguir: una app de React Native son dos piezas

Es fácil pensar que el JavaScript "se convierte" en código nativo al compilar. **No es así.** En React Native el
JavaScript viaja dentro de la app como **un archivo aparte**, y un motor lo ejecuta en el teléfono:

```
App.apk / App.ipa
├── Código nativo compilado (Kotlin/Java en Android, Objective-C/Swift en iOS)
│   ├── React Native: el puente entre el JS y las vistas nativas
│   ├── Hermes: un motor de JavaScript (como el V8 de Chrome, pero para móviles)
│   ├── Módulos nativos: notificaciones, MMKV, SecureStore, expo-updates…
│   └── Icono, splash, nombre, permisos, appId (lo que el sistema lee sin abrir la app)
│
└── index.android.bundle  ← tu JavaScript: pantallas, lógica, textos, estilos
    (un archivo más dentro de la app, como una imagen)
```

Cuando abres la app:

1. El sistema arranca la **parte nativa**, que sí es código máquina.
2. Esa parte arranca **Hermes** y le da a ejecutar el `bundle`.
3. Tu JavaScript va diciendo "pinta un botón aquí, un texto allá", y React Native lo convierte en **vistas nativas
   de verdad**: un `<Text>` es un `TextView` en Android y un `UILabel` en iOS. Por eso se ve y se siente nativa.
4. Cuando el JS necesita algo del teléfono (guardar en MMKV, pedir un permiso), llama a un **módulo nativo** que ya
   viene compilado en el binario.

> Hermes precompila tu JS a *bytecode* durante el build, para arrancar más rápido. Pero el bytecode no es código
> máquina: lo sigue interpretando Hermes, y sigue siendo un archivo aparte que se puede sustituir.

**Una analogía**: el binario es un **navegador** (se instala una vez y pesa) y el `bundle` es **la página web** (un
archivo que el navegador ejecuta). Cambiar la página no obliga a reinstalar el navegador. Pero si la página pide algo
que tu navegador no sabe hacer, falla.

Esta separación explica tres cosas de esta guía:
- el development build con Metro (este paso);
- EAS Update (paso 12);
- por qué algunos cambios piden un build nuevo y otros no (paso 12).

### Qué está pasando con el development build

Un development build es **la parte nativa de tu app con las herramientas de desarrollo dentro, pero sin tu
`bundle`**. Al abrirse, pide el JS a **Metro**, el empaquetador que corre en tu PC. Cada vez que guardas un archivo,
Metro manda el JS nuevo y la pantalla se actualiza sin perder el estado (Fast Refresh). No se compila nada.

- **No hace falta otro build** para cambios de JavaScript: pantallas, textos, lógica y estilos.
- **Sí hace falta otro build** cuando cambia la parte nativa: una librería con código nativo
  (`npx expo install …`), un permiso, el icono, `app.config.ts`… La lista completa está en el paso 12. El síntoma de
  olvidarlo es `Cannot find native module '…'`: el JS pide algo que el binario instalado no tiene.
- La app llama a los mocks usando la IP que Metro le pasa, así que `npm run mocks` debe estar corriendo en el PC.

**Si el teléfono no encuentra Metro (Windows):**
- **Wi-Fi marcada como Pública** bloquea conexiones entrantes: márcala como **Privada**.
- **Firewall**: abre los puertos 8081 (Metro) y 4318 (mocks). Desde un PowerShell de administrador:
  `New-NetFirewallRule -DisplayName "Expo" -Direction Inbound -Protocol TCP -LocalPort 8081,4318 -Action Allow -Profile Private`.
- **Compruébalo** desde el navegador del teléfono: `http://<IP del PC>:8081/status` debe responder
  `packager-status:running`.
- **Varias redes** (WSL, VPN): `$env:REACT_NATIVE_PACKAGER_HOSTNAME="<IP>"; npm start`.
- **Router que aísla dispositivos**: usa otra red o el hotspot del teléfono.

---

## 10. Completar la interfaz con agentes

Lo generado arranca, pero las pantallas sembradas son **funcionales y genéricas**. Hacerlas fieles a Figma es
trabajo de agentes. Antes de abrir Claude Code, desde la carpeta del proyecto:

```bash
npm run agent:setup   # una vez por clon: claude plugin install expo@claude-plugins-official --scope project
```

**Qué es y por qué a mano.** Instala el **plugin oficial de Expo** para Claude Code: skills con las respuestas
genéricas de Expo y EAS, y su servidor MCP. `eas-cli` ya lee los logs de los workflows y los errores de Observe; el
MCP añade el log completo de un build, Sentry, TestFlight y las reseñas de las tiendas. Es
**opcional**: sin él, los agentes trabajan igual con los docs y skills del proyecto, que son los que mandan si hay
conflicto.

`feel-expo build` lo deja **declarado**, no instalado. Escribe `.claude/settings.json` con
`enabledPlugins: { "expo@claude-plugins-official": true }` y `.mcp.json` con el servidor. Es como un `package.json`
sin `npm install`. No lo instala él por tres motivos:
- **Es por clon y por persona.** Quien clona el repo nunca ejecuta el generador, pero sí tiene el script.
- **Un generador solo escribe archivos.** Instalar un plugin mete código de terceros en tu Claude Code, y eso no se
  ve en un diff.
- **No todos usan Claude Code.** En opencode las skills se instalan con `npx skills add expo/skills`.

Te enterarás por tres vías:
1. el mensaje *Siguiente* de `feel-expo build`;
2. el `README.md` del proyecto;
3. `/feel-generate-expo`, que al arrancar avisa una vez si las skills de Expo no están y sigue sin ellas.

La primera vez que abras Claude Code en el proyecto te pedirá **aprobar el servidor MCP** de `.mcp.json`. Con `/mcp`
inicias sesión con tu cuenta de Expo (OAuth).

Después abre Claude Code (u opencode) **dentro de `apps/<app>-expo/`** y ejecuta **`/feel-generate-expo`**.

**Qué está pasando.** El orquestador trabaja por **unidades**: primero el **shell** (tema, layouts y componentes
comunes) y después **cada módulo**, en el orden de la navegación. Por cada unidad:

| Agente | Rol | Escribe |
|---|---|---|
| `feel-expo-builder` | Construye las pantallas de la unidad fieles a su frame de Figma, con los componentes y tokens comunes | Solo su unidad |
| `feel-expo-code-reviewer` | Revisa contra las convenciones de `docs/feel/`, incluida la regla *native*: lo que funciona en la web y rompe en el teléfono | No |
| `feel-expo-design-reviewer` | Compara capturas a 412 px con los frames de Figma, incluido el tamaño de los objetivos táctiles | No |

Entre la revisión de código y la de diseño corre la **aceptación** (`npm run accept`): pruebas generadas desde el
spec que el constructor **no puede editar**. Son Playwright en Chromium a tamaño de teléfono, contra los mocks.
Deciden si cada página hace lo que dice el diseño. Si algo falla, el orquestador decide quién lo arregla:
- una vista vuelve al constructor;
- un archivo generado roto es un bug de feel-expo;
- una contradicción del spec es un hueco de diseño.

Las **skills de la pila** cargan solo cuando la tarea encaja, también fuera del orquestador:
- `feel-expo-ui`, `-data`, `-routing`, `-forms` y `-state`;
- las de servicio: `feel-expo-eas-build`, `-submit`, `-update`, `-workflows`, `-release` y `-push`.

Las **skills oficiales de Expo** y su **MCP** (`.mcp.json` → `https://mcp.expo.dev/mcp`, con login OAuth la primera
vez) cubren las dudas genéricas de Expo. Ante un conflicto, **mandan los docs del proyecto**.

Puertas al final:

```bash
npm run check && npm run accept && npm run doctor
```

`npm run doctor` es `expo-doctor`: comprueba que las versiones de las librerías casan con el SDK y que la
configuración no tiene errores conocidos.

---

## 11. Probar con testers: el build de preview

```bash
eas env:set --environment preview --name EXPO_PUBLIC_API_BASE_URL \
  --value https://api-de-pruebas.tuempresa.com --visibility plaintext
npm run build:preview -- --platform android
```

**Qué está pasando.** Un build de preview es **la app de verdad**: sin herramientas de desarrollo y con el
JavaScript dentro. Se instala desde un enlace en vez de una tienda (*internal distribution*). En Android es un
**APK** que cualquiera con el enlace puede instalar; las tiendas quieren un AAB, por eso es otro perfil.

**Por qué necesita un backend.** Sin Metro, la app no sabe dónde está tu PC: `localhost` es el propio teléfono.
Además, Android bloquea `http://` en los builds de release. Por eso el entorno `preview` de EAS lleva
`EXPO_PUBLIC_API_BASE_URL`. Las variables `EXPO_PUBLIC_*` se **incrustan en el JS al compilar**, así que cambiarla
pide un build nuevo o un update.

> **¿Aún sin backend?** Puedes apuntar el preview a los mocks de tu PC (misma Wi-Fi, `npm run mocks` corriendo):
> `--value http://<IP del PC>:4318`. Para estos builds, feel-expo permite `http` (en producción exige `https`).
> Quítalo cuando tengas backend.

Para usar en local los valores de un entorno de EAS: `eas env:pull --environment preview` (escribe
`.env.local`). Detalle: [`03-environments.md`](packages/feel-expo/assets/docs/expo/03-environments.md) y
[`04-internal-distribution.md`](packages/feel-expo/assets/docs/expo/04-internal-distribution.md).

### Variables de entorno: dónde se ponen y cómo se leen

Lo primero es separar **dos momentos** en los que se leen variables. La mayoría de las confusiones vienen de
mezclarlos:

| Momento | Quién lee | Qué variables | Dónde terminan |
|---|---|---|---|
| **Al configurar el build** | `app.config.ts`, ejecutado por Node en tu PC o en la máquina de EAS | Cualquiera: `APP_VARIANT`, `EAS_BUILD`, `SENTRY_ORG`… | En la configuración nativa: appId, nombre, permisos. **No** llegan al JS |
| **Al empaquetar el JS** | Metro, mientras arma el bundle | **Solo** las que empiezan por `EXPO_PUBLIC_` | **Copiadas literalmente dentro del bundle** |

**Por qué `EXPO_PUBLIC_*` es especial.** En el teléfono no hay `process.env`: no hay un sistema operativo con
variables como en un servidor de Node. Lo que hace Expo es buscar en tu código cada `process.env.EXPO_PUBLIC_ALGO` al
empaquetar y **sustituirlo por su valor**, como un buscar y reemplazar. De ahí salen tres consecuencias:

1. **Son públicas.** El valor queda escrito dentro de la app, y cualquiera puede extraerlo del APK. Nunca pongas ahí
   una contraseña, un token ni una clave con permisos de escritura.
2. **Se fijan al empaquetar.** Cambiar una en EAS no afecta a las apps ya instaladas hasta el siguiente build o
   update.
3. **Se leen por su nombre completo.** `process.env.EXPO_PUBLIC_API_BASE_URL` funciona; `process.env[nombre]` o
   `const { EXPO_PUBLIC_X } = process.env` **no**, porque el reemplazo busca el texto exacto.

#### Las variables del proyecto

| Variable | Para qué | Si no la pones |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | La URL del backend | Se usan los mocks de tu PC |
| `EXPO_PUBLIC_API_MOCKS` | `false` obliga a usar el backend real | `true` |
| `EXPO_PUBLIC_FEATURES` | Feature flags encendidos, separados por comas | Los valores por defecto del diseño |
| `EXPO_PUBLIC_SENTRY_DSN` | A dónde se reportan los errores | No se envía nada |
| `EXPO_PUBLIC_E2E` | Solo la pone el perfil `e2e` de `eas.json`: fuerza los mocks para Maestro | `false` |
| `APP_VARIANT` | La variante (development, preview o production). La leen `app.config.ts` y cada perfil de `eas.json` | `development` |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Subir los source maps a Sentry al compilar. El token es **secreto** | No se suben |

#### Dónde se ponen los valores

Depende de **dónde se empaqueta** el JS:

| Situación | De dónde salen los valores |
|---|---|
| `npm start`, `npm run web` (tu PC, con Metro) | **`.env`** y **`.env.local`** de la carpeta del proyecto. `.env.local` gana si una variable está en los dos |
| `npm run build:*` (EAS Build) | El **entorno de EAS** que indica el perfil (`"environment": "preview"`) y el bloque `env` del perfil en `eas.json`. Si una variable está en los dos sitios, gana `eas.json` |
| `npm run update:*` (EAS Update) | **Solo** el entorno de EAS de `--environment` (los scripts ya lo llevan). Desde el SDK 55, los `.env` de tu PC se ignoran |
| EAS Workflows | Lo mismo que el build o el update que lanza el job. Además, el `env` del job en el YAML gana sobre todo lo demás |

**Los `.env` nunca salen de tu PC.** Están en `.gitignore`, así que EAS no los recibe al subir el proyecto. Es
intencionado: lo que va a un build o a un update se configura en EAS, y así es el mismo valor para todo el equipo y
para la CI.

**¿Entonces solo uso el `.env`?** No: el `.env` es solo para tu PC.

| Qué estás haciendo | Dónde pones los valores |
|---|---|
| `npm start` con el development build | `.env` en tu PC |
| `npm run web`, `npm run accept` | `.env` en tu PC (la aceptación pone los suyos) |
| `npm run build:preview` / `build:prod` | **EAS**, entorno `preview` / `production` |
| `npm run update:preview` / `update:production` | **EAS**, el mismo entorno |
| Workflows (CI) | **EAS** |

El `.env` no sirve para los builds por dos razones:
1. **No viaja.** Está en `.gitignore`, así que EAS nunca lo recibe.
2. **Aunque viajara, EAS lo ignora.** Los builds y los updates usan el entorno de EAS que indica el perfil.

En la práctica:
- **Al empezar, casi nunca hace falta un `.env`.** Sin valores, la app usa los mocks de tu PC (`npm run mocks`).
  Solo lo necesitas para apuntar a un backend real mientras desarrollas.
- **Antes del primer build de preview o de producción**, configuras las variables una vez en EAS (`env:set` o
  expo.dev → **Environment variables**).
- **Si quieres que tu PC use lo mismo que EAS**, ejecuta
  `eas env:pull --environment preview`. Así EAS es la fuente y tu `.env.local`, una copia.

> **La trampa habitual.** Cambias un valor en tu `.env`, haces `npm run update:preview` y los testers siguen viendo
> el valor viejo: el update usó el de EAS. Cámbialo **en EAS** y publica el update otra vez.

**En tu PC:**

```bash
cp .env.example .env                                     # la plantilla, con comentarios
eas env:pull --environment preview        # o trae los valores de un entorno de EAS a .env.local
```

Después de cambiar un `.env`, **reinicia Metro** (`npm start`). Si el valor viejo sigue apareciendo, usa
`npx expo start --dev-client --clear`, que vacía la caché del bundle.

**En EAS** (o en expo.dev → tu proyecto → **Environment variables**):

```bash
eas env:set --environment production --name EXPO_PUBLIC_API_BASE_URL \
  --value https://api.tuempresa.com --visibility plaintext
eas env:set --environment production --name SENTRY_AUTH_TOKEN \
  --value <token> --visibility secret
eas env:list --environment production
```

La **visibilidad** decide quién puede ver el valor después:
- **`plaintext`**: visible en la web y en el CLI. Úsala para las `EXPO_PUBLIC_*`; de todos modos acaban dentro de la
  app.
- **`sensitive`**: oculta en los logs, pero legible con `env:pull`.
- **`secret`**: solo la leen las máquinas de EAS durante el build. No puede bajarse ni usarse en un `eas update`
  local. Es para tokens que usa el build, como el de Sentry, y **nunca** con nombre `EXPO_PUBLIC_`.

#### Cómo se leen en el código

**En la app, solo a través de `src/common/lib/env.ts`.** Es un archivo `@generated` que:
1. lee cada `process.env.EXPO_PUBLIC_*` por su nombre completo, para que el reemplazo funcione;
2. las valida con **zod** al arrancar la app: una URL mal escrita la detiene con un error claro, en lugar de fallar
   después en una pantalla cualquiera;
3. calcula valores derivados (la URL de los mocks a partir de la IP de Metro) y exporta un objeto tipado:

```ts
import { env } from '../common/lib/env';   // ruta relativa: el proyecto no usa alias

fetch(`${env.apiBaseUrl}/products`);   // string, ya resuelta: backend o mocks
if (env.sentryDsn) { /* … */ }         // string | null
env.features;                          // string[] | null
```

El propio archivo lo avisa: *Never read process.env elsewhere*. Las pantallas y los hooks importan `env`, y así
hay un único sitio donde ver qué variables usa la app.

**Para añadir una variable tuya**, ten en cuenta que `env.ts` es del generador y se reescribe en cada `--refresh`.
Por eso:
1. Créala en un archivo tuyo (por ejemplo `src/common/lib/app-env.ts`) con el mismo patrón: lectura por nombre
   completo, validación con zod y un objeto exportado.
2. Añádela a `.env.example` con un comentario.
3. Dale valor en cada entorno de EAS que la necesite.

**En `app.config.ts`**, `process.env` se lee directamente, porque se ejecuta en Node: es configuración del build,
no código de la app. Ahí viven `APP_VARIANT`, la comprobación que **rompe a propósito** un build de producción sin
`EXPO_PUBLIC_API_BASE_URL` en `https://`, y las variables de Sentry. Si necesitas un valor del build dentro de la app
(no secreto), pásalo por `extra` en `app.config.ts` y léelo con `Constants.expoConfig.extra`.

**Comprobar qué resolvió cada variante**, sin compilar:

```bash
APP_VARIANT=preview npx expo config --type public             # Git Bash
$env:APP_VARIANT='preview'; npx expo config --type public     # PowerShell
```

---

## 12. Actualizaciones sin pasar por la tienda (EAS Update)

```bash
npm run update:preview -- -m "Corrige el formato del precio"
```

**Qué está pasando.** Como viste en el paso 9, una app instalada son dos piezas: el **binario nativo** (lo que
compiló EAS Build) y el **`bundle` de JavaScript**. EAS Update publica **solo un `bundle` nuevo**. Las apps ya
instaladas lo descargan, y en el siguiente arranque Hermes ejecuta ese en lugar del que venía dentro. Sin build ni
revisión de tienda: un error de texto se arregla en minutos.

### ¿Update o build nuevo?

**La regla:** hace falta un build nuevo cuando cambia algo que el sistema operativo o el código compilado necesitan
**antes de que tu JavaScript arranque**. Lo que solo usa tu JavaScript mientras corre se actualiza por aire.

No es solo "cuando cambia un módulo nativo": el icono, por ejemplo, no es un módulo, pero el teléfono lo muestra sin
abrir la app, así que va dentro del binario.

| Cambio | ¿Build nuevo? | Cómo llega |
|---|---|---|
| Pantallas, componentes, estilos, tema (`tokens.ts`) | No | Update |
| Lógica: validaciones, cálculos, navegación, pantallas nuevas | No | Update |
| Imágenes, fuentes y textos que usa tu JS | No | Update (viajan con el `bundle`) |
| Una variable `EXPO_PUBLIC_*` | No | Update (se incrusta en el JS al publicarlo) |
| Añadir, quitar o actualizar una **librería con código nativo** (cámara, push, mapas, pagos) | **Sí** | Build (y, para la tienda, submit y revisión) |
| Un **permiso** (cámara, ubicación, notificaciones) | **Sí** | Build |
| **Icono**, **splash**, **nombre** bajo el icono | **Sí** | Build |
| appId, esquema de enlaces, config plugins (`app.config.ts`) | **Sí** | Build |
| Subir el **SDK de Expo** o React Native | **Sí** | Build |

Una librería de solo JavaScript (fechas, utilidades) no cuenta como nativa: viaja con el update.

**No tienes que llevar la cuenta a mano.** El **fingerprint** calcula un hash de toda la parte nativa (librerías,
`app.config.ts`, permisos, assets nativos). `preview.yml` lo usa para decidir solo (paso 13): si el hash no cambió,
update; si cambió, build. En local: `npx expo-updates fingerprint:generate`.

### Tres cuidados

1. **Un `--refresh` de feel-expo puede traer cambios nativos.** Si el diseño añade `mobile.push` o un campo de subir
   archivos, el generador añade librerías nativas y permisos. El fingerprint lo detecta.
2. **Respeta la runtime version.** Un update solo llega a builds con la misma runtime version. En este proyecto es la
   `version` del diseño. **Cuando hagas un cambio nativo, sube `version` en `app.feel.yaml` y regenera**: así los
   teléfonos con el binario viejo dejan de recibir updates pensados para el nuevo. Si se te olvida, un update que
   llama a un módulo nativo que el binario viejo no tiene **rompe la app** de esos usuarios. Es el error más típico
   con EAS Update.
3. **Las tiendas ponen límites.** Apple y Google permiten actualizar el JS por aire para **arreglar y mejorar**, no
   para **cambiar lo que la app es** sin pasar por revisión (convertir una tienda en un juego, activar funciones que
   esquivan lo revisado). Correcciones, ajustes de diseño y mejoras de pantallas existentes son el uso normal.

### Cómo funciona la entrega

- **Canales**: cada build escucha el canal de su perfil (`preview` o `production`). El update va a un canal.
- **Cuándo se ve**: la app busca updates al arrancar y al volver a primer plano (como mucho cada 15 min), los
  descarga y **los aplica en el siguiente arranque**. Nunca recarga una pantalla mientras alguien la usa. En la
  práctica: cierras la app del todo, la abres (descarga) y la vuelves a abrir (ves el cambio).
- **Producción, por pasos**: `npm run update:production` llega primero al 10 % de los teléfonos. Luego
  `update:edit --rollout-percentage 50/100`, o `update:rollback` si algo va mal.

Detalle: [`08-updates.md`](packages/feel-expo/assets/docs/expo/08-updates.md).

---

## 13. CI con EAS Workflows

feel-expo deja en `.eas/workflows/` estos flujos (son tuyos: cámbialos a tu gusto):

| Workflow | Cuándo | Qué hace | Plan |
|---|---|---|---|
| `checks.yml` | Cada pull request a `main` | `npm run check` + aceptación en Chromium | Gratis |
| `preview.yml` | Cada push a `main` | Las mismas comprobaciones y después **fingerprint**: si lo nativo no cambió, un update a los testers; si cambió, un build de preview nuevo | Gratis |
| `release.yml` | Un tag `v*` | Builds de producción y su envío a las tiendas | Gratis |
| `hotfix.yml` | A mano | Un update de producción al 10 % | Gratis |
| `e2e.yml` | A mano | Maestro en un emulador Android contra los mocks | **De pago** |

**Qué es el fingerprint.** Un hash de todo lo que afecta al binario: librerías nativas, `app.config.ts` y permisos.
Si ya existe un build de preview con ese hash, los testers tienen el binario correcto y basta con mandar el JS. Si
no, un update rompería sus apps, así que se compila uno nuevo.

Para que arranquen solos: expo.dev → tu proyecto → **Project settings → GitHub**, e instala la app de Expo en el
repo. Mientras tanto, a mano: `npm run workflow:checks` y `npm run workflow:preview`. Detalle:
[`10-ci-cd.md`](packages/feel-expo/assets/docs/expo/10-ci-cd.md).

### Maestro: la aceptación en el teléfono de verdad

**Qué es.** [Maestro](https://maestro.dev) es una herramienta de pruebas de punta a punta (*end-to-end*) para apps
móviles. Abre tu app **real** en un emulador, un simulador o un teléfono, y la usa como una persona: toca, escribe,
hace scroll y comprueba que aparece lo que debe. Cada prueba es un **flujo** en YAML, sin código:

```yaml
# .maestro/catalog/product-detail/01-muestra-sus-secciones-con-los-datos.yaml (recortado)
appId: com.example.store.preview
---
- launchApp:
    clearState: true                       # abre la app desde cero
- runScript:
    file: ../scripts/mocks.js
    env: { ACTION: reset }                 # deja los mocks en su estado inicial
- openLink: "store-preview://catalog/p-1"  # entra por enlace profundo a un producto
- scrollUntilVisible:
    element: "Desk lamp"                   # hace scroll hasta ver el nombre del producto
```

Busca los elementos **por lo que ve el usuario** (textos y etiquetas de accesibilidad), no por ids internos: si
cambias el aspecto pero la pantalla dice lo mismo, la prueba sigue valiendo.

**Maestro no es de Expo.** Es una herramienta independiente y de código abierto, de la empresa mobile.dev, que sirve
para cualquier app móvil (nativas en Kotlin o Swift, Flutter, React Native…). Expo la **integra**: EAS Workflows tiene
un job `maestro` que arranca un emulador en sus servidores, ejecuta los flujos y graba la pantalla. Esa parte es la
que pide plan de pago. En local, Maestro se instala aparte, con su propio instalador (no es un paquete npm), y no
necesita cuenta de Expo.

| | Quién la hace | Para qué |
|---|---|---|
| Expo, Expo Router, EAS (Build, Submit, Update, Workflows) | Expo | El framework y sus servicios en la nube |
| **Maestro** | mobile.dev (independiente) | Ejecutar los flujos en la app nativa |
| Playwright | Microsoft | La aceptación web |

**Para qué sirve en feel-expo.** Los mismos casos del diseño se comprueban de dos formas:

| | Aceptación web | Maestro |
|---|---|---|
| Dónde corre | Chromium a 412 px, sobre la versión web | La app nativa en Android o iOS |
| Comando | `npm run accept` | `npm run accept:native` (`maestro test .maestro`) |
| Qué detecta | Que cada página hace lo que dice el spec | Además, lo que solo falla en el teléfono: gestos, teclado, permisos, navegación nativa, enlaces profundos |

feel-expo genera los flujos en `.maestro/` (63 para la app de ejemplo `store`). Los casos que Maestro no puede
comprobar igual en Android y en iOS se quedan solo en la aceptación web, y `.maestro/README.md` los lista con el
motivo: las migas, los eventos de analítica, elegir un archivo del teléfono… Los flujos llevan la cabecera
`@generated`: no se editan y se reescriben con `--refresh`.

**Cómo se ejecutan.** Contra el build **`e2e`** (la app de preview conectada a los mocks):
- **En la nube**: `npm run workflow:e2e`, con plan de pago. EAS compila (o reempaqueta el último build con el JS
  nuevo), levanta los mocks en la misma máquina y corre los flujos en un emulador.
- **En local, gratis**:
  1. Instala Maestro.
  2. Compila el build con `eas build --profile e2e --platform android` e instálalo en un emulador
     Android. El emulador necesita Android Studio (o al menos su emulador), aunque el build siga haciéndose en EAS.
  3. Arranca `npm run mocks`.
  4. Ejecuta `npm run accept:native`.

---

## 14. Hacia las tiendas

Este tramo depende de cuentas que tardan días en aprobarse: **ábrelas antes de necesitarlas**.

1. **Cuentas** ([`05-store-accounts.md`](packages/feel-expo/assets/docs/expo/05-store-accounts.md)):
   - Apple Developer, 99 USD al año.
   - Google Play Console, 25 USD una vez.
   - **La primera subida a Google Play es a mano** en Play Console: Google no deja que una herramienta cree la
     primera versión.
2. **Lo que revisarán**: `docs/expo/store-compliance.md` se genera **desde tu diseño**. Dice qué bloquea la
   publicación, por ejemplo:
   - un appId provisional;
   - que la app no permita **borrar la cuenta** si tiene login (Apple y Google lo exigen);
   - los permisos y las respuestas de privacidad.
3. **Build y envío** ([`06-submit.md`](packages/feel-expo/assets/docs/expo/06-submit.md)):
   ```bash
   npm run build:prod -- --platform android
   npm run submit:android       # a la pista interna de Play, en borrador
   npm run build:prod -- --platform ios
   npm run submit:ios           # a TestFlight
   ```
4. **La ficha** ([`07-store-listing.md`](packages/feel-expo/assets/docs/expo/07-store-listing.md)):
   `store.config.json` con EAS Metadata (`npm run metadata:lint`, `metadata:push`).
5. **Observabilidad** ([`11-observability.md`](packages/feel-expo/assets/docs/expo/11-observability.md)): con
   `EXPO_PUBLIC_SENTRY_DSN` en el entorno de EAS, Sentry recibe los errores con source maps y la versión del update.
   Sin DSN está apagado y no molesta.
6. **Push** ([`09-push.md`](packages/feel-expo/assets/docs/expo/09-push.md)): si declaraste `mobile.push`, falta
   tu proyecto de Firebase (`google-services.json` o la variable de archivo `GOOGLE_SERVICES_JSON` de EAS).

---

## 15. Cuando cambia el diseño

Desde el workspace de diseño:

```bash
feel-expo build specs/<app> --refresh          # añade --prune si se borraron páginas
```

**Qué está pasando.** feel-expo reescribe **solo los archivos del generador que nadie tocó**. Lo compara por hash
con `feel-generated.json`; con `--force` reescribiría también los tocados. No toca lo tuyo ni lo del agente.
Después anota en `apps/<app>-expo/EVOLUTION.md` qué pantallas revisar: páginas nuevas, secciones cambiadas, layouts
o tema.

En el proyecto, **`/feel-generate-expo`** entra en **modo evolución**: solo rehace las unidades afectadas y borra
`EVOLUTION.md` al terminar. Si el cambio toca algo nativo (permisos, push o la `version`), toca build nuevo; si no,
basta con un update.

---

## 16. Chuleta

| Momento | Comando |
|---|---|
| Generar | `feel-expo build specs/<app> --app-id com.tuempresa.app` |
| Instalar (y dejar el lockfile listo para EAS) | `npm install && npm install --package-lock-only && npm ci --dry-run` |
| En local | `npm run mocks` · `npm run web` · `npm run check` |
| Login | `eas login --device` · `whoami` |
| Proyecto EAS | `eas init` → `eas-project.json` |
| Build de desarrollo | `npm run build:dev -- --platform android` |
| Trabajar con el teléfono | `npm run mocks` · `npm start` |
| Agentes | `/feel-generate-expo` |
| Puertas | `npm run check && npm run accept && npm run doctor` |
| Testers | `env:set` del entorno preview · `npm run build:preview -- --platform android` |
| Update | `npm run update:preview -- -m "…"` · `npm run update:production -- -m "…"` |
| CI | `npm run workflow:checks` · `npm run workflow:preview` |
| Tiendas | `npm run build:prod` · `npm run submit:android` · `npm run submit:ios` |
| Cambió el diseño | `feel-expo build specs/<app> --refresh` → `/feel-generate-expo` |

### Qué está medido y qué falta probar

| Medido de verdad | Falta probar (pide cuentas, teléfono o plan de pago) |
|---|---|
| Development build y build de preview de Android en un teléfono real | Maestro (`npm run accept:native` en local; en EAS pide plan de pago) |
| `npm run update:preview` llegando al teléfono | Un push real (Firebase) |
| `checks.yml` y `preview.yml` en EAS | Un evento real en Sentry |
| Aceptación web 94/94, `expo-doctor`, `expo prebuild` | iOS (cuenta de Apple), TestFlight y `eas submit` a las tiendas |

Cuando pruebes uno de la derecha, anótalo en la tabla *Estado* de [`PLAN-FEEL-EXPO.md`](PLAN-FEEL-EXPO.md).
