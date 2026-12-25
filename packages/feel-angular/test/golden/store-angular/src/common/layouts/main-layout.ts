import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LocaleSelect } from '../components/locale-select/locale-select';
import { OfflineBanner } from '../components/offline-banner/offline-banner';
import { injectSignOut } from '../lib/sign-out';
import { messages } from '../messages';
import { APP_TITLE, injectNavigation } from '../navigation.gen';
import { SessionStore } from '../stores/session.store';

/**
 * Layout "main".
 * Design: https://www.figma.com/design/fixture/store?node-id=1-1
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
@Component({
  selector: 'app-main-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocaleSelect, OfflineBanner, RouterLink, RouterLinkActive, RouterOutlet],
  host: { class: 'contents' },
  template: `
    <div class="flex min-h-screen flex-col" data-feel-layout="app/main">
      <header data-feel-region="header" class="navbar bg-base-100 shadow-sm">
        <div class="flex-1">
          <a routerLink="/" class="btn btn-ghost text-xl">{{ title }}</a>
        </div>
        <app-locale-select />
        @if (session.user()) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="signOut()">{{ messages.signOut }}</button>
        }
      </header>
      <div class="contents" data-feel-region="notices">
        <app-offline-banner />
      </div>
      <div class="flex flex-1">
        <aside data-feel-region="navigation" class="w-64 shrink-0 bg-base-200">
          <nav aria-label="Sections">
            <ul class="menu w-full">
              @for (item of navigation(); track item.module) {
                <li>
                  <a [routerLink]="item.to" routerLinkActive="menu-active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: item.to === '/' }">
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </nav>
        </aside>
        <main data-feel-region="content" class="min-w-0 flex-1 p-4">
          <router-outlet class="hidden" />
        </main>
      </div>
      <footer data-feel-region="footer" class="footer footer-center bg-base-200 p-4 text-base-content">
        <p>{{ title }}</p>
      </footer>
    </div>
  `,
})
export class MainLayout {
  protected readonly title = APP_TITLE;
  protected readonly messages = messages;
  protected readonly navigation = injectNavigation();
  protected readonly session = inject(SessionStore);
  protected readonly signOut = injectSignOut();
}
