import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonLink } from '../../../../../common/components/button/button';
import { ContentSection } from '../../../../../common/sections/content-section';
import { injectMainSection } from '../server-error.logic.gen';

/** Section "main" (content) of storefront/server-error. Its logic is generated in injectMainSection. */
@Component({
  selector: 'app-storefront-server-error-main',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonLink, ContentSection, RouterLink],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-content-section [content]="section.text.content">
      <ng-template #actions>
        <a appButton variant="primary" [routerLink]="section.actions.goHome.link">
          {{ section.actions.goHome.label }}
        </a>
      </ng-template>
    </app-content-section>
  `,
})
export class MainSection {
  protected readonly logic = injectMainSection();
}
