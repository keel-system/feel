import { ChangeDetectionStrategy, Component } from '@angular/core';
import { OFFLINE_TEXT } from '../../lib/errors.gen';
import { injectOnline } from '../../lib/online';

/** The notice while there is no connection (errors.offline: banner): in the notifications region of the layout. */
@Component({
  selector: 'app-offline-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (!online()) {
      <div role="alert" class="alert alert-warning sticky top-0 z-40 justify-center rounded-none">{{ text }}</div>
    }
  `,
})
export class OfflineBanner {
  protected readonly online = injectOnline();
  protected readonly text = OFFLINE_TEXT;
}
