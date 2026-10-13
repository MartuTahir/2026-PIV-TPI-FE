import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/**
 * Previous / next pager of a listing paginated on the server (HU58 CA2).
 * Presentational: it shows the page it is given and emits the page asked for,
 * the container fetches it. It hides itself when there is a single page.
 */
@Component({
  selector: 'app-bank-pager',
  imports: [GenericButton, TPipe],
  template: `
    @if (totalPages() > 1) {
      <nav class="pager" [attr.aria-label]="label() ?? ('theoryBankUi.pager.defaultLabel' | t)">
        <generic-button
          variant="ghost"
          size="sm"
          [disabled]="disabled() || isFirst()"
          (click)="goTo(page() - 1)"
        >
          {{ 'theoryBankUi.pager.previous' | t }}
        </generic-button>
        <span class="pager-status" aria-live="polite">
          {{ 'theoryBankUi.pager.status' | t: { page: page() + 1, total: totalPages() } }}
        </span>
        <generic-button
          variant="ghost"
          size="sm"
          [disabled]="disabled() || isLast()"
          (click)="goTo(page() + 1)"
        >
          {{ 'theoryBankUi.pager.next' | t }}
        </generic-button>
      </nav>
    }
  `,
  styles: [
    `
      .pager {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
      }

      .pager-status {
        font-size: 0.875rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BankPagerComponent {
  /** Zero-based page currently shown. */
  readonly page = input.required<number>();

  /** Number of pages of the listing. */
  readonly totalPages = input.required<number>();

  /** Blocks both buttons, e.g. while the next page is loading. */
  readonly disabled = input(false);

  /** Accessible name of the pager, to tell apart two pagers on a screen. */
  readonly label = input<string>();

  /** Emits the zero-based page the user asked for. */
  readonly pageChange = output<number>();

  /** Whether the first page is shown. */
  readonly isFirst = computed(() => this.page() <= 0);

  /** Whether the last page is shown. */
  readonly isLast = computed(() => this.page() >= this.totalPages() - 1);

  /**
   * Asks for another page when it exists.
   * @param page zero-based page number
   */
  goTo(page: number): void {
    if (!this.disabled() && page >= 0 && page < this.totalPages()) {
      this.pageChange.emit(page);
    }
  }
}
