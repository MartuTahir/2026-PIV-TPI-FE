import {
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  inject,
  input,
  output,
} from '@angular/core';
import {
  GenericButton,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericProgress,
  GenericBadge,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { PreviewAuction } from '../../data-access/market-preview.models';
import { TYPE_TONES } from '../catalog-offer/catalog-offer-view';
import { goalTimeLeft } from '../market-preview-goal-card/market-preview-goal-card.component';

/** What the student's own bid shows. Blind phases never say who leads. */
type MyState = 'NONE' | 'LEADING' | 'OUTBID' | 'SENT' | 'IN' | 'OUT';

const MY_TONES: Record<MyState, Tone> = {
  NONE: 'neutral',
  LEADING: 'success',
  OUTBID: 'danger',
  SENT: 'primary',
  IN: 'success',
  OUT: 'danger',
};

/**
 * One open auction as a tall, detailed card: what the mode means, the headline figure and the
 * countdown in large type, a block of its own per mode (recent bids, hidden bids, the Dutch price
 * falling to its floor, the winning places) and the student's bid. Presentational: it validates
 * the amount and emits it.
 */
@Component({
  selector: 'app-market-preview-auction-card',
  imports: [
    GenericButton,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericProgress,
    GenericBadge,
    TPipe,
  ],
  template: `
    <article [class]="'tpi-card tpi-studs auction tone-' + tone()">
      <header class="art">
        <generic-item-icon [kind]="auction().kind" [size]="56" />
        <div class="title">
          <h3>{{ auction().name }}</h3>
          <p class="muted effect" [title]="auction().effect">{{ auction().effect }}</p>
          <!-- The rule of each mode will get an explanation chip once the kit has one (pending kit issue). -->
          <generic-badge class="mode" size="md" appearance="outline" tone="gold">
            {{ 'marketplace.preview.auctions.modes.' + auction().mode | t }}
          </generic-badge>
        </div>
      </header>

      <div class="body">
        <!-- Two headline figures: what is known of the others, and the time left. -->
        <dl class="figures">
          <div>
            <dt>{{ 'marketplace.preview.auctions.headline.' + view() | t }}</dt>
            <dd>
              @switch (view()) {
                @case ('VISIBLE') {
                  <span class="big gold">
                    <generic-item-icon kind="coin" [size]="22" />
                    <span class="tpi-num">{{ auction().bestBid ?? 0 }}</span>
                  </span>
                }
                @case ('DUTCH') {
                  <span class="big gold">
                    <generic-item-icon kind="coin" [size]="22" />
                    <span class="tpi-num">{{ auction().dutch?.price ?? 0 }}</span>
                  </span>
                }
                @case ('UNITS') {
                  <span class="big gold">
                    <generic-item-icon kind="coin" [size]="22" />
                    <span class="tpi-num">{{ auction().units?.cutoff ?? 0 }}</span>
                  </span>
                }
                @default {
                  <span class="big muted-big">
                    <generic-icon name="eye" [size]="22" />
                    {{ 'marketplace.preview.auctions.hiddenShort' | t }}
                  </span>
                }
              }
            </dd>
          </div>
          <div>
            <dt>{{ 'marketplace.preview.auctions.closesLabel' | t }}</dt>
            <dd>
              <span
                class="time tpi-num"
                [class.urgent]="auction().closesInHours < 24"
                [class.last]="auction().closesInHours <= 2"
              >
                <generic-icon name="clock" [size]="16" />
                {{ shortTime() }}
              </span>
            </dd>
          </div>
        </dl>

        <!-- The student's own state, in plain sight. The strip is always there, so bidding or being
             outbid never moves the rest of the card. -->
        <p [class]="'state tone-state-' + myTone()" role="status">
          @if (auction().myBid; as bid) {
            <span class="state-label">
              {{ 'marketplace.preview.auctions.my.' + myState() | t }}
            </span>
            <span>
              {{ 'marketplace.preview.auctions.myBid' | t }}
              <b class="tpi-num">{{ bid }}</b>
            </span>
          } @else if (auction().mode === 'DUTCH') {
            <span>{{ 'marketplace.preview.auctions.firstWins' | t }}</span>
          } @else if (locked()) {
            <span class="locked">
              <generic-icon name="lock" [size]="14" />
              {{ 'marketplace.preview.auctions.lockedFinal' | t }}
            </span>
          } @else {
            <span>{{ 'marketplace.preview.auctions.my.NONE' | t }}</span>
          }
        </p>

        <!-- A block of its own per mode. -->
        <div class="mode-block">
          @switch (view()) {
            @case ('VISIBLE') {
              <span class="block-title">{{ 'marketplace.preview.auctions.recent' | t }}</span>
              <ol class="history">
                @for (amount of recentBids(); track $index; let first = $first) {
                  <li class="tpi-num" [class.top]="first">{{ amount }}</li>
                }
              </ol>
              <span class="muted">
                {{
                  'marketplace.preview.auctions.rules'
                    | t
                      : {
                          base: auction().base,
                          inc: auction().minIncrement ?? 1,
                          n: auction().bidders,
                        }
                }}
              </span>
            }
            @case ('FINAL') {
              <span class="block-title urgent">
                <generic-icon name="eye" [size]="14" />
                {{ 'marketplace.preview.auctions.finalPhase' | t }}
              </span>
              <span>
                {{ 'marketplace.preview.auctions.lastVisible' | t: { n: auction().bestBid ?? 0 } }}
              </span>
              <span class="muted">
                {{ 'marketplace.preview.auctions.finalRule' | t: { n: auction().bidders } }}
              </span>
            }
            @case ('BLIND') {
              <span class="block-title">
                <generic-icon name="users" [size]="14" />
                {{ 'marketplace.preview.auctions.bidders' | t: { n: auction().bidders } }}
              </span>
              <span>{{ 'marketplace.preview.auctions.base' | t: { n: auction().base } }}</span>
              <span class="muted">{{ 'marketplace.preview.auctions.blindRule' | t }}</span>
            }
            @case ('DUTCH') {
              <span class="block-title">
                {{
                  'marketplace.preview.auctions.nextDrop'
                    | t
                      : {
                          price: nextPrice(),
                          min: auction().dutch?.nextDropIn ?? 0,
                        }
                }}
              </span>
              <generic-progress
                tone="gold"
                [value]="dutchDone()"
                [max]="dutchSpan()"
                [label]="
                  'marketplace.preview.auctions.dutchRange'
                    | t: { start: auction().dutch?.start ?? 0, floor: auction().dutch?.floor ?? 0 }
                "
              />
              <span class="muted">
                {{
                  'marketplace.preview.auctions.drops'
                    | t
                      : {
                          by: auction().dutch?.dropBy ?? 0,
                          every: auction().dutch?.everyMinutes ?? 0,
                          floor: auction().dutch?.floor ?? 0,
                        }
                }}
              </span>
            }
            @case ('UNITS') {
              <span class="block-title">
                {{
                  'marketplace.preview.auctions.unitsWin' | t: { n: auction().units?.count ?? 0 }
                }}
              </span>
              <ol class="slots">
                @for (slot of slots(); track $index) {
                  <li [class.own]="slot === 'MINE'" [class.taken]="slot === 'TAKEN'">
                    {{ $index + 1 }}
                  </li>
                }
              </ol>
              <span class="muted">
                {{ 'marketplace.preview.auctions.bidders' | t: { n: auction().bidders } }} ·
                {{ 'marketplace.preview.auctions.base' | t: { n: auction().base } }}
              </span>
            }
          }
        </div>

        <!-- Fixed-height action area: the buy button, the bid form and the locked form line up. -->
        <div class="action">
          @if (auction().mode === 'DUTCH') {
            <generic-button
              class="buy"
              variant="primary"
              [block]="true"
              [disabled]="(auction().dutch?.price ?? 0) > balance()"
              (click)="buy.emit()"
            >
              {{ 'marketplace.preview.auctions.buyAt' | t: { n: auction().dutch?.price ?? 0 } }}
            </generic-button>
          } @else {
            <!-- novalidate: the card shows its own rule messages. Enter is handled here because
               the kit button does not take the implicit submit. -->
            <form
              class="give"
              novalidate
              (submit)="$event.preventDefault(); send()"
              (keydown.enter)="$event.preventDefault(); send()"
            >
              <generic-input
                type="number"
                inputmode="numeric"
                [label]="'marketplace.preview.auctions.amountLabel' | t"
                [disabled]="locked()"
                [class.is-locked]="locked()"
                [hint]="hint()"
                [error]="error()"
                [value]="amount()"
                (valueChange)="amount.set($event)"
              />
              <generic-button
                type="submit"
                variant="primary"
                [block]="true"
                [disabled]="!canSend()"
              >
                {{
                  (auction().myBid
                    ? 'marketplace.preview.auctions.raise'
                    : 'marketplace.preview.auctions.bid'
                  ) | t
                }}
              </generic-button>
            </form>
          }
        </div>
      </div>
    </article>
  `,
  styleUrl: './market-preview-auction-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewAuctionCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly auction = input.required<PreviewAuction>();
  /** Available coins; raising a bid only holds the difference. */
  readonly balance = input.required<number>();
  readonly bid = output<number>();
  readonly buy = output();

  protected readonly String = String;
  /** Starts at the minimum allowed, so the action is ready; empty when nothing can be sent. */
  protected readonly amount = linkedSignal(() =>
    this.locked() || this.maxBid() < this.minBid() ? '' : String(this.minBid()),
  );

  protected readonly tone = computed(() => TYPE_TONES[this.auction().type]);

  /** Which blocks to draw: the final blind phase hides like a blind auction. */
  protected readonly view = computed(() =>
    this.auction().mode === 'VISIBLE' && this.auction().finalPhase ? 'FINAL' : this.auction().mode,
  );

  /** Mock history: the best bid and the two it beat, by the minimum increment. Amounts only. */
  protected readonly recentBids = computed(() => {
    const best = this.auction().bestBid ?? 0;
    const step = this.auction().minIncrement ?? 1;
    return [best, best - step, best - 2 * step].filter(amount => amount >= this.auction().base);
  });

  /** Dutch bar: how far the price already fell from its start toward the floor. */
  protected readonly dutchSpan = computed(
    () => (this.auction().dutch?.start ?? 0) - (this.auction().dutch?.floor ?? 0),
  );
  protected readonly dutchDone = computed(
    () => (this.auction().dutch?.start ?? 0) - (this.auction().dutch?.price ?? 0),
  );
  protected readonly nextPrice = computed(() =>
    Math.max(
      this.auction().dutch?.floor ?? 0,
      (this.auction().dutch?.price ?? 0) - (this.auction().dutch?.dropBy ?? 0),
    ),
  );

  /** Units: the winning places; taken by others, or the student's own when they are in. */
  protected readonly slots = computed(() => {
    const a = this.auction();
    const count = a.units?.count ?? 0;
    const taken = Math.min(count, a.bidders);
    const mine = this.myState() === 'IN';
    return Array.from({ length: count }, (_, index) =>
      mine && index === taken - 1 ? 'MINE' : index < taken ? 'TAKEN' : 'FREE',
    );
  });

  protected readonly myState = computed((): MyState => {
    const a = this.auction();
    if (!a.myBid) return 'NONE';
    if (a.mode === 'BLIND' || a.finalPhase) return 'SENT';
    if (a.mode === 'UNITS') return a.myBid >= (a.units?.cutoff ?? 0) ? 'IN' : 'OUT';
    return a.myBid >= (a.bestBid ?? 0) ? 'LEADING' : 'OUTBID';
  });
  protected readonly myTone = computed(() => MY_TONES[this.myState()]);

  /**
   * Lowest total the student may bid now. Visible: beat the best by the increment. Final blind
   * phase: the last visible best plus the increment. Blind: the base. Units: beat today's cutoff.
   * A raise must also go over the student's own bid.
   */
  protected readonly minBid = computed(() => {
    const a = this.auction();
    const own = (a.myBid ?? 0) + 1;
    switch (a.mode) {
      case 'VISIBLE':
        return Math.max(own, (a.bestBid ?? a.base) + (a.minIncrement ?? 1));
      case 'BLIND':
        return Math.max(own, a.base);
      case 'UNITS':
        return Math.max(own, a.base, (a.units?.cutoff ?? 0) + 1);
      case 'DUTCH':
        return a.dutch?.price ?? 0;
    }
  });
  /** A raise holds only the difference, so the cap is the coins on hand plus the current bid. */
  protected readonly maxBid = computed(() => this.balance() + (this.auction().myBid ?? 0));
  /** Final blind phase: only who already bid may raise (team draft rule). */
  protected readonly locked = computed(() => !!this.auction().finalPhase && !this.auction().myBid);

  protected readonly hint = computed(() => {
    this.i18n.lang();
    if (this.locked()) return '';
    if (this.maxBid() < this.minBid()) {
      return this.i18n.t('marketplace.preview.auctions.notEnough', { n: this.balance() });
    }
    return this.auction().myBid
      ? this.i18n.t('marketplace.preview.auctions.raiseHint', {
          n: this.minBid(),
          held: this.auction().myBid ?? 0,
        })
      : this.i18n.t('marketplace.preview.auctions.minHint', { n: this.minBid() });
  });

  protected readonly error = computed(() => {
    this.i18n.lang();
    const raw = this.amount().trim();
    if (raw === '' || this.locked()) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value < this.minBid()) {
      return this.i18n.t('marketplace.preview.auctions.errorMin', { n: this.minBid() });
    }
    if (value > this.maxBid()) {
      return this.i18n.t('marketplace.preview.auctions.errorMax', { n: this.maxBid() });
    }
    return '';
  });

  protected readonly canSend = computed(
    () => !this.locked() && this.amount().trim() !== '' && this.error() === '',
  );

  protected readonly shortTime = computed(() => {
    this.i18n.lang();
    return goalTimeLeft(this.i18n, this.auction().closesInHours);
  });

  protected send(): void {
    if (!this.canSend()) return;
    this.bid.emit(Number(this.amount()));
  }
}
