---
name: harden-feel-react
description: Robustecer el generador feel-react (y el núcleo neutral de feel-core) con el ciclo sondear → medir → clasificar → arreglar → controlar. Úsala cuando el usuario pida robustecer o endurecer feel-react, añadir o correr una sonda, lanzar las redes en la nube, lanzar una corrida de /feel-generate-react sobre un diseño real, clasificarla o arreglar un hueco F<n>.
---

# Robustecer feel-react

El ciclo (plan y estado en `PLAN-FEEL-REACT.md`, «Robustez»; la nube en `CORRIDAS-EN-LA-NUBE.md`):

```
1. elegir      npm run coverage -w @feel-system/feel-react → el rasgo o el TODO(feel) SIN SONDA, o el diseño real del ciclo
2. sondear     una sonda en fixtures/workspace (fixtures/probes/make-*.mjs, con la CLI) o el diseño real
3. redes       npm run nets -- run --group all --max-parallel 8        (sin tokens, ~6 min)
4. corrida     la genera el usuario en local (con el MCP de Figma); en sandboxes, solo las del plan de Astro (ver «Corridas»)
5. clasificar  agente feel-run-classifier, contexto limpio, sobre la carpeta de la corrida
6. registrar   docs/corridas/<fecha>-<app>.md + F<n> en PLAN-FEEL-REACT.md
7. arreglar    UNO A UNO desde main: references/fix-loop.md
8. control     relanzar la MISMA corrida o red; se cierra sin F nuevos
```

## Tres reglas

1. **Lo que gasta la cuota es la corrida, no la red.**
   - Las redes (sondas, store, expo-check, suites) solo cuestan cómputo: lánzalas sin pedir permiso.
   - Una corrida de agente consume el límite de uso del usuario: pide su visto bueno cada vez.
   - Antes de lanzar, `--setup-only` comprueba el montaje sin gastar cuota.
2. **Los arreglos son secuenciales desde main.**
   - Un arreglo puede tocar feel-core, feel-react y feel-expo; se hace en serie, nunca con subagentes que editen paquetes.
   - Lo que se paraleliza es su verificación: las redes.
3. **El juez de una corrida no es su informe.** Se juzga con:
   - `scorecard.md`: las puertas repetidas sin el agente, las excepciones, los TODOs y la huella;
   - el clasificador.

   El agente presenta defectos de la herramienta como excepciones o decisiones propias. Cuatro de las de `offering` (I16) eran huecos de la puerta.

## Sondas

- **Viven en el repo:** `packages/feel-react/fixtures/workspace/specs/<sonda>/`, con sus contratos en `contracts/`.
- **Se montan con la CLI**, con un script reproducible `fixtures/probes/make-<sonda>.mjs <carpeta temporal>`, y después se copian `specs/` y `contracts/`.
  - Cada sonda tiene que pasar `feel validate <sonda> --ready`.
  - Sin golden completo. `test/probes.test.js` fija su inventario de `TODO(feel)` y lo emitido que la hace compilar.
- **Caso de aceptación que depende de un TODO a propósito:** va en `test/probes.accept-known.json`. `react-check` falla si aparece otro, o si uno de la lista ya pasa.
- **Invariante:** las vistas sembradas de una sonda pasan typecheck, lint, `feel:check` y la aceptación tal cual. Si no, es un hueco del generador.

## Corridas

**Las corridas de agente en la nube, solo las del plan de Astro.** El 2026-12-17 el usuario las descartó (sin MCP de Figma salían menos fieles y gastaban cuota); el 2026-12-26 aprobó `PLAN-FEEL-ASTRO.md`, que las recupera con el login de Figma asistido (N2) y un tope de **8** corridas en total. Fuera de ese plan, se pregunta antes. Una corrida en local, con el MCP de Figma, sigue valiendo: después se clasifica su proyecto con `feel-run-classifier` y se registra en `docs/corridas/`.

```bash
node scripts/cloud-runs/cloud-runs.js launch --workspace <ws> --app <app> [--generator react|angular|astro] --figma
node scripts/cloud-runs/cloud-runs.js authorize <corrida>  # el usuario abre la URL y autoriza; sin él no se sigue
node scripts/cloud-runs/cloud-runs.js start <corrida>      # aquí empieza el gasto; sigue con watch
node scripts/cloud-runs/cloud-runs.js status <corrida>
node scripts/cloud-runs/cloud-runs.js remove <corrida>     # si algo quedó vivo
```

**En local** (lo que pidió el usuario para P5 de `PLAN-ROBUSTEZ-SPA.md`; cuentan para el mismo tope), con su conexión de Figma y sin
autorizar nada. De una en una (puertos 4317 y 4318), y sin tocar los generadores mientras dure:

```bash
node scripts/cloud-runs/local-run.js launch --workspace <ws> --app <app> --generator react|angular
node scripts/cloud-runs/local-run.js status <corrida>
node scripts/cloud-runs/local-run.js judge <corrida>       # las puertas, repetidas sin el agente
```

En la nube:

- `watch` (lo hace `start` sin `--detach`) va por pasos:
  1. espera al agente;
  2. lanza `judge-run.sh` (las puertas finales sin el agente);
  3. trae el proyecto y escribe `scorecard.json` y `scorecard.md`;
  4. cierra la sesión de Figma y **borra** el sandbox (sin `--figma`, solo lo detiene).
- Si se agota la cuota, se para y conserva el sandbox, con su sesión de Figma abierta: no se relanza a mano, y `remove` la cierra.
- **Figma:** con `--figma`, el agente tiene el MCP oficial, autorizado por el usuario una vez por sandbox. Avísale solo cuando `launch` haya dejado la corrida en `awaiting-figma`. Paso a paso y límites: `CORRIDAS-EN-LA-NUBE.md`, «Corridas del agente con Figma». `feel-<generador> figma export` sigue entrando por el secreto `api-figma-com`.
- **Registro:** `docs/corridas/README.md` (etiquetas fijas), sobre la carpeta traída.

## Lo que NO se hace

- Lanzar una corrida sin visto bueno, o sobre un diseño que no pasa `--ready`.
- Arreglar en paralelo, o con subagentes que editen paquetes.
- Dar por buena una corrida por su informe, o relajar un umbral porque el agente lo excusa.
- Editar la app generada para arreglar un hueco: el arreglo va al generador, y el usuario regenera.
- Dejar sandboxes vivos: `sbx --cloud ls` sin `feel-*` al terminar, salvo una corrida aún sin registrar.
