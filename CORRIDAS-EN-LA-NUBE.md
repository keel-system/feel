# Redes y corridas en la nube (Docker Sandboxes)

Las corridas del agente, que sí gastan cuota, están al final: [Corridas del agente con Figma](#corridas-del-agente-con-figma).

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
| `parity` | `parity-check --app <app>`: la misma app en React y en Angular, y en React y en Astro, comparadas | medium |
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

## Corridas del agente con Figma

Una corrida ejecuta `/feel-generate-<generador>` con el MCP oficial de Figma dentro de un sandbox. Gasta la cuota de la
suscripción. Cuáles están permitidas lo dice la skill `harden-feel-react`, en «Corridas».

`claude -p` no puede abrir un navegador, así que la autorización se hace antes de lanzar el agente:

```bash
node scripts/cloud-runs/cloud-runs.js launch --workspace <ws> --app <app> --generator <generador> --figma
node scripts/cloud-runs/cloud-runs.js authorize <corrida>   # enseña la URL; la abre el usuario
node scripts/cloud-runs/cloud-runs.js start <corrida>       # lanza el agente y se queda en watch
```

| Paso | Qué hace | Estado al acabar |
|---|---|---|
| `launch --figma` | Crea el sandbox con la red abierta a Figma, la comprueba, prepara el proyecto y registra el MCP. Sin agente. | `awaiting-figma` |
| `authorize` | Enseña la URL de Figma, recoge la vuelta, la canjea y comprueba que el MCP conecta. Se puede repetir. | `figma-ready` |
| `start` | Vuelve a comprobar el MCP y lanza el agente. | `running` |
| `watch` (lo hace `start`) | Espera, juzga sin el agente, trae y mide. Después cierra la sesión de Figma y borra el sandbox. | `done` |

**La autorización:**
- El usuario abre la URL en el navegador del **mismo equipo** en el que corre `authorize`. Tiene 10 minutos (`--minutes`).
- Figma devuelve el navegador a `http://localhost:43117/callback`. El script escucha ahí y entrega la respuesta al sandbox en unos 4 segundos.
- Si el puerto está ocupado, hay que lanzar `authorize` en una terminal y pegar la dirección a la que vuelva el navegador.
- Las autorizaciones van de una en una: todas usan el mismo puerto.

**La red:**
- La política de la cuenta no cambia. Los dominios de Figma (`mcp.figma.com`, `www.figma.com` y `api.figma.com`) se abren solo en ese sandbox, con `--allow-network` al crearlo. Esta cuenta no admite añadirlos después: `policy allow --sandbox` se niega.
- `launch` pasa también todos los dominios de la cuenta y comprueba que no falta ninguno. Si falta, se detiene antes de preparar nada.

**La sesión de Figma:**
- Vive en `~/.claude/.credentials.json` del sandbox, y el agente puede leerla. No se guarda en plantillas ni se copia entre sandboxes.
- Lo que se trae es una lista cerrada de archivos, sin `~/.claude`. Antes de empaquetar, `redact-results.py` tapa los tokens que el agente haya copiado.
- `watch` y `remove` la revocan con `claude mcp logout`. Si no pueden confirmarlo, avisan: entonces se quita el acceso en los ajustes de la cuenta de Figma.
- La pasarela MCP de Docker (una autorización para todos los sandboxes) no sirve con Figma: probada el 2026-12-27, no conecta. Lo probable es que Figma solo admita clientes de su lista, y Claude Code está en ella.
- Si se agota la cuota, el sandbox se conserva detenido con la sesión abierta, para poder reanudar. `remove` la cierra.

**El tiempo:** el TTL (`--ttl`, 8 h) corre también mientras se espera la autorización. `sbx --cloud ttl +2h <sandbox>` lo alarga, hasta 24 h desde la creación.
