import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { DetailSection } from '../../../../../common/sections/detail-section';
import { injectPreviewDetailSection } from '../product-list.logic.gen';

/** Section "preview-detail" (detail) of catalog/product-list. Its logic is generated in injectPreviewDetailSection. */
@Component({
  selector: 'app-catalog-product-list-preview-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, DetailSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-detail-section [fields]="section.fields" [record]="section.record" />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class PreviewDetailSection {
  protected readonly logic = injectPreviewDetailSection();
}
