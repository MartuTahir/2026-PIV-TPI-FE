import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericCard,
  GenericCountdownTimer,
  GenericIcon,
  GenericItemIcon,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { statusView } from '../../../../core/ui/status/status-tone';
import {
  AuctionAction,
  AuctionCardView,
  auctionIsOver,
} from '../../data-access/auction-manage-view';
import { AuctionActionsComponent } from '../auction-actions/auction-actions.component';

/**
 * One auction of the professor market: the lot, state and bidding badges, the best bid (or why it
 * is not shown), base and raise, the time left or the opening/closing date, and at most two visible
 * actions per state, the rest in a "more" menu (the same as its list row, see `app-auction-actions`).
 * Presentational: the page decides what each action does. `preview` hides every action (the form
 * preview).
 */
@Component({
  selector: 'app-auction-card',
  imports: [
    AuctionActionsComponent,
    GenericBadge,
    GenericCard,
    GenericCountdownTimer,
    GenericIcon,
    GenericItemIcon,
    RouterLink,
    TPipe,
  ],
  template: `
    <generic-card [attr.data-status]="auction().status">
      <article class="auction-card" [class.is-inactive]="over()">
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
            <dt>{{ 'marketplace.professor.auctions.rules' | t }}</dt>
            @if (auction().baseAmount !== null) {
              <dd class="bid-value rules-value">
                <span class="tpi-sr-only">
                  {{ 'marketplace.professor.auctions.baseLabel' | t }}:
                </span>
                <generic-item-icon kind="coin" [size]="18" />
                <b class="tpi-num">{{ coins(auction().baseAmount!) }}</b>
              </dd>
            } @else {
              <dd class="muted">{{ auction().baseText }}</dd>
            }
            @if (auction().incrementText) {
              <dd class="rules-increment">
                {{ auction().incrementText }}
              </dd>
            }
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
            <app-auction-actions
              [auction]="auction()"
              [detailLink]="detailLink()"
              [readOnly]="readOnly()"
              [busy]="busy()"
              (action)="action.emit($event)"
            />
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
  private readonly regionalFormat = inject(RegionalFormatService);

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

  readonly action = output<AuctionAction>();

  protected readonly status = computed(() => statusView(this.auction().family));
  protected readonly over = computed(() => auctionIsOver(this.auction().group));

  protected coins(amount: number): string {
    return this.regionalFormat.number(amount);
  }
}
