# Registro de corridas de /feel-generate-react

Una corrida es una generación real: `feel-react build` más `/feel-generate-react` con sus agentes, sobre un diseño
de Figma. Se lanza en un sandbox de la nube (`scripts/cloud-runs/cloud-runs.js`), se juzga sin el agente y se
**registra aquí antes de borrar su sandbox o su carpeta**. Así se mide si la herramienta mejora entre ciclos:
**huecos del generador y de la puerta por corrida** (PLAN-FEEL-REACT.md, «Robustez»).

## Formato

Un archivo `<AAAA-MM-DD>-<app>[-<variante>].md`. Empieza con una tabla de dos columnas y **etiquetas fijas**, para
que las corridas se comparen. El resto del documento es libre.

| Etiqueta | Qué va | Ejemplo |
|---|---|---|
| `Diseño` | app, páginas y módulos | `` `offering` (1 módulo, 1 página, 3 drawers) `` |
| `feel-system` | commit de la corrida (`run.json`) | `` `6c99322` `` |
| `Modelo del agente` | el de la corrida | `` `claude-sonnet-5-5` `` |
| `Papel` | `control` si relanza un diseño ya corrido para medir los arreglos; sin la fila, es de medición | `control` |
| `Puertas` | las del juez, sin el agente | `typecheck · lint · feel:check · test · build · accept · design:fidelity OK` |
| `Aceptación` | pasan / fallan | `29 / 0` |
| `Fidelidad` | similitud de página, mínimo por sección y tipografía desviada | `página 0,994; mín. 0,984; tipografía 6/33` |
| `Excepciones` | cuántas, y cuántas de cada clase | `4 (4 puerta)` |
| `TODO(feel) que quedan` | por tipo | `1 custom-action` |
| `Huella` | añadidos / modificados / borrados; generados editados | `12 / 9 / 0; ninguno` |
| `Clasificación` | la cuenta por clase del clasificador | `1 TODO · 0 diseño · 0 generador · 4 puerta · 2 agente` |
| `Huecos` | los F<n> que salieron de esta corrida | `F16, F17` |
| `Tokens` | salida / entrada con caché | `310 k / 41 M` |
| `Sandbox` | tamaño, minutos del agente y pico de memoria | `medium, 74 min, 3,1 GB` |

## Clasificar

Lo hace el agente `feel-run-classifier` (`.claude/agents/`), con contexto limpio y una corrida cada vez. Su rúbrica:

| Clase | Criterio | Cuenta contra |
|---|---|---|
| TODO legítimo | el generador dejó un `TODO(feel)` que el diseño no resuelve, y el agente lo resolvió con el spec | nadie |
| Hueco del diseño | el agente decidió algo que ni el spec ni el frame fijan | el diseño (`/feel-design`, un `CHK-*`) |
| Hueco del generador | el spec lo declara y el generador lo emitió mal (o el agente editó un `@generated`) | el generador |
| Hueco de la puerta | una excepción que existe porque la medida es mala | la puerta |
| Decisión del agente | una elección legítima que el spec y el frame dejan abierta | nadie |

El usuario arbitra los desacuerdos. Un ciclo se cierra con la misma corrida relanzada:
- sin huecos del generador ni de la puerta nuevos;
- con las puertas en verde;
- con la fidelidad dentro de los umbrales del spec.
