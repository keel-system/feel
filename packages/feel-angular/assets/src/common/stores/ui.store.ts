import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { withStorage } from '../lib/storage';
import type { ThemeMode } from '../lib/themes.gen';

export interface UiState {
  theme: ThemeMode;
  sidebarOpen: boolean;
  /** Columns the user chose to show, per table ("<module>/<page>#<section>"). */
  columns: Record<string, string[]>;
}

const initial: UiState = { theme: 'system', sidebarOpen: false, columns: {} };

/** Interface preferences: the theme and the chosen columns are kept in localStorage between visits. */
export const UiStore = signalStore(
  { providedIn: 'root' },
  withState(initial),
  withStorage<UiState>('__APP__.ui', () => localStorage, ({ theme, columns }) => ({ theme, columns })),
  withMethods((store) => ({
    setTheme: (theme: ThemeMode) => patchState(store, { theme }),
    toggleSidebar: () => patchState(store, ({ sidebarOpen }) => ({ sidebarOpen: !sidebarOpen })),
    setColumns: (table: string, fields: string[]) => patchState(store, ({ columns }) => ({ columns: { ...columns, [table]: fields } })),
  })),
);
