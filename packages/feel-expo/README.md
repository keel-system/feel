# @feel-system/feel-expo

Generador móvil de feel: convierte un diseño validado (`feel validate --ready`) en `apps/<app>-expo/`, una app
**Expo SDK 58 + React Native 0.88** para Android e iOS que arranca contra mocks, con los servicios de **EAS**
cableados para publicar en las tiendas. Plan y estado: [`PLAN-FEEL-EXPO.md`](../../PLAN-FEEL-EXPO.md).

## Requisitos

- **Node 22.13 o posterior** (lo exige el SDK 58).
- **Los builds nativos se hacen en la nube con EAS Build.** feel-expo no usa Android Studio ni Xcode, y en el
  equipo no hay que instalarlos. En local se ejecutan typecheck, lint, tests, la versión web y
  `expo prebuild`.
- **Cuenta de Expo** (gratuita para empezar) desde el primer build en un móvil. Las cuentas de desarrollador de
  Apple (99 USD/año) y Google Play (25 USD, pago único) solo hacen falta para publicar; la de Apple también para
  instalar un build en un iPhone físico.

## Uso

```bash
feel-expo build specs/<app> --app-id com.empresa.app   # crea apps/<app>-expo/
cd apps/<app>-expo && npm install
npm run mocks          # backend de mocks con estado (otra terminal)
npm run web            # la app en el navegador
npm run check          # typecheck, lint, tests y exportación web
```

`--app-id` es el identificador de la app en las tiendas (iOS `bundleIdentifier`, Android `package`): se guarda en
`feel-stack.json` y **no se puede cambiar después de publicar**. Sin él, el proyecto usa uno provisional
(`dev.feel.<app>`) que sirve para desarrollar.

El proyecto generado lleva en `docs/expo/` una ruta de aprendizaje progresiva, desde los conceptos hasta las
tiendas.

## Qué genera

| Ruta | Dueño | Qué |
|---|---|---|
| `src/app/` | generador | Rutas de Expo Router: una por página, agrupadas por layout, con guarda de acceso |
| `src/modules/<m>/pages/<p>/<p>-screen.tsx` | agente | La pantalla de cada página |
| `src/theme/tokens.ts` | agente | Design system: tokens de `@feel-system/ui` en RGB (claro y oscuro) |
| `src/common/components/`, `src/common/sections/` | agente | Componentes base (NativeWind + cva, variantes literales del tema), su `catalog.json` y un renderizador por tipo de sección |
| `src/common/lib/format.ts`, `section-types.ts`, stores de toasts y confirmaciones | generador | Infraestructura de `common` compartida con feel-react |
| `src/api/`, `src/common/lib/http.ts`, stores | generador | Compartidos con feel-react (`@feel-system/feel-react/shared`) |
| `app.config.ts` | generador | La app nativa por variante (development, preview, production): iconos, splash, privacy manifest de iOS, permisos y cifrado declarado |
| `eas.json`, `eas-project.json` | usuario | Perfiles de EAS Build y Submit (Play: pista interna en borrador) y el proyecto de EAS |
| `assets/images/` | usuario | Iconos (uno por variante, adaptativo y monocromo de Android) y splash claro/oscuro provisionales, con los colores del tema: se cambian por los de Figma |
| `store.config.json` | usuario | Ficha de App Store para EAS Metadata (`npm run metadata:lint`/`push`) |
| `docs/expo/store-compliance.md` | generador | Lo que revisarán Apple y Google en esta app, sacado del diseño (borrado de cuenta, permisos, privacidad…) |
| `docs/expo/` | generador | Guía paso a paso de los servicios de Expo |
