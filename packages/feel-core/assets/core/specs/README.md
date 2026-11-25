# specs/ — el diseño de cada app

Una carpeta por app, creada con `feel new <app>`. Es la **fuente de verdad**: el código se genera desde aquí.

```
specs/<app>/
  app.feel.yaml                                   # manifiesto: identidad, contratos, tema, enrutado
  layouts/<layout>.layout.feel.yaml               # layouts de la app
  modules/<módulo>/module.feel.yaml               # módulo: ruta base, acceso, navegación
  modules/<módulo>/layouts/*.layout.feel.yaml     # layouts propios del módulo
  modules/<módulo>/pages/<página>.page.feel.yaml  # una página por archivo
  modules/<módulo>/pages/<página>.png             # su captura de referencia (opcional)
  fragments/<fragmento>.fragment.feel.yaml        # campos o secciones que varias páginas usan con `use:`
  API-NEEDS.md                                    # derivado de `feel needs`: datos sin contrato todavía
```
