# feel-system

**Diseña una aplicación web una vez. Genérala en React o Angular.**

feel es el gemelo frontend de [keel](../keel-system): la aplicación se diseña sin framework, en un DSL YAML que
se valida con exit code, a partir del diseño de Figma y de los contratos `openapi.yaml` de sus backends. Un
generador por framework la convierte después en un proyecto que arranca, y un agente completa la interfaz con
la librería de componentes `@feel-system/ui`.

```
Figma ──┐
        ├─► ① Diseñar  specs/<app>/*.feel.yaml   (/feel-design · feel validate --ready)
keel ───┘     contracts/<servicio>/openapi.yaml
                │
                ▼
            ② Generar   feel-react build specs/<app>   → apps/<app>-react/   (determinista)
                │
                ▼
            ③ Completar /feel-generate-react            (agente + @feel-system/ui + Figma)
```

## Paquetes

| Paquete | CLI | Estado | Qué hace |
|---|---|---|---|
| [`@feel-system/feel-core`](packages/feel-core/README.md) | `feel` | 0.1.0 | Siembra workspaces, crea y valida diseños, importa contratos. Define el DSL. |
| [`@feel-system/ui`](packages/feel-ui/README.md) | — | 0.1.0 | Librería de componentes CSS (fork-snapshot de daisyUI 5.8.1, ver [UPSTREAM.md](UPSTREAM.md)): CSS plano o plugin de Tailwind v4. |
| [`@feel-system/feel-react`](packages/feel-react/README.md) | `feel-react` | 0.1.0 (en construcción, [plan](PLAN-FEEL-REACT.md)) | Generador React. |
| `@feel-system/feel-angular` | `feel-angular` | pendiente | Generador Angular. |

Además: `apps/playground` (banco de trabajo de `@feel-system/ui`, Vite + Tailwind v4) y `examples/plain-html`
(uso de la librería sin Tailwind).

## Desarrollo

Node ≥ 20.12 y npm.

```bash
npm install
npm test                       # tests de todos los paquetes (node --test)
npm run build                  # compila @feel-system/ui
npm run dev                    # compila @feel-system/ui y abre el playground
npm link -w packages/feel-core # `feel` local
```

En Git Bash sobre Windows, exporta `MSYS_NO_PATHCONV=1` para que argumentos como `--route /` no se conviertan
en rutas de Windows.

## @feel-system/ui y Tailwind

| Momento | Rol de Tailwind | ¿Obligatorio? |
|---|---|---|
| Autoría de componentes | `@apply` y escala dentro de `packages/feel-ui/src/components/*.css` | Sí (dev) |
| Build de la librería | Compila el CSS fuente a CSS plano + plugin | Sí (dev) |
| App con Tailwind v4 | `@plugin "@feel-system/ui"` → solo las clases usadas, utilidades y variantes | Opcional |
| App sin Tailwind | `<link href="feel.css">` | No |

Para customizar: primero los tokens del tema (`packages/feel-ui/src/themes/feel-light.css`, `feel-dark.css`);
después el CSS de un componente, marcando el cambio con `/* feel: … */`; los componentes nuevos, como archivos
nuevos en `src/components/` registrados en `UPSTREAM.md`.
