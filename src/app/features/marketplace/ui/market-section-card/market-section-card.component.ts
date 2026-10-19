import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericIconName,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

let nextId = 0;

/**
 * Side card of a market section: auctions, goals, chests. A section that already has its
 * screens passes `link` and shows a link to them; the others say "Próximamente".
 */
@Component({
  selector: 'app-market-section-card',
  imports: [RouterLink, GenericBadge, GenericButtonStyle, GenericCard, GenericIcon, TPipe],
  template: `
    <generic-card padding="sm">
      <section class="soon-widget" [attr.aria-labelledby]="titleId">
        <header class="heading">
          <h2 [id]="titleId">{{ heading() }}</h2>
        </header>
        <div class="soon" [class.live]="link()">
          <generic-icon [name]="icon()" [size]="36" />
          <div>
            @if (link(); as route) {
              <p>{{ description() }}</p>
              <a
                genericButton
                variant="secondary"
                size="sm"
                class="section-link"
                [routerLink]="route"
              >
                {{ linkLabel() }}
              </a>
            } @else {
              <generic-badge tone="gold" appearance="soft" size="md">
                {{ 'marketplace.dashboard.comingSoon' | t }}
              </generic-badge>
              <p>{{ description() }}</p>
            }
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
  /** Route of the section's screens; without it the card says "Próximamente". */
  readonly link = input<readonly (string | number)[] | null>(null);
  /** Text of the link, e.g. "Ver metas". */
  readonly linkLabel = input('');

  protected readonly titleId = `market-section-title-${nextId++}`;
}
