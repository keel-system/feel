---
name: feel-sync-contract
description: Pone el diseño (y el front generado) al día con el contrato de un servicio de backend - importa su openapi.yaml (de un archivo, una carpeta o un workspace keel), lo compara con el anterior, remapea con el diseñador las operaciones que cambiaron, cierra las demandas (needs) que ya cubre, valida y, si la app ya está generada, ejecuta el refresh del front. Cubre tres casos - un servicio nuevo, el contrato real que sustituye a uno provisional (feel contract fake) y una versión nueva del backend. Usar cuando llega o cambia el contrato de un servicio.
argument-hint: "<servicio> <origen>"
---

# /feel-sync-contract — sincronizar el diseño con el contrato de un servicio

Tu rol: integrador. Traes el contrato formal de un servicio de backend al workspace y dejas el diseño, y el front
si ya existe, alineados con él. **No escribes contratos a mano**: si una operación no existe, es una conversación
con el equipo de backend, no un YAML inventado.

**El argumento es el servicio, no el módulo.** Un contrato es de un servicio (`contracts/<servicio>/`) y lo pueden
usar varios módulos: si lo actualizaras pensando en uno solo, las páginas de los demás quedarían rotas. Qué
módulos y páginas toca un cambio lo calcula `feel contract add` y lo dices tú en el informe.

## Proceso

1. **Argumentos.** `<servicio>` y `<origen>`; si falta alguno, pregúntalo:
   - un workspace keel → su `docs/<servicio>/openapi.yaml`, que produce `/keel-docs` (y su `INTEGRATION.md`, de
     `/keel-integrate`);
   - un archivo OpenAPI o la carpeta que lo contiene, publicado por el equipo del servicio.

   Sitúate con `feel contract list` y `feel validate <app> --wip`: el caso es **nuevo** (el servicio no está en
   `contracts/`), **provisional → real** (está marcado `(provisional)`) o **versión nueva** (ya había un real).

2. **Importar y comparar.** `feel contract add <servicio> --from <origen> [--app <app>]`. Registra el servicio en
   la app y, si había un contrato anterior, imprime qué fue de cada operación y a quién afecta:

   | Marca | Significa | Qué haces |
   |---|---|---|
   | `=` igual | mismo operationId y forma | nada |
   | `≈` cambiada | mismo operationId; cambian parámetros, cuerpo o respuesta | paso 4 (campos) |
   | `~` movida | misma ruta, otro operationId | paso 3 (remapear) |
   | `✗` sin equivalente | el nuevo no tiene nada parecido | paso 3 (remapear o volver a demanda) |
   | `+` nueva | operación que antes no existía | puede cerrar demandas (paso 3) |

   Guarda esa salida: es la lista de trabajo y la base del informe. De un provisional queda además la copia
   `contracts/<servicio>/provisional.openapi.yaml`, con el `x-feel-need` de cada operación (qué demanda la pidió
   y dónde).

3. **Remapear y cerrar demandas.** `feel validate <app> --wip` lista los `REF-OPERATION`: páginas que citan
   operaciones que ya no existen. Para cada una (y para cada `needs` con `service: <servicio>`, o sin servicio, que
   el contrato ya cubra):
   - propón la operación que la sustituye, con su método, ruta, cuerpo y respuesta: la movida (`~`), o la que
     cubra su propósito por método, recurso y campos (el `x-feel-need` de la copia lo dice para un provisional);
   - confírmala con `AskUserQuestion`, con la opción «ninguna la cubre»: entonces la sección (o acción) vuelve a
     `needs`, con la descripción de lo que pedía, y se le pide al backend;
   - reescribe `operation` y `params` (los nombres de los parámetros de ruta del nuevo contrato).
   Agrupa las preguntas por página para no preguntar de una en una lo que es evidente.

4. **Campos.** Para cada operación cambiada (`≈`) o remapeada, ajusta `fields` y `columns` a los nombres reales
   del cuerpo y la respuesta (léelos del `openapi.yaml` y, si existe, del `INTEGRATION.md`). `feel validate --wip`
   señala con `CHK-FORM-FIELD` los formularios que no casan. Lo que cambie de significado (un campo que
   desaparece de una tabla, otro obligatorio nuevo en un formulario) se pregunta al diseñador antes de aplicarlo.

5. **Validar y cerrar el diseño.**
   - `feel validate <app> --ready` sin `REF-OPERATION` ni `CHK-FORM-FIELD` (el aviso `CHK-CONTRACT-PROVISIONAL`
     desaparece si el servicio era provisional).
   - Borra `contracts/<servicio>/provisional.openapi.yaml` si existe: ya no hace falta para remapear.
   - `feel needs <app>`: actualiza `API-NEEDS.md` (o lo retira si ya no queda nada pendiente).

6. **El front, si la app ya está generada** (existe `apps/<app>-react/`; o el directorio del generador que use):
   ```bash
   feel-react build specs/<app> --refresh
   ```
   Reescribe la capa de API, los tipos, los mocks y la aceptación con el contrato nuevo, y anota en
   `apps/<app>-react/EVOLUTION.md` (sección *Contracts* y páginas cambiadas) qué vistas revisar. Si el refresh
   informa de conflictos (archivos generados editados a mano), inclúyelos en el informe; no uses `--force`.

## Informe

Termina con:
- el caso (nuevo, provisional → real, versión nueva) y las versiones;
- la tabla de operaciones (marca, de dónde a dónde, páginas);
- **módulos y páginas afectados**, y qué se cambió en cada página del spec;
- las demandas que se cerraron y las que siguen abiertas (`API-NEEDS.md`);
- el resultado de `feel validate --ready` y del refresh;
- **el siguiente paso**, literal, si la app está generada: el agente que ajusta las vistas vive en el proyecto, no
  aquí:
  ```
  cd apps/<app>-react  →  abre allí el agente y ejecuta /feel-generate-react
  ```
  Entrará en modo evolución y solo rehará los módulos afectados. Recuerda que el front sigue contra mocks:
  conectarlo al backend real es `VITE_API_MOCKS=false` y `VITE_API_BASE_URL` en su `.env`.
