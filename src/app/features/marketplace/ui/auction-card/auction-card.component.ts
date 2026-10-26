import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericCountdownTimer,
  GenericDropdown,
  GenericIcon,
  GenericItemIcon,
  GenericMenuItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { statusView } from '../../../../core/ui/status/status-tone';
import { AuctionCardView } from '../../data-access/auction-manage-view';

/** What a card asks its page to do with an auction. */
export type AuctionCardAction = 'openNow' | 'schedule' | 'edit' | 'discard' | 'cancel';

/**
 * One auction of the professor market: state and bidding badges, the lot, the best bid (or why it
 * is not shown), base and raise, the time left or the opening/closing date, and at most two visible
 * actions per state, the rest in a "more" menu. Presentational: the page decides what each action
 * does. `preview` hides every action (the form preview).
 */
@Component({
  selector: 'app-auction-card',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericCountdownTimer,
    GenericDropdown,
    GenericIcon,
    GenericItemIcon,
    RouterLink,
    TPipe,
  ],
  template: `
    <generic-card [attr.data-status]="auction().status">
      <article class="auction-card">
        <div class="lot">
          <span class="lot-art" aria-hidden="true">
            <generic-item-icon
              [kind]="auction().itemKind"
              [tier]="auction().itemIcon.shape"
              [variant]="auction().itemIcon.variant"
              [size]="40"
            />
          </span>
          <div class="lot-text">
            @if (preview()) {
              <!-- The preview sits under its own "Vista previa" heading. -->
              <h3 class="lot-name">{{ auction().name }}</h3>
            } @else {
              <a class="lot-link" [routerLink]="detailLink()">
                <h2 class="lot-name">{{ auction().name }}</h2>
              </a>
            }
            <p class="lot-meta">
              {{ auction().typeLabel }}
              @if (auction().lotSummary) {
                · {{ auction().lotSummary }}
              }
            </p>
          </div>
        </div>

        <div class="badges">
          <generic-badge size="sm" [tone]="status().tone" [appearance]="status().appearance">
            @if (status().icon; as icon) {
              <generic-icon [name]="icon" [size]="14" />
            }
            {{ auction().statusLabel }}
          </generic-badge>
          <generic-badge size="sm" tone="neutral" appearance="outline">
            @if (auction().blind) {
              <generic-icon name="lock" [size]="14" />
            } @else {
              <generic-icon name="eye" [size]="14" />
            }
            {{ auction().modeLabel }}
          </generic-badge>
          @if (auction().inFinalPhase) {
            <generic-badge size="sm" tone="gold">
              {{ 'marketplace.professor.auctions.finalPhase' | t }}
            </generic-badge>
          }
        </div>

        <!-- Best bid and rules side by side: the two figures the professor compares at a glance. -->
        <dl class="figures">
          <div class="figure">
            <dt>{{ auction().bidLabel }}</dt>
            @if (auction().bidAmount !== null) {
              <dd class="bid-value">
                <generic-item-icon kind="coin" [size]="18" />
                <b class="tpi-num">{{ coins(auction().bidAmount!) }}</b>
              </dd>
            } @else {
              <dd class="muted">
                @if (auction().bidHidden) {
                  <generic-icon name="lock" [size]="14" />
                }
                {{ auction().bidText }}
              </dd>
            }
          </div>
          <div class="figure">
            <dt>{{ 'marketplace.professor.auctions.form.steps.rules' | t }}</dt>
            <dd class="rules">
              <span>{{ auction().baseText }}</span>
              @if (auction().incrementText) {
                <span>{{ auction().incrementText }}</span>
              }
            </dd>
          </div>
        </dl>

        <div class="when-row">
          @if (auction().endsAt; as endsAt) {
            <generic-countdown-timer
              [pauseLabel]="'kit.countdown.pause' | t"
              [resumeLabel]="'kit.countdown.resume' | t"
              format="compact"
              [endsAt]="endsAt"
              [label]="'marketplace.professor.auctions.countdown' | t"
              [expiredLabel]="'marketplace.professor.auctions.countdownEnded' | t"
              [dayUnit]="'marketplace.professor.time.dayUnit' | t"
              [hourUnit]="'marketplace.professor.time.hourUnit' | t"
              [minuteUnit]="'marketplace.professor.time.minuteUnit' | t"
            />
          } @else if (previewLeft()) {
            <span class="when">
              <generic-icon name="clock" [size]="14" />
              {{ previewLeft() }}
            </span>
          } @else if (auction().timeText) {
            <span class="when">
              <generic-icon
                [name]="auction().group === 'SCHEDULED' ? 'calendar' : 'clock'"
                [size]="14"
              />
              {{ auction().timeText }}
            </span>
          }
        </div>

        @if (!preview()) {
          <div class="card-actions">
            @if (!readOnly() && auction().canSchedule) {
              @if (auction().canOpenNow) {
                <generic-button
                  variant="primary"
                  size="sm"
                  [disabled]="busy()"
                  (click)="action.emit('openNow')"
                >
                  {{ 'marketplace.professor.auctions.actions.openNow' | t }}
                </generic-button>
              }
              <generic-button
                [variant]="auction().canOpenNow ? 'secondary' : 'primary'"
                size="sm"
                [disabled]="busy()"
                (click)="action.emit('schedule')"
              >
                {{ 'marketplace.professor.auctions.actions.schedule' | t }}
              </generic-button>
              <generic-dropdown
                iconOnly
                align="right"
                [label]="'marketplace.professor.auctions.moreActions' | t: { name: auction().name }"
                [items]="moreItems()"
                (itemSelect)="pick($event)"
              />
            } @else {
              <a genericButton variant="secondary" size="sm" [routerLink]="detailLink()">
                {{ 'marketplace.professor.auctions.actions.detail' | t }}
              </a>
              @if (!readOnly() && auction().canCancel) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  destructive
                  [disabled]="busy()"
                  (click)="action.emit('cancel')"
                >
                  {{ 'marketplace.professor.auctions.actions.cancel' | t }}
                </generic-button>
              }
            }
          </div>
        }
      </article>
    </generic-card>
  `,
  styleUrl: './auction-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuctionCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly auction = input.required<AuctionCardView>();
  /** Route of the auction detail. */
  readonly detailLink = input<readonly unknown[] | string>([]);
  readonly readOnly = input(false);
  /** An action on this auction is running: its buttons wait. */
  readonly busy = input(false);
  /** Form preview: no links and no actions. */
  readonly preview = input(false);
  /** Preview only: the time left the auction would open with ("Faltan 3 días"). */
  readonly previewLeft = input('');

  readonly action = output<AuctionCardAction>();

  protected readonly status = computed(() => statusView(this.auction().family));

  protected readonly moreItems = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    return [
      { id: 'edit', label: this.i18n.t('marketplace.professor.auctions.actions.edit') },
      {
        id: 'discard',
        label: this.i18n.t('marketplace.professor.auctions.actions.discard'),
        danger: true,
      },
    ];
  });

  protected coins(amount: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(amount);
  }

  protected pick(item: GenericMenuItem): void {
    if (item.id === 'edit' || item.id === 'discard') {
      this.action.emit(item.id);
    }
  }
}
