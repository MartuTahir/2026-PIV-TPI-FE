import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TPipe } from '../../i18n';

/** Section of the Economía hub. */
export type EconomySection = 'wallet' | 'market' | 'inventory';

/**
 * Tab nav shared by every Economía screen (wallet, market, inventory), so the
 * three sections look and behave the same wherever the student lands. With a `course`, the wallet
 * and inventory links carry it, so switching section keeps the course the student was looking at.
 */
@Component({
  selector: 'app-economy-nav',
  imports: [RouterLink, TPipe],
  template: `
    <nav class="tpi-tabs" [attr.aria-label]="'accounting.nav.label' | t">
      <a
        class="tpi-tab"
        routerLink="/accounting"
        [queryParams]="params()"
        [attr.aria-current]="current() === 'wallet' ? 'page' : null"
      >
        {{ 'accounting.nav.wallet' | t }}
      </a>
      <a
        class="tpi-tab"
        routerLink="/marketplace"
        [attr.aria-current]="current() === 'market' ? 'page' : null"
      >
        {{ 'accounting.nav.market' | t }}
      </a>
      <a
        class="tpi-tab"
        routerLink="/accounting/inventory"
        [queryParams]="params()"
        [attr.aria-current]="current() === 'inventory' ? 'page' : null"
      >
        {{ 'accounting.nav.inventory' | t }}
      </a>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .tpi-tabs {
      justify-content: center;
      margin-bottom: 0;
    }

    /* The kit styles the selected tab through aria-selected; a link marks the current page instead. */
    .tpi-tab[aria-current='page'] {
      color: var(--accent-primary);
      font-weight: 700;
      border-color: var(--accent-primary-fill);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyNavComponent {
  readonly current = input.required<EconomySection>();
  /** Course id to keep when moving between wallet and inventory. */
  readonly course = input<string | null>(null);

  protected readonly params = computed(() => {
    const course = this.course();
    return course ? { course } : null;
  });
}
