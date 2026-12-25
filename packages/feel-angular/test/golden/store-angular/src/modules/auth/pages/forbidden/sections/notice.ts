import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Button } from '../../../../../common/components/button/button';
import { ContentSection } from '../../../../../common/sections/content-section';
import { injectNoticeSection } from '../forbidden.logic.gen';

/** Section "notice" (content) of auth/forbidden. Its logic is generated in injectNoticeSection. */
@Component({
  selector: 'app-auth-forbidden-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ContentSection],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-content-section [content]="section.text.content">
      <ng-template #actions>
        <button appButton variant="primary" (click)="section.actions.signOut.run()">
          {{ section.actions.signOut.label }}
        </button>
      </ng-template>
    </app-content-section>
  `,
})
export class NoticeSection {
  protected readonly logic = injectNoticeSection();
}
