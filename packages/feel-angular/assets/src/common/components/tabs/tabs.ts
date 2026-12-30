import { Tab, TabContent as TabPanelContent, TabList, TabPanel, Tabs as TabsRoot } from '@angular/aria/tabs';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, Directive, TemplateRef, computed, inject, input, output } from '@angular/core';
import { uniqueId } from '../../lib/id';
import { type TabsVariants, tabsVariants } from './tabs.variants';

export interface TabItem {
  id: string;
  label: string;
  /** A second line under the label: it describes the tab, the label alone names it. */
  detail?: string;
  /** Its content holds a form: once shown it stays rendered, out of sight, so what was typed is not lost. */
  keep?: boolean;
}

/** The content of a tab, created only while the tab is active: `<ng-template appTabContent="reviews">…</ng-template>`. */
@Directive({ selector: 'ng-template[appTabContent]' })
export class TabContent {
  readonly appTabContent = input.required<string>();
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Tabs with the keyboard and the roles of Angular Aria. */
@Component({
  selector: 'app-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, Tab, TabList, TabPanel, TabPanelContent, TabsRoot],
  host: { class: 'contents' },
  template: `
    <div ngTabs>
      <div ngTabList selectionMode="follow" [attr.aria-label]="label()" [class]="classes()" [selectedTab]="current()" (selectedTabChange)="change($event)">
        @for (tab of items(); track tab.id) {
          <button
            ngTab
            type="button"
            [class]="tab.detail ? 'tab h-auto flex-col gap-0.5 py-2' : 'tab'"
            [value]="tab.id"
            [class.tab-active]="tab.id === current()"
            [attr.aria-label]="tab.detail ? tab.label : null"
            [attr.aria-describedby]="tab.detail ? detailId + tab.id : null"
          >
            @if (tab.detail) {
              <span class="font-semibold">{{ tab.label }}</span>
              <span [id]="detailId + tab.id" class="text-sm">{{ tab.detail }}</span>
            } @else {
              {{ tab.label }}
            }
          </button>
        }
      </div>
      @for (tab of items(); track tab.id) {
        <div ngTabPanel class="pt-4" [preserveContent]="tab.keep ?? false" [value]="tab.id" [hidden]="tab.id !== current()">
          <!-- ngTabContent renders the panel only while its tab is the active one (or, with keep, from then on). -->
          <ng-template ngTabContent>
            <ng-container [ngTemplateOutlet]="tab.template" />
          </ng-template>
        </div>
      }
    </div>
  `,
})
export class Tabs {
  readonly tabs = input.required<readonly TabItem[]>();
  readonly contents = input.required<readonly TabContent[]>();
  /** Controlled by the page (a search param, so the tab is shareable). */
  readonly active = input.required<string>();
  readonly activeChange = output<string>();
  readonly label = input<string>();
  readonly appearance = input<TabsVariants['appearance']>();
  readonly size = input<TabsVariants['size']>();

  protected readonly detailId = uniqueId('tab-detail-');
  protected readonly current = computed(() => (this.tabs().find((tab) => tab.id === this.active()) ?? this.tabs()[0])?.id);
  protected readonly classes = computed(() => tabsVariants({ appearance: this.appearance(), size: this.size() }));

  protected change(id: string | undefined): void {
    if (id !== undefined && id !== this.current()) this.activeChange.emit(id);
  }

  /** Each tab with the template of its content. */
  protected readonly items = computed(() =>
    this.tabs().map((tab) => ({ ...tab, template: this.contents().find((content) => content.appTabContent() === tab.id)?.template ?? null }))
  );
}
