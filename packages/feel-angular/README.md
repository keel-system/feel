# @feel-system/feel-angular

CLI `feel-angular`: genera `apps/<app>-angular/` desde un diseño feel validado (`feel validate --ready`). El proyecto es una
SPA que arranca: Angular 22 (standalone, signals, zoneless), Angular Router, TanStack Query, NgRx SignalStore, Signal Forms +
Zod y `@feel-system/ui` sobre Tailwind CSS 4. Es **equivalente a la de feel-react**: mismo diseño, mismas rutas, mismos textos,
misma aceptación y mismas pantallas. Plan, estado y decisiones: [`PLAN-FEEL-ANGULAR.md`](../../PLAN-FEEL-ANGULAR.md).

```bash
feel-angular plan specs/<app> --open         # no genera: enseña en el visor cómo quedará el proyecto
feel-angular check specs/<app>               # no escribe: ¿es generable? ¿qué cambiaría?
feel-angular build specs/<app> --ui vendor   # desde el workspace (vendor: mientras @feel-system/ui no esté en npm)
feel-angular build specs/<app> --refresh [--prune]
cd apps/<app>-angular && npm install && npm run dev      # http://localhost:4200, contra mocks
```

Las opciones son las de [feel-react](../feel-react/README.md): los comandos son los mismos (`feel-core`, `gen/code/commands.js`).

## Qué cambia respecto a feel-react

| | feel-react | feel-angular |
|---|---|---|
| Lógica de una sección | `use-<página>.gen.ts`, `use<Sección>Section()` | `<página>.logic.gen.ts`, `inject<Sección>Section()`: `view` (signal) y `load` |
| Vista | `<página>-page.tsx` | `<página>-page.ts` + `.html`, y `sections/<sección>.ts` |
| Rutas | TanStack Router | `app.routes.gen.ts`: `loadComponent`, guardas funcionales y resolvers que precargan |
| Sesión y 401 | `http.ts` | `session.interceptor.ts` |
| Formularios | React Hook Form + Zod | Signal Forms + Zod |
| Estado de cliente | Zustand | NgRx SignalStore |
| Mocks y entorno | variables `VITE_*` | `src/environments/` |

Lo demás es común y vive en `@feel-system/feel-core/gen/code`: lo que decide la lógica del diseño se escribe una vez, y cada
generador pone su dialecto (aquí, `src/scaffold/logic.js`).

## Estructura

```
src/cli.js · src/lib/        entry, versiones exactas (stack-catalog.js), evolución, plan y origen de @feel-system/ui
src/scaffold/                un renderizador por artefacto; render.js es el único mapa de rutas y nombres
assets/src/common/           componentes, secciones y librerías que se siembran tal cual
assets/{agents,skills,docs}/ payload del agente (/feel-generate-angular); assets/project/feel-check.js, sus reglas
scripts/                     angular-check, parity-check (lo compartido, en ../feel-react/scripts/lib) y dump-store
test/                        node --test; test/golden/store-angular/ es lo que se emite para la fixture de feel-react
```

## Desarrollo

```bash
npm test -w @feel-system/feel-angular                    # sin red, ~30 s
UPDATE_GOLDEN=1 npm test -w @feel-system/feel-angular    # regenera el golden: revisa su diff como código
npm run angular-check -w @feel-system/feel-angular       # con red: genera, instala, puertas, bundle, aceptación y capturas
npm run parity-check -w @feel-system/feel-angular -- --app store,forms-edge
```

`parity-check` genera la misma app con los dos generadores, pasa la aceptación del spec en las dos y compara cada página y cada
modal a 1280, 768 y 390 px: píxeles (hasta un 0,2 %), la caja de cada sección (hasta 2 px) y el árbol de accesibilidad (igual).
Con `--sabotage` cambia una variante y tiene que fallar. `--angular-modules` y `--react-modules` enlazan instalaciones ya
hechas; `--shards` reparte la aceptación, que tiene un servidor de mocks con estado por parte.
