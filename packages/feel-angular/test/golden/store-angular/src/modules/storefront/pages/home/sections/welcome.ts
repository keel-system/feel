import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonLink } from '../../../../../common/components/button/button';
import { HeroSection } from '../../../../../common/sections/hero-section';
import { injectWelcomeSection } from '../home.logic.gen';

/** Section "welcome" (hero) of storefront/home. Its logic is generated in injectWelcomeSection. */
@Component({
  selector: 'app-storefront-home-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonLink, HeroSection, RouterLink],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-hero-section [content]="section.text.content">
      <ng-template #actions>
        <a appButton variant="primary" [routerLink]="section.actions.goProductList.link">
          {{ section.actions.goProductList.label }}
        </a>
      </ng-template>
    </app-hero-section>
  `,
})
export class WelcomeSection {
  protected readonly logic = injectWelcomeSection();
}
