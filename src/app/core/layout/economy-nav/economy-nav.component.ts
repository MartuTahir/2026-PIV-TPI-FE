import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Section of the Economía hub. */
export type EconomySection = 'wallet' | 'market' | 'inventory';

/**
 * Tab nav shared by every Economía screen (wallet, market, inventory), so the
 * three sections look and behave the same wherever the student lands. With a `course`, the wallet
 * and inventory links carry it, so switching section keeps the course the student was looking at.
 */
@Component({
  selector: 'app-economy-nav',
  imports: [RouterLink],
  template: `
    <nav class="tpi-tabs" aria-label="Secciones de Economía">
      <a
        class="tpi-tab"
        routerLink="/accounting"
        [queryParams]="params()"
        [attr.aria-current]="current() === 'wallet' ? 'page' : null"
      >
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v10" />
          <path
            d="M15 9.5c-.6-.9-1.7-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.3 0-2.4-.6-3-1.5"
          />
        </svg>
        Billetera
      </a>
      <a
        class="tpi-tab"
        routerLink="/marketplace"
        [attr.aria-current]="current() === 'market' ? 'page' : null"
      >
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
        Mercado
      </a>
      <a
        class="tpi-tab"
        routerLink="/accounting/inventory"
        [queryParams]="params()"
        [attr.aria-current]="current() === 'inventory' ? 'page' : null"
      >
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
          <path d="M8 10h8" />
          <path d="M8 18h8" />
          <path d="M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6" />
          <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        </svg>
        Inventario
      </a>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .tab-icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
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
