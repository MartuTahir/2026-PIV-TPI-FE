import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericModal,
  GenericIconName,
  ItemKind,
  Tone,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CodeFieldDirective } from '../../../../core/ui/code-field/code-field.directive';
import {
  StudentAuctionItem,
  StudentBidState,
} from '../../data-access/course-auctions-student.models';
import { ItemIcon, itemIconOf } from '../../data-access/item-icon';
import { DIGIT_CHAR, MARKET_FIELD_LENGTH } from '../../data-access/market-input-limits';
import { TYPE_KINDS, TYPE_TONES } from '../catalog-offer/catalog-offer-view';

const MY_TONES: Record<StudentBidState, string> = {
  NONE: 'neutral',
  LEADING: 'success',
  OUTBID: 'warning',
  SENT: 'primary',
};

const MY_ICONS: Record<StudentBidState, GenericIconName> = {
  NONE: 'users',
  LEADING: 'trophy',
  OUTBID: 'alert',
  SENT: 'check',
};

/**
 * Presentational card for an open auction in the student course market.
 * Composes institutional `GenericCard` with support for card grid and row list presentations.
 */
@Component({
  selector: 'app-student-auction-card',
  imports: [
    CodeFieldDirective,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericModal,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-card
      [class]="'auction-card tone-' + tone() + (layout() === 'row' ? ' is-row' : '')"
      padding="none"
      fill
      stack
    >
      <article [class]="'auction' + (layout() === 'row' ? ' is-row' : '')">
        <header class="art">
          <div class="art-frame">
            <generic-item-icon
              [kind]="itemKind()"
              [tier]="itemIcon().shape"
              [variant]="itemIcon().variant"
              [size]="layout() === 'row' ? 48 : 64"
            />
          </div>
          <div class="title">
            <h3 [title]="lotName()">
              <button
                genericButton
                variant="link"
                type="button"
                class="title-link"
                (click)="detailOpen.set(true)"
                [attr.aria-label]="
                  lotName() + ' - ' + ('marketplace.studentAuctions.details.open' | t)
                "
              >
                {{ lotName() }}
              </button>
            </h3>
            <generic-badge class="mode" size="sm" appearance="outline" tone="neutral">
              <span class="mode-content">
                <generic-icon [name]="auction().mode === 'VISIBLE' ? 'eye' : 'lock'" [size]="14" />
                {{ 'marketplace.studentAuctions.modes.' + auction().mode | t }}
              </span>
            </generic-badge>
            @if (lotDescription()) {
              <p class="muted effect" [title]="lotDescription()">{{ lotDescription() }}</p>
            }
          </div>
        </header>

        <div class="body">
          <dl class="figures">
            <div class="figure-box">
              <dt>{{ 'marketplace.studentAuctions.headline.' + view() | t }}</dt>
              <dd>
                @if (view() === 'VISIBLE') {
                  <span class="big">
                    <generic-item-icon kind="coin" [size]="layout() === 'row' ? 16 : 24" />
                    <span class="tpi-num">
                      {{ auction().bestBid ?? auction().baseAmount ?? 0 }}
                    </span>
                  </span>
                } @else {
                  <span class="big muted-big">
                    <generic-icon name="eye" [size]="16" />
                    {{ 'marketplace.studentAuctions.hiddenShort' | t }}
                  </span>
                }
              </dd>
            </div>
            <div class="figure-box">
              <dt>{{ 'marketplace.studentAuctions.closesLabel' | t }}</dt>
              <dd>
                <span
                  class="time tpi-num"
                  [class.urgent]="hoursLeft() < 24"
                  [class.last]="hoursLeft() <= 2"
                >
                  <generic-icon name="clock" [size]="layout() === 'row' ? 16 : 20" />
                  {{ shortTime() }}
                </span>
              </dd>
            </div>
          </dl>

          <div [class]="'state tone-state-' + myTone()" role="status">
            @if (locked()) {
              <span class="state-label">
                <generic-icon name="lock" [size]="16" />
                {{ 'marketplace.studentAuctions.lockedFinal' | t }}
              </span>
            } @else {
              <span class="state-label">
                <generic-icon [name]="myIcon()" [size]="16" rendering="line" />
                {{ stateLabelKey() | t }}
              </span>
              @if (myState() !== 'LEADING' && myBid(); as bid) {
                <span class="my-amount">
                  {{ 'marketplace.studentAuctions.myBid' | t }}:
                  <b class="tpi-num">
                    <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                    {{ bid }}
                  </b>
                </span>
              }
            }
          </div>

          @if (isFinalPhase()) {
            <p class="final-notice">{{ 'marketplace.studentAuctions.finalRule' | t }}</p>
          }

          @if (!locked()) {
            <div class="action">
              <span class="bid-label">{{ 'marketplace.studentAuctions.newBidLabel' | t }}</span>
              <div class="stepper">
                <button
                  genericButton
                  type="button"
                  class="step-btn step-down"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  [attr.aria-label]="'marketplace.studentAuctions.decreaseBid' | t"
                  [attr.aria-disabled]="!canDecrease()"
                  [disabled]="!canDecrease()"
                  (click)="adjustAmount(-1)"
                >
                  <generic-icon name="minus" [size]="16" />
                </button>
                <span class="amount-field">
                  <generic-item-icon
                    kind="coin"
                    [size]="layout() === 'row' ? 16 : 20"
                    aria-hidden="true"
                  />
                  <generic-input
                    name="bid-amount"
                    type="text"
                    inputmode="numeric"
                    class="tpi-num"
                    [class.auction-row-amount]="layout() === 'row'"
                    [appCodeField]="digitChar"
                    [maxlength]="bidLength"
                    [chars]="layout() === 'row' ? 8 : 6"
                    [label]="'marketplace.studentAuctions.amountLabel' | t"
                    [labelHidden]="true"
                    [ariaLabel]="'marketplace.studentAuctions.amountLabel' | t"
                    [value]="amount()"
                    [placeholder]="String(minBid())"
                    [disabled]="isSubmitting() || isClosed()"
                    (valueChange)="amount.set($event)"
                  />
                </span>
                <button
                  genericButton
                  type="button"
                  class="step-btn step-up"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  [attr.aria-label]="'marketplace.studentAuctions.increaseBid' | t"
                  [attr.aria-disabled]="!canIncrease()"
                  [disabled]="!canIncrease()"
                  (click)="adjustAmount(1)"
                >
                  <generic-icon name="plus" [size]="16" />
                </button>
              </div>
              <p class="min-hint">{{ minHint() }}</p>

              <div class="btn-group" [class.is-single]="!canShowWithdraw()">
                <button
                  genericButton
                  type="button"
                  class="bid-btn"
                  variant="gold"
                  [size]="layout() === 'row' ? 'sm' : 'md'"
                  block
                  [attr.aria-disabled]="!canSend() || isSubmitting()"
                  [disabled]="!canSend() || isSubmitting()"
                  (click)="sendBid()"
                >
                  {{
                    (myBid()
                      ? 'marketplace.studentAuctions.raise'
                      : 'marketplace.studentAuctions.bid'
                    ) | t
                  }}
                </button>
                @if (canShowWithdraw()) {
                  <button
                    genericButton
                    type="button"
                    class="withdraw-btn"
                    variant="ghost"
                    destructive
                    [size]="layout() === 'row' ? 'sm' : 'md'"
                    block
                    [attr.aria-disabled]="isSubmitting()"
                    [disabled]="isSubmitting()"
                    (click)="withdraw.emit()"
                  >
                    <generic-icon name="close" [size]="12" />
                    {{ 'marketplace.studentAuctions.withdraw' | t }}
                  </button>
                }
              </div>

              <div class="action-footer">
                <span class="action-hint" [class.error-hint]="!!error()" role="status">
                  {{ error() || hint() }}
                </span>
              </div>
            </div>
          }
        </div>
      </article>
    </generic-card>

    @if (detailOpen()) {
      <generic-modal
        [open]="detailOpen()"
        [title]="lotName()"
        [closeLabel]="'common.actions.close' | t"
        size="sm"
        (closed)="detailOpen.set(false)"
      >
        <div class="auction-detail-modal">
          <div class="detail-header">
            <generic-item-icon
              [kind]="itemKind()"
              [tier]="itemIcon().shape"
              [variant]="itemIcon().variant"
              [size]="36"
            />
            <div class="detail-titles">
              <generic-badge size="sm" appearance="outline" tone="gold">
                {{ 'marketplace.studentAuctions.modes.' + auction().mode | t }}
              </generic-badge>
              @if (lotDescription()) {
                <p class="detail-desc">{{ lotDescription() }}</p>
              }
            </div>
          </div>

          <dl class="detail-grid">
            <div class="detail-cell">
              <dt>{{ 'marketplace.studentAuctions.details.bestBidLabel' | t }}</dt>
              <dd>
                @if (view() === 'VISIBLE') {
                  <span class="gold tpi-num detail-val">
                    <generic-item-icon kind="coin" [size]="16" />
                    {{ auction().bestBid ?? auction().baseAmount ?? 0 }}
                  </span>
                } @else {
                  <span class="muted detail-val">
                    <generic-icon name="eye" [size]="14" />
                    {{ 'marketplace.studentAuctions.hiddenShort' | t }}
                  </span>
                }
              </dd>
            </div>
            <div class="detail-cell">
              <dt>{{ 'marketplace.studentAuctions.details.closesLabel' | t }}</dt>
              <dd>
                <span class="time tpi-num detail-val" [class.urgent]="hoursLeft() < 24">
                  <generic-icon name="clock" [size]="14" />
                  {{ shortTime() }}
                </span>
              </dd>
            </div>
            <div class="detail-cell">
              <dt>{{ 'marketplace.studentAuctions.details.baseAmountLabel' | t }}</dt>
              <dd class="tpi-num">
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                {{ auction().baseAmount ?? 0 }}
              </dd>
            </div>
            <div class="detail-cell">
              <dt>{{ 'marketplace.studentAuctions.details.minIncrementLabel' | t }}</dt>
              <dd class="tpi-num">
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                +{{ auction().minIncrement ?? 1 }}
              </dd>
            </div>
          </dl>

          <div [class]="'detail-mine tone-state-' + myTone()">
            <span class="detail-mine-label">
              {{ 'marketplace.studentAuctions.details.mySituationTitle' | t }}
            </span>
            <p class="detail-mine-value">
              <span class="state-label">
                {{ 'marketplace.studentAuctions.my.' + myState() | t }}
              </span>
              @if (myBid(); as bid) {
                <b class="tpi-num gold">
                  {{ 'marketplace.studentAuctions.details.myBidAmount' | t: { n: bid } }}
                </b>
              }
            </p>
          </div>

          <div class="detail-rules">
            <p class="detail-rule">
              {{
                (auction().mode === 'VISIBLE'
                  ? 'marketplace.studentAuctions.explain.VISIBLE'
                  : 'marketplace.studentAuctions.explain.BLIND'
                ) | t
              }}
            </p>
            @if (isFinalPhase()) {
              <p class="detail-rule final-notice">
                {{ 'marketplace.studentAuctions.finalRule' | t }}
              </p>
            }
          </div>
        </div>

        <div footer class="detail-footer">
          <generic-button variant="primary" size="sm" (click)="detailOpen.set(false)">
            {{ 'common.actions.close' | t }}
          </generic-button>
        </div>
      </generic-modal>
    }
  `,
  // Two sheets so each stays under the per-stylesheet budget.
  styleUrls: ['./student-auction-card.component.css', './student-auction-card.actions.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentAuctionCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly auction = input.required<StudentAuctionItem>();
  readonly myBid = input<number | undefined>(undefined);
  /** Coins the student has available, or `null` while unknown (loading or unavailable). */
  readonly balance = input.required<number | null>();
  readonly isSubmitting = input(false);
  readonly canWithdraw = input(true);
  readonly layout = input<'card' | 'row'>('card');

  readonly bid = output<number>();
  readonly withdraw = output<void>();

  readonly detailOpen = signal(false);

  protected readonly String = String;
  protected readonly digitChar = DIGIT_CHAR;
  protected readonly bidLength = MARKET_FIELD_LENGTH.bid;

  private readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected readonly amount = linkedSignal(() =>
    this.locked() || this.notEnough() ? '' : String(this.minBid()),
  );

  protected readonly lotName = computed(
    () => this.auction().lot?.name ?? this.auction().lot?.templateId ?? 'Item',
  );

  protected readonly lotDescription = computed(() => this.auction().lot?.description ?? '');

  protected readonly tone = computed((): Tone => {
    const itemType = this.auction().lot?.itemType;
    return itemType ? TYPE_TONES[itemType] : 'primary';
  });

  protected readonly itemKind = computed((): ItemKind => {
    const itemType = this.auction().lot?.itemType;
    return itemType ? TYPE_KINDS[itemType] : 'shield';
  });

  /** Icon frozen in the lot: its shape (the kit `tier`) and colour. */
  protected readonly itemIcon = computed((): ItemIcon => {
    const lot = this.auction().lot;
    return itemIconOf(lot?.itemType, lot, lot?.configuration);
  });

  protected readonly isFinalPhase = computed(() => {
    const a = this.auction();
    if (a.mode !== 'VISIBLE') return false;
    if (a.inFinalPhase) return true;
    const finalMinutes = a.finalPhaseMinutes ?? 0;
    if (finalMinutes <= 0 || !a.endsAt) return false;
    const diffMs = new Date(a.endsAt).getTime() - this.now();
    return diffMs > 0 && diffMs <= finalMinutes * 60_000;
  });

  protected readonly view = computed(() => {
    const a = this.auction();
    if (a.mode === 'BLIND') return 'BLIND';
    if (this.isFinalPhase()) return 'FINAL';
    return 'VISIBLE';
  });

  protected readonly hoursLeft = computed(() => {
    const ends = this.auction().endsAt;
    if (!ends) return 0;
    const diff = new Date(ends).getTime() - this.now();
    return Math.max(0, Math.ceil(diff / 3_600_000));
  });

  protected readonly shortTime = computed(() => {
    this.i18n.lang();
    const ends = this.auction().endsAt;
    if (!ends) return this.i18n.t('marketplace.studentAuctions.closed');
    const diff = new Date(ends).getTime() - this.now();
    if (diff <= 0) return this.i18n.t('marketplace.studentAuctions.closed');
    const mins = Math.ceil(diff / 60_000);
    if (mins < 60) {
      return this.i18n.t('marketplace.studentAuctions.minutesLeft', { count: mins });
    }
    const hours = Math.ceil(diff / 3_600_000);
    if (hours < 48) {
      return this.i18n.t('marketplace.studentAuctions.hoursLeft', { count: hours });
    }
    const days = Math.ceil(diff / 86_400_000);
    return this.i18n.t('marketplace.studentAuctions.daysLeft', { count: days });
  });

  protected readonly myState = computed((): StudentBidState => {
    const a = this.auction();
    const own = this.myBid();
    if (!own) return 'NONE';
    if (a.mode === 'BLIND' || this.isFinalPhase()) return 'SENT';
    if (a.bestBid != null && own >= a.bestBid) return 'LEADING';
    return 'OUTBID';
  });

  protected readonly myTone = computed(() => MY_TONES[this.myState()]);
  protected readonly myIcon = computed(() => MY_ICONS[this.myState()]);

  protected readonly minBid = computed(() => {
    const a = this.auction();
    const own = (this.myBid() ?? 0) + 1;
    const base = a.baseAmount ?? 1;
    if (a.mode === 'VISIBLE') {
      const step = a.minIncrement ?? 1;
      if (a.bestBid != null) {
        return Math.max(own, a.bestBid + step);
      }
      return Math.max(own, base);
    }
    return Math.max(own, base);
  });

  /**
   * The highest total the balance covers, or `null` while the balance is unknown: then the card
   * does not judge the amount (a 0 it does not know would read as "not enough"), and the server
   * still refuses a bid the balance cannot hold.
   */
  protected readonly maxBid = computed(() => {
    const balance = this.balance();
    return balance === null ? null : balance + (this.myBid() ?? 0);
  });

  private readonly notEnough = computed(() => {
    const max = this.maxBid();
    return max !== null && max < this.minBid();
  });

  protected readonly locked = computed(() => this.isFinalPhase() && !this.myBid());

  /** The list has less room, so it words the state and the help texts shorter than the card. */
  protected readonly stateLabelKey = computed(() =>
    this.layout() === 'row' && this.myState() === 'NONE'
      ? 'marketplace.studentAuctions.my.NONE_SHORT'
      : 'marketplace.studentAuctions.my.' + this.myState(),
  );

  protected readonly minHint = computed(() => {
    this.i18n.lang();
    const n = this.minBid();
    const key = this.layout() === 'row' ? 'minHintShort' : 'minHint';
    return n === 1
      ? this.i18n.t('marketplace.studentAuctions.' + key + 'One')
      : this.i18n.t('marketplace.studentAuctions.' + key, { n });
  });

  /** Why the student cannot bid or, with a valid amount, what the bid takes from the balance. */
  protected readonly hint = computed(() => {
    this.i18n.lang();
    if (this.locked()) return '';
    if (this.isClosed()) return this.i18n.t('marketplace.studentAuctions.closed');
    if (this.notEnough()) {
      return this.i18n.t('marketplace.studentAuctions.notEnough', { n: this.balance() ?? 0 });
    }
    const raw = this.amount().trim();
    if (raw === '' || this.error()) return '';
    const total = Number(raw);
    const held = this.myBid();
    if (held) {
      const extra = total - held;
      return extra === 1
        ? this.i18n.t('marketplace.studentAuctions.raiseActiveOne')
        : this.i18n.t('marketplace.studentAuctions.raiseActive', { extra });
    }
    const key = this.layout() === 'row' ? 'bidActiveShort' : 'bidActive';
    return total === 1
      ? this.i18n.t('marketplace.studentAuctions.' + key + 'One')
      : this.i18n.t('marketplace.studentAuctions.' + key, { total });
  });

  protected readonly error = computed(() => {
    this.i18n.lang();
    const raw = this.amount().trim();
    if (raw === '' || this.locked()) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value < this.minBid()) {
      return this.i18n.t('marketplace.studentAuctions.errorMin', { n: this.minBid() });
    }
    const max = this.maxBid();
    if (max !== null && value > max) {
      return this.i18n.t('marketplace.studentAuctions.errorMax', { n: max });
    }
    return '';
  });

  protected readonly isClosed = computed(
    () => this.hoursLeft() <= 0 || this.auction().status !== 'OPEN',
  );

  protected readonly canShowWithdraw = computed(
    () =>
      this.auction().mode === 'BLIND' && !!this.myBid() && this.canWithdraw() && !this.isClosed(),
  );

  protected readonly canSend = computed(
    () =>
      !this.isClosed() &&
      !this.locked() &&
      !this.isSubmitting() &&
      this.amount().trim() !== '' &&
      this.error() === '',
  );

  /** A visible auction moves by its configured increment; a blind one has none, so by one coin. */
  private readonly step = computed(() => {
    const a = this.auction();
    return a.mode === 'VISIBLE' ? Math.max(1, a.minIncrement ?? 1) : 1;
  });

  private readonly stepperEnabled = computed(
    () => !this.isSubmitting() && !this.isClosed() && !this.notEnough(),
  );

  protected readonly canDecrease = computed(() => {
    const raw = this.amount().trim();
    return this.stepperEnabled() && raw !== '' && Number(raw) > this.minBid();
  });

  protected readonly canIncrease = computed(() => {
    const raw = this.amount().trim();
    const max = this.maxBid();
    return this.stepperEnabled() && (raw === '' || max === null || Number(raw) < max);
  });

  protected adjustAmount(direction: 1 | -1): void {
    const raw = this.amount().trim();
    const min = this.minBid();
    const max = this.maxBid() ?? Number.MAX_SAFE_INTEGER;
    const next = raw === '' ? min : Number(raw) + direction * this.step();
    this.amount.set(String(Math.min(max, Math.max(min, next))));
  }

  protected sendBid(): void {
    if (!this.canSend()) return;
    this.bid.emit(Number(this.amount()));
  }
}
