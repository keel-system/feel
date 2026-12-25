# Redes en la nube (Docker Sandboxes)

Este documento explica cómo correr en paralelo las redes de feel-system, cada una en un sandbox de la nube, y qué
pasa en cada paso. Por redes se entienden las suites de cada paquete, un `react-check` por cada app de la fixture
(`store` y las sondas) y `expo-check`. En local van en serie, y la tanda completa pasa de una hora. En la nube tardan
lo que tarde la más lenta, y además se miden en Linux.

Las redes no gastan tokens, solo cómputo. Es la pieza R3 del ciclo de robustez (`PLAN-FEEL-REACT.md`, «Robustez»). La
herramienta es un port reducido de la de keel-system (`keel-system/CORRIDAS-EN-LA-NUBE.md`). Comparte con ella la
cuenta, el login y la política de red. Sus sandboxes se llaman `feel-net-*` y nunca toca los de keel.

## Preparación (una vez)

La de keel-system ya vale para feel-system:
- `sbx login` hecho;
- política de red `balanced` ampliada.

La política permite ya lo que piden estas redes:
- npm y nodejs.org;
- Debian, para las librerías de Chromium;
- `cdn.playwright.dev` y `playwright.azureedge.net`, para el navegador;
- `api.expo.dev`, `exp.host` y `reactnative.directory`, que `expo-doctor` consulta en `expo-check` (añadidos el 2026-12-17).

Si una descarga falla dentro de un sandbox, `sbx policy log` dice qué dominio se bloqueó.

## Uso

```bash
npm run nets -- list                          # el catálogo: sale de los package.json y de las apps de la fixture
npm run nets -- run --group all --max-parallel 8
npm run nets -- run --group react             # solo los react-check (store y cada sonda)
npm run nets -- run --group angular,parity    # angular-check y la comparación React ↔ Angular, por app
npm run nets -- run --nets "feel-react:react-check --app forms-edge;feel-core:test"
npm run nets -- status <lote>                 # en cualquier momento
npm run nets -- watch <lote>                  # si se lanzó con --detach
npm run nets -- remove <lote>                 # si algo quedó vivo
```

| Grupo | Redes | Tamaño |
|---|---|---|
| `unit` | `test` de feel-core, feel-react, feel-angular y feel-expo | medium |
| `react` | `react-check --app <app>`, una por app de `packages/feel-react/fixtures/workspace/specs` | medium |
| `angular` | `angular-check --app <app>`, una por cada una de esas apps | medium |
| `parity` | `parity-check --app <app>`: la misma app en React y en Angular, comparadas | medium |
| `expo` | `expo-check` | large |

## Qué ocurre

**En tu equipo (`nets.js run`):**
1. Se niega si ya hay una tanda `feel-net-*` viva. Con `--replace`, la para y borra sus sandboxes.
2. Empaqueta el **árbol de trabajo** tal como está, también lo no commiteado, en `feel-system.tgz`. Así una red mide un arreglo en curso.
3. Crea un sandbox por red, como mucho `--max-parallel` a la vez, y sube el árbol, `provision-sandbox.sh` y `run-net.sh`.
4. `watch` consulta cada `--every` minutos. Trae cada red que termina y **borra su sandbox**. Después lanza las encoladas.

**Dentro de cada sandbox:**
1. `provision-sandbox.sh` instala Node 24 y las dependencias de sistema de Chromium, con la versión de Playwright del catálogo de feel-react.
2. `run-net.sh` hace `npm ci` y lanza la red en segundo plano, con `TMPDIR` en disco: `/tmp` es un tmpfs.

Un **lote** es una carpeta `D:/feel-eval/cloud-nets/<AAAAMMDD-HHMM>/`, o `~/feel-eval/cloud-nets` si no existe `D:`. Guarda `nets-batch.json` y, por red:
- `net.log`;
- `net.exit`;
- `resources.log` (memoria y carga cada minuto);
- `setup.log` y `provision.log`.

## Lo que mide y lo que no

- Cada red es la misma orden que en local (`npm run react-check -w @feel-system/feel-react -- --app store`). Un verde en la nube es un verde de esa orden en Linux.
- `npm test` en Windows sigue siendo la referencia de lo que depende del sistema (rutas, CRLF).
- Sin plantilla: cada sandbox instala Node y las librerías de Chromium al crearse (en torno a un minuto). La plantilla de keel lleva toolchains que aquí sobran.
