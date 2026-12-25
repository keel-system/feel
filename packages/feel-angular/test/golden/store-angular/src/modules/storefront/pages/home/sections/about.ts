import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ContentSection } from '../../../../../common/sections/content-section';
import { injectAboutSection } from '../home.logic.gen';

/** Section "about" (content) of storefront/home. Its logic is generated in injectAboutSection. */
@Component({
  selector: 'app-storefront-home-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ContentSection],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-content-section [heading]="section.text.title" [content]="section.text.content" />
  `,
})
export class AboutSection {
  protected readonly logic = injectAboutSection();
}
