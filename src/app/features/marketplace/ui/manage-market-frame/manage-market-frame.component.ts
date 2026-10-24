import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCard } from '@2026-p4-fe/ui';

/**
 * Storefront frame of the professor market lists (Tienda, Metas colaborativas, Subastas): the
 * filters in a side column, a toolbar card on top of the results and the results below. Same
 * layout as the student store, so both markets put their filters and pager in the same place.
 * Below 40rem the filters move above the results.
 *
 * Slots: `[filters]` (the side column), `[toolbar]` (inside the toolbar card), and the results.
 */
@Component({
  selector: 'app-manage-market-frame',
  imports: [GenericCard],
  template: `
    <div class="store-body">
      <aside class="filters" [attr.aria-label]="filtersLabel()">
        <ng-content select="[filters]" />
      </aside>
      <section class="results" [attr.aria-label]="resultsLabel()">
        <generic-card class="toolbar-card" padding="sm">
          <div class="toolbar">
            <ng-content select="[toolbar]" />
          </div>
        </generic-card>
        <ng-content />
      </section>
    </div>
  `,
  styleUrl: './manage-market-frame.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageMarketFrameComponent {
  /** Accessible name of the filters column (translated by the caller). */
  readonly filtersLabel = input.required<string>();
  /** Accessible name of the results region (translated by the caller). */
  readonly resultsLabel = input.required<string>();
}
