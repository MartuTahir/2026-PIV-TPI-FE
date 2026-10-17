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

/** Market section whose backend does not exist yet (auctions, community items). */
@Component({
  selector: 'app-market-preview-soon',
  imports: [GenericBadge, GenericButtonStyle, GenericCard, GenericIcon, RouterLink, TPipe],
  template: `
    <generic-card padding="sm">
      <section class="soon-widget" [attr.aria-labelledby]="titleId">
        <header class="heading">
          <h2 [id]="titleId">{{ heading() }}</h2>
          @if (link(); as link) {
            <a genericButton variant="secondary" size="sm" [routerLink]="link">{{ linkLabel() }}</a>
          }
        </header>
        @if (soon()) {
          <div class="soon">
            <generic-icon [name]="icon()" [size]="36" />
            <div>
              <generic-badge tone="gold" appearance="soft" size="md">
                {{ 'marketplace.preview.comingSoon' | t }}
              </generic-badge>
              <p>{{ description() }}</p>
            </div>
          </div>
        } @else {
          <ng-content />
        }
      </section>
    </generic-card>
  `,
  styleUrl: './market-preview-soon.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewSoonComponent {
  readonly heading = input.required<string>();
  readonly description = input('');
  /** Shows "Próximamente" while the section has no data; false shows the projected content. */
  readonly soon = input(true);
  readonly icon = input.required<GenericIconName>();
  readonly link = input<string[]>();
  readonly linkLabel = input('');

  protected readonly titleId = `preview-soon-title-${nextId++}`;
}
