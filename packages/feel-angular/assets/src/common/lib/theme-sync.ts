import { effect, inject } from '@angular/core';
import { UiStore } from '../stores/ui.store';
import { THEMES } from './themes.gen';

/** Applies the selected theme to <html data-theme>. 'system' leaves it to prefers-color-scheme. */
export function syncTheme(): void {
  const ui = inject(UiStore);
  effect(() => {
    const theme = ui.theme();
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset['theme'];
    else root.dataset['theme'] = THEMES[theme];
  });
}
