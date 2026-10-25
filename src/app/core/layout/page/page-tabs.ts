import { InjectionToken, Signal, WritableSignal } from '@angular/core';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

/** The URL tabs of a layout, as `<app-route-tabs>` takes them. */
export interface PageTabsView {
  readonly items: GenericNavTabItem[];
  readonly activeId?: string;
  readonly navLabel: string;
}

/**
 * Tabs a layout (a shell with a `<router-outlet>`) hands to the screen it routes, so `<app-page>`
 * draws them under the title, inside the header that stays in view. While no `<app-page>` takes
 * them (`taken` is 0), the layout keeps drawing them itself, so an unmigrated screen keeps its tabs.
 */
export interface PageTabsHost {
  /** Null when the routed screen gets no tabs (a detail screen, a group with one section). */
  readonly tabs: Signal<PageTabsView | null>;
  /** How many `<app-page>` are drawing the tabs right now. */
  readonly taken: WritableSignal<number>;
}

export const PAGE_TABS_HOST = new InjectionToken<PageTabsHost>('PAGE_TABS_HOST');
