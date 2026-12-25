import { signalStore, withState } from '@ngrx/signals';

export interface HeadState {
  /** The text of the current breadcrumb, when the page names it after its record (breadcrumb.from). */
  crumb: string | null;
}

const initial: HeadState = { crumb: null };

/** What the page shown says about itself to the layout. Set by the page head functions (syncPageHead). */
export const HeadStore = signalStore({ providedIn: 'root', protectedState: false }, withState(initial));
