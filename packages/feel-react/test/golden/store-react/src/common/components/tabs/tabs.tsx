import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { tabsVariants, type TabsVariants } from './tabs.variants';

export interface TabItem {
  id: string;
  label: ReactNode;
  /** A second line under the label: it describes the tab, the label alone names it. */
  detail?: string;
  /** Its content holds a form: once shown it stays mounted, out of sight, so what was typed is not lost. */
  keep?: boolean;
  content: ReactNode;
}

export interface TabsProps extends TabsVariants {
  tabs: readonly TabItem[];
  /** Controlled by the page (a search param, so the tab is shareable). */
  active: string;
  onChange: (id: string) => void;
  label?: string;
}

export function Tabs({ tabs, active, onChange, label, appearance, size }: TabsProps) {
  const base = useId();
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const [kept, setKept] = useState<readonly string[]>([]);
  if (current?.keep && !kept.includes(current.id)) setKept([...kept, current.id]);
  // The focus goes with the choice: the next arrow starts from the new tab.
  const move = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const to = (index + step + tabs.length) % tabs.length;
    const next = tabs[to];
    if (!step || !next) return;
    event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
    onChange(next.id);
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className={cn(tabsVariants({ appearance, size }))}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`${base}-${tab.id}-panel`}
            tabIndex={tab.id === current?.id ? 0 : -1}
            aria-label={tab.detail && typeof tab.label === 'string' ? tab.label : undefined}
            aria-describedby={tab.detail ? `${base}-${tab.id}-detail` : undefined}
            className={cn('tab', tab.detail && 'h-auto flex-col gap-0.5 py-2', tab.id === current?.id && 'tab-active')}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {tab.detail ? (
              <>
                <span className="font-semibold">{tab.label}</span>
                <span id={`${base}-${tab.id}-detail`} className="text-sm">
                  {tab.detail}
                </span>
              </>
            ) : (
              tab.label
            )}
          </button>
        ))}
      </div>
      {tabs
        .filter((tab) => tab.id === current?.id || (tab.keep && kept.includes(tab.id)))
        .map((tab) => (
          <div key={tab.id} role="tabpanel" id={`${base}-${tab.id}-panel`} aria-labelledby={`${base}-${tab.id}`} hidden={tab.id !== current?.id} className="pt-4">
            {tab.content}
          </div>
        ))}
    </div>
  );
}
