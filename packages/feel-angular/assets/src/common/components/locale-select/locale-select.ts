import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LOCALE, LOCALES, localeName, setLocale } from '../../lib/i18n';
import { messages } from '../../messages';

/** Chooses the language of the app (i18n.locales). Choosing one reloads the app in it. */
@Component({
  selector: 'app-locale-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex items-center gap-2">
      <label for="locale-select" class="sr-only">{{ messages.language }}</label>
      <select #select id="locale-select" class="select select-sm w-auto" [value]="locale" (change)="choose(select.value)">
        @for (option of locales; track option.value) {
          <option [value]="option.value" [selected]="option.value === locale">{{ option.label }}</option>
        }
      </select>
    </div>
  `,
})
export class LocaleSelect {
  protected readonly messages = messages;
  protected readonly locale = LOCALE;
  protected readonly locales = LOCALES.map((value) => ({ value, label: localeName(value) }));

  protected choose(value: string): void {
    setLocale(LOCALES.find((locale) => locale === value) ?? LOCALE);
  }
}
