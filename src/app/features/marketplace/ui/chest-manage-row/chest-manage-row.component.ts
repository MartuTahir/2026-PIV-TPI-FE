import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { chestPrizeCountText } from '../../data-access/chest-count.text';
import { ChestResponse, ChestStatus } from '../../data-access/chest.models';
import { chestWarningCountText } from '../../data-access/chest-warning.text';
import { injectManageMarketLink } from '../../data-access/manage-market-link';

const STATUS_TONES: Readonly<Record<ChestStatus, Tone>> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  DEACTIVATED: 'danger',
};

/**
 * Presentational row representing a single course chest in the professor listing (US-12002).
 */
@Component({
  selector: 'app-chest-manage-row',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButtonStyle, GenericIcon, GenericItemIcon, TPipe],
  template: `
    <article class="chest-row" [attr.data-status]="chest().status">
      <div class="art">
        <generic-item-icon kind="chest" [size]="36" />
      </div>

      <div class="main">
        <div class="meta">
          <generic-badge size="sm" [tone]="statusTone()">
            {{ 'marketplace.chests.manage.status.' + chest().status | t }}
          </generic-badge>
          @if (chest().warnings.length > 0) {
            <generic-badge size="sm" tone="gold">
              {{ warningCountLabel() }}
            </generic-badge>
          }
        </div>

        <a class="chest-title-link" [routerLink]="detailLink()">
          <h3 class="chest-title" [attr.title]="chest().name">{{ chest().name }}</h3>
        </a>

        @if (chest().description) {
          <p class="chest-description" [attr.title]="chest().description">
            {{ chest().description }}
          </p>
        }
      </div>

      <div class="facts">
        <div class="price-fact">
          <generic-icon name="coin" [size]="15" />
          <strong>{{ chest().coinPrice }}</strong>
        </div>

        <div class="prizes-fact">
          <generic-icon name="chest" [size]="14" />
          <span>{{ prizesCountLabel() }}</span>
        </div>

        <div class="limit-fact">
          <generic-icon name="clock" [size]="13" />
          <span>{{ limitText() }}</span>
        </div>
      </div>

      <div class="actions">
        <a genericButton variant="secondary" size="sm" [routerLink]="detailLink()">
          {{ 'marketplace.chests.manage.detail.titleFallback' | t }}
        </a>
      </div>
    </article>
  `,
  styleUrl: './chest-manage-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestManageRowComponent {
  private readonly i18n = inject(I18nPort);
  private readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();
  readonly chest = input.required<ChestResponse>();
  readonly readOnly = input(false);

  protected readonly detailLink = computed(() =>
    this.link(this.courseId(), 'chests', this.chest().chestId),
  );

  protected readonly statusTone = computed<Tone>(
    () => STATUS_TONES[this.chest().status] ?? 'neutral',
  );

  protected readonly prizesCountLabel = computed(() =>
    chestPrizeCountText(this.chest().prizes.length, this.i18n),
  );

  protected readonly limitText = computed(() => {
    const limit = this.chest().purchaseLimit;
    if (!limit) {
      return this.i18n.t('marketplace.chests.manage.detail.unlimited');
    }
    const period = this.i18n.t(`marketplace.chests.manage.period.${limit.period}`);
    return this.i18n.t('marketplace.chests.manage.detail.limitText', {
      max: limit.maxPerStudent,
      period,
    });
  });

  protected readonly warningCountLabel = computed(() =>
    chestWarningCountText(this.chest().warnings.length, this.i18n),
  );
}
