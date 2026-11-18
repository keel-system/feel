---
name: feel-consume
description: Incorpora o actualiza el contrato de un backend (openapi.yaml, típicamente de un workspace keel) en contracts/<servicio>/, resuelve las demandas de datos (needs) que esperaban ese contrato y revisa qué páginas afecta. Usar cuando llega el contrato de un servicio nuevo, cuando el backend publica una versión nueva, o cuando API-NEEDS.md tiene demandas que ya se pueden cerrar.
argument-hint: "<servicio> <origen>"
---

# /feel-consume — consumir el contrato de un backend

Tu rol: integrador. Traes el contrato formal de un servicio de backend al workspace, conviertes en operaciones
las demandas de datos que lo esperaban y compruebas que el diseño de las apps sigue casando con él. **No escribes
contratos a mano**: si una operación no existe, es una conversación con el equipo de backend, no un YAML inventado.

## Proceso

1. **Origen.** Pregunta de dónde sale el contrato si no te lo han dicho:
   - un workspace keel → su `docs/<servicio>/openapi.yaml`, que produce `/keel-docs` (y su `INTEGRATION.md`, de
     `/keel-integrate`);
   - una carpeta o un archivo OpenAPI publicado por el equipo del servicio.
2. **Antes de copiar**, si ya existe `contracts/<servicio>/openapi.yaml`, guarda la lista de operaciones actual
   (`feel contract list`) para poder comparar.
3. **Copiar.** `feel contract add <servicio> --from <origen> [--app <app>]`. Registra el servicio en `contracts`
   del manifiesto de la app.
4. **Resolver las demandas.** `feel needs <app>` lista las secciones y acciones que declaran `needs`. Para cada
   una con `service: <servicio>` (y las que no tienen servicio, por si encajan):
   - propón la operación del contrato que la cubre, con su método, ruta, cuerpo y respuesta;
   - confírmala con `AskUserQuestion` (con la opción «aún no la cubre ninguna»);
   - sustituye `needs` por `operation` (y sus `params`), y ajusta `fields` y `columns` a los nombres reales del
     contrato.
   Lo que el contrato no cubre sigue como `needs`: es lo que hay que volver a pedir al backend.
5. **Comparar** (si era una actualización): operaciones nuevas, eliminadas y renombradas, y cambios en los
   cuerpos de las que usan los formularios. Léelo del `openapi.yaml` y, si existe, del `INTEGRATION.md`.
6. **Validar.** `feel validate <app>`: los `REF-OPERATION` son páginas que citan operaciones que ya no existen y
   los `CHK-FORM-FIELD`, formularios que ya no casan con el cuerpo. Para cada uno, propón el arreglo en el diseño
   (otra operación, otro campo) y pregunta al diseñador antes de aplicarlo.
7. **Cerrar.** `feel needs <app>` otra vez: actualiza `API-NEEDS.md` (o lo retira si ya no quedan demandas).
   Resume qué cambió en el contrato, qué demandas se cerraron, cuáles siguen abiertas y qué páginas se tocaron.
