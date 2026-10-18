import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

let nextId = 0;

/** Side card of a market section whose backend does not exist yet: auctions, goals, chests. */
@Component({
  selector: 'app-market-section-card',
  imports: [GenericBadge, GenericCard, GenericIcon, TPipe],
  template: `
    <generic-card padding="sm">
      <section class="soon-widget" [attr.aria-labelledby]="titleId">
        <header class="heading">
          <h2 [id]="titleId">{{ heading() }}</h2>
        </header>
        <div class="soon">
          <generic-icon [name]="icon()" [size]="36" />
          <div>
            <generic-badge tone="gold" appearance="soft" size="md">
              {{ 'marketplace.dashboard.comingSoon' | t }}
            </generic-badge>
            <p>{{ description() }}</p>
          </div>
        </div>
      </section>
    </generic-card>
  `,
  styleUrl: './market-section-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketSectionCardComponent {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
  readonly icon = input.required<GenericIconName>();

  protected readonly titleId = `market-section-title-${nextId++}`;
}
