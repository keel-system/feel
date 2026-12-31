# Upstream: daisyUI

`packages/feel-ui` es un **fork-snapshot** de daisyUI (licencia MIT, se conserva `packages/feel-ui/LICENSE`).

| Campo | Valor |
|---|---|
| Repositorio | https://github.com/saadeghi/daisyui |
| Carpeta de origen | `packages/daisyui` |
| Tag | `v5.8.1` |
| Commit | `4a85ed1c423a1d97162903307bc51fe5f7392aa1` |
| Fecha del snapshot | 2026-11-17 |

## Cambios respecto a upstream

Build con Node en lugar de Bun:
- `build.js`: import de `package.json` con `with { type: "json" }`; salida `daisyui.css` → `feel.css`; log de consola.
- `functions/generateThemesObject.js`: `import()` vía `pathToFileURL` (Node en Windows).
- `functions/report.js`: reportes en `packages/feel-ui/logs` y nombre `feel.css`.
- `functions/minify.js`, `functions/pluginOptionsHandler.js`: banner `feel-system/ui` (mantiene atribución a daisyUI).
- `index.js`: versión del plugin.
- `package.json`: renombrado a `@feel-system/ui`, scripts con Node, exports `./feel.css` y `./themes.css`.
- Eliminados: `functions/*.test.js`, `functions/testUtils.js`, `functions/bundle.js` (dependen de Bun), `AGENTS.md`.

Añadidos propios:
- `src/themes/feel-light.css`, `src/themes/feel-dark.css` (registrados en `functions/themeOrder.js`).

Cambios de estilo:
- Lo deshabilitado, al 50 % (upstream: entre el 10 % y el 40 %, con contrastes de hasta 1,4): `button` (con los iconos que son un archivo), `input`,
  `textarea`, `select`, `otp`, `fileinput`, `checkbox`, `radio`, `range`, `toggle`, `menu`, `dock` y `tab`. No cambian el calendario ni los
  textos de ejemplo de los campos.

Las ediciones dentro de archivos de upstream se marcan con el comentario `feel:` cuando es posible.

## Cómo sincronizar una nueva versión de upstream

1. Descargar el nuevo tag en una carpeta temporal.
2. Comparar `packages/daisyui/src` del tag anterior con el nuevo (`git diff --no-index viejo/src nuevo/src`) para ver qué cambió en upstream.
3. Aplicar ese diff sobre `packages/feel-ui/src`, resolviendo conflictos con nuestros cambios (`feel:`).
4. Repetir para `functions/` y `build.js`.
5. `npm run build` y revisar el playground.
6. Actualizar la tabla de este archivo.
