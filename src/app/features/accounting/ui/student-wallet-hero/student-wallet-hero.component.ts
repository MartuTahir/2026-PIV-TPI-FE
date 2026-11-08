import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericIcon, GenericItemIcon } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/**
 * Highlighted card with the coins of the student in one course: the ones available, and the
 * reserved ones (held by auction bids or purchases in progress) when there are any. It leads to
 * the movements of coins and, next to the reserved coins, to the auctions that hold them. It only
 * draws what the page gives it.
 *
 * ui-review: GenericWallet is an inline chip of the size of its text, and this card needs the
 * balance as the largest figure of the screen, so the amount is drawn here with the kit's coin
 * icon and the retro face of the kit, larger than the figures of the strip of resources.
 */
@Component({
  selector: 'app-student-wallet-hero',
  imports: [TPipe, RouterLink, GenericButtonStyle, GenericIcon, GenericItemIcon, HelpHintComponent],
  template: `
    <section class="hero" [attr.aria-label]="'accounting.wallet.heroLabel' | t">
      <div class="available">
        <p class="course">{{ courseName() }}</p>
        <div class="name">
          <h2 class="label">{{ 'accounting.stats.coins' | t }}</h2>
          <app-help-hint [topic]="help.coins" />
        </div>
        <p class="amount">
          <generic-item-icon kind="coin" [size]="32" />
          <span class="num">{{ coinsText() }}</span>
        </p>
        <p class="note">{{ 'accounting.wallet.onlyHere' | t: { course: courseName() } }}</p>
      </div>

      @if (reservedCoins() > 0) {
        <div class="reserved">
          <span class="reserved-ico" aria-hidden="true">
            <generic-icon name="lock" [size]="22" />
          </span>
          <div class="reserved-body">
            <div class="name">
              <h2 class="label">{{ 'accounting.stats.reservedCoins' | t }}</h2>
              <app-help-hint [topic]="help.auctionCoins" />
            </div>
            <p class="num reserved-num">{{ reservedText() }}</p>
            <a genericButton variant="ghost" size="sm" [routerLink]="auctionsLink()">
              {{ 'accounting.stats.myAuctions' | t }}
            </a>
          </div>
        </div>
      }

      <a
        genericButton
        class="see"
        variant="primary"
        size="sm"
        [routerLink]="movementsLink()"
        [queryParams]="movementsParams()"
      >
        {{ 'accounting.wallet.seeMovements' | t }}
        <generic-icon name="arrow-right" [size]="16" />
      </a>
    </section>
  `,
  styleUrl: './student-wallet-hero.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentWalletHeroComponent {
  /** Name of the course the coins belong to. */
  readonly courseName = input.required<string>();
  /** Coins the student can spend. */
  readonly coins = input.required<number>();
  /** Coins held by auction bids or purchases in progress; the block is left out at zero. */
  readonly reservedCoins = input(0);
  /** Route of the movements of coins. */
  readonly movementsLink = input.required<string>();
  /** Query params of the movements of coins, with the course and the filter by coins. */
  readonly movementsParams = input<Params>({});
  /** Route of the auctions of the course, where the reserved coins are held. */
  readonly auctionsLink = input.required<readonly string[]>();

  /** Help of the available and the reserved coins, the same texts as the strip of resources. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly regionalFormat = inject(RegionalFormatService);

  /** Numbers follow the language the user picked. */
  protected readonly coinsText = computed(() => this.regionalFormat.number(this.coins()));
  protected readonly reservedText = computed(() =>
    this.regionalFormat.number(this.reservedCoins()),
  );
}
