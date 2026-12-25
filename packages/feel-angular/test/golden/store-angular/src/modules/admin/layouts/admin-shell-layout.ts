import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { injectBreadcrumbs } from '../../../common/breadcrumbs.gen';
import { LocaleSelect } from '../../../common/components/locale-select/locale-select';
import { OfflineBanner } from '../../../common/components/offline-banner/offline-banner';
import { injectSignOut } from '../../../common/lib/sign-out';
import { messages } from '../../../common/messages';
import { APP_TITLE, injectNavigation } from '../../../common/navigation.gen';
import { SessionStore } from '../../../common/stores/session.store';

/**
 * Layout "admin-shell".
 * Design: https://www.figma.com/design/fixture/store?node-id=1-2
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
@Component({
  selector: 'app-admin-admin-shell-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocaleSelect, OfflineBanner, RouterLink, RouterLinkActive, RouterOutlet],
  host: { class: 'contents' },
  template: `
    <div class="flex min-h-screen flex-col" data-feel-layout="admin/admin-shell">
      <header data-feel-region="header" class="navbar bg-base-100 shadow-sm">
        <div class="flex-1">
          <a routerLink="/" class="btn btn-ghost text-xl">{{ title }}</a>
        </div>
        <nav class="flex-none" aria-label="Main">
          <ul class="menu menu-horizontal px-1">
            @for (item of navigation(); track item.module) {
              <li>
                <a [routerLink]="item.to" routerLinkActive="menu-active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: item.to === '/' }">
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
        </nav>
        <app-locale-select />
        @if (session.user()) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="signOut()">{{ messages.signOut }}</button>
        }
      </header>
      <div class="contents" data-feel-region="notices">
        <app-offline-banner />
      </div>
      <nav data-feel-region="breadcrumbs" [attr.aria-label]="messages.breadcrumbs" class="breadcrumbs px-4 text-sm">
        <ul>
          @for (crumb of crumbs(); track $index) {
            <li>
              @if (crumb.current) {
                <span aria-current="page">{{ crumb.label }}</span>
              } @else {
                <a [routerLink]="crumb.link">{{ crumb.label }}</a>
              }
            </li>
          }
        </ul>
      </nav>
      <div class="flex flex-1">
        <main data-feel-region="content" class="min-w-0 flex-1 p-4">
          <router-outlet class="hidden" />
        </main>
      </div>
    </div>
  `,
})
export class AdminShellLayout {
  protected readonly title = APP_TITLE;
  protected readonly messages = messages;
  protected readonly navigation = injectNavigation();
  protected readonly crumbs = injectBreadcrumbs();
  protected readonly session = inject(SessionStore);
  protected readonly signOut = injectSignOut();
}
