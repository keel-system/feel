import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Section "viewer" of catalog/product-detail (custom): the generator cannot derive it from the spec.
 *
 * Visor 3D del producto que gira con el ratón.
 *
 * Cargar el modelo de forma perezosa; sin modelo, la imagen.
 */
@Component({
  selector: 'app-catalog-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <!-- TODO(feel): build it from common components and variants (src/common/components/catalog.json). -->
  `,
})
export class Viewer {}
