# contracts/ — contratos de los backends que consumen las apps

Aquí vive el contrato de cada **servicio de backend** del que una app lee o en el que escribe: un directorio
por servicio, con su `openapi.yaml` y, si existe, su `INTEGRATION.md`.

```
contracts/
  catalog/openapi.yaml        # del workspace keel de catalog: docs/catalog/openapi.yaml (/keel-docs)
  catalog/INTEGRATION.md
  identity/openapi.yaml
```

Se copian con:

```bash
feel contract add catalog --from ../mi-workspace-keel        # busca docs/catalog/openapi.yaml
feel contract add identity --from ./descargas/identity.yaml  # o un archivo OpenAPI cualquiera
```

## Por qué se copian aquí

- **Las páginas los referencian** como `<servicio>.<operationId>` (`catalog.createProduct`), y `feel validate`
  comprueba que cada operación exista y que los campos de cada formulario casen con el cuerpo que espera.
- **Quedan versionados en git**: se puede auditar a qué contrato exacto está acoplado cada diseño.
- **Habilitan el modo diff**: cuando el backend publica una versión nueva, se vuelve a ejecutar
  `feel contract add` y `feel validate` señala las páginas que referencian operaciones que ya no existen.

## Cuando el contrato aún no existe

No hace falta tener todos los contratos para empezar: `/feel-design` los pide cuando una pantalla los necesita.
Si el endpoint todavía no existe, la sección declara su demanda con `needs` y `feel needs` las reúne en
`specs/<app>/API-NEEDS.md`, que es lo que se entrega al equipo de backend. Cuando el contrato llega,
`feel contract add` + `/feel-sync-contract` convierten cada demanda en su `operation`.

## Qué NO va aquí

- **Credenciales, URLs de entorno o tokens.** La URL base de cada entorno se decide al generar, no en el diseño.
- **Contratos escritos a mano para «ir tirando».** Si el backend aún no existe, diséñalo primero en keel (o pide
  al equipo de backend su `openapi.yaml`): un contrato inventado en el frontend es un contrato que nadie cumple.
