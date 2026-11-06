import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  GenericProgress,
} from '@2026-p4-fe/ui';

import type {
  MovementResource,
  MovementResourceFilter,
} from '../../data-access/accounting-movements';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/**
 * Cells the strip shows: all of them, only Accounting's (`balance`, without the XP), or only the
 * lives and the XP (`secondary`, for a screen that already shows the coins in a card of its own).
 */
export type EconomyStatsParts = 'all' | 'balance' | 'secondary';

/**
 * One row with the lives, coins and XP of the student in one course (`parts="balance"` leaves the
 * XP out). The three double as the filter of the movements: the cell of the active filter is
 * marked and its action clears it. Next to the coins, the reserved ones (held by auction bids or
 * purchases in progress) link to the auctions of the course. The XP is Roadmap's and the rest is
 * Accounting's, but the student reads them together, so they share the row and the list they
 * filter.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [
    TPipe,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    HelpHintComponent,
  ],
  template: `
    <section class="strip" [attr.aria-label]="'accounting.stats.ariaLabel' | t">
      @if (parts() !== 'secondary') {
        <article class="res coins" [class.active]="active() === 'coins'">
          <span class="res-ico" aria-hidden="true">
            <generic-item-icon kind="coin" [size]="26" />
          </span>
          <div class="res-top">
            <div class="res-name">
              <h3 class="res-k">{{ 'accounting.stats.coins' | t }}</h3>
              <app-help-hint [topic]="help.coins" />
            </div>
            <generic-button variant="secondary" size="sm" (click)="toggle('coins')">
              {{ filterLabel('coins') | t }}
            </generic-button>
          </div>
          <p class="res-num">{{ coins() }}</p>
        </article>

        <article class="res reserved">
          <span class="res-ico" aria-hidden="true">
            <generic-icon name="lock" [size]="22" />
          </span>
          <div class="res-top">
            <div class="res-name">
              <h3 class="res-k">{{ 'accounting.stats.reservedCoins' | t }}</h3>
              <app-help-hint [topic]="help.auctionCoins" />
            </div>
            <a
              genericButton
              variant="secondary"
              size="sm"
              [routerLink]="['/courses', course().courseId, 'market', 'auctions']"
            >
              {{ 'accounting.stats.myAuctions' | t }}
            </a>
          </div>
          <p class="res-num">{{ reservedCoins() }}</p>
        </article>
      }

      <article class="res lives" [class.active]="active() === 'lives'">
        <span class="res-ico" aria-hidden="true">
          <generic-item-icon kind="heart" [size]="26" />
        </span>
        <div class="res-top">
          <div class="res-name">
            <h3 class="res-k">{{ 'accounting.stats.lives' | t }}</h3>
            <app-help-hint [topic]="help.lives" />
          </div>
          <generic-button variant="secondary" size="sm" (click)="toggle('lives')">
            {{ filterLabel('lives') | t }}
          </generic-button>
        </div>
        <div class="res-v">
          <generic-progress
            [hearts]="true"
            [value]="course().lives"
            [max]="course().maxLives"
            [label]="'accounting.stats.lives' | t"
            size="sm"
          />
          <span class="res-num">{{ course().lives }}/{{ course().maxLives }}</span>
        </div>
      </article>

      @if (parts() !== 'balance') {
        <article class="res xp" [class.active]="active() === 'xp'">
          <span class="res-ico" aria-hidden="true">
            <generic-icon name="star" [size]="22" />
          </span>
          <div class="res-top">
            <div class="res-name">
              <h3 class="res-k">{{ 'accounting.stats.xp' | t }}</h3>
            </div>
            <generic-button variant="secondary" size="sm" (click)="toggle('xp')">
              {{ filterLabel('xp') | t }}
            </generic-button>
          </div>
          @if (course().xpUnavailable) {
            <div>
              <p class="res-num">-</p>
              <p class="res-sub">{{ 'accounting.stats.xpUnavailable' | t }}</p>
            </div>
          } @else {
            <!--
              ui-review: GenericXpBar renders the amount, the bar and its caption as one block, so
              the strip cannot place the amount beside the total and the level line beside the
              name. GenericProgress draws the same bar, and the amount goes through i18n.
            -->
            <div class="xp-body">
              <div class="res-v">
                <span class="res-num">{{ totalXp() }}</span>
                <span class="xp-amount">
                  <b>{{ currentXp() }}</b>
                  / {{ levelXp() }} {{ 'accounting.stats.xp' | t }}
                </span>
                <generic-progress
                  class="xp-bar"
                  size="sm"
                  [value]="course().currentXp"
                  [max]="course().levelXp"
                  [ariaLabel]="xpBarLabel()"
                />
              </div>
              <p class="res-sub xp-level">{{ levelLine() }}</p>
            </div>
          }
        </article>
      }
    </section>
  `,
  styleUrl: './economy-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyStatsComponent {
  readonly course = input.required<CourseAccounting>();
  /**
   * Cells to show; `balance` leaves the XP out, for a screen that only reads Accounting, and
   * `secondary` leaves the coins and the reserved coins out, for a screen that has its own card.
   */
  readonly parts = input<EconomyStatsParts>('all');
  /** Resource the movements are filtered by, so its cell is marked. */
  readonly active = input<MovementResourceFilter>('all');

  /** Emitted with the resource to filter the movements by, or `all` to clear the filter. */
  readonly filter = output<MovementResourceFilter>();

  /** Help of coins, reserved coins and lives. XP has none: Accounting does not handle it. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  /** Numbers follow the language the user picked. */

  protected readonly coins = computed(() => this.regionalFormat.number(this.course().coins));
  protected readonly reservedCoins = computed(() =>
    this.regionalFormat.number(this.course().reservedCoins),
  );
  protected readonly totalXp = computed(() => this.regionalFormat.number(this.course().totalXp));
  protected readonly missingXp = computed(() =>
    this.regionalFormat.number(Math.max(this.course().levelXp - this.course().currentXp, 0)),
  );

  /**
   * Level line under the XP bar. The last level of the curve has no next one: its bar is drawn
   * full and the line says it is the top level.
   */
  protected readonly levelLine = computed(() => {
    const { level, currentXp, levelXp } = this.course();
    this.i18n.lang();
    return currentXp < levelXp
      ? this.i18n.t('accounting.stats.levelProgress', {
          level,
          missing: this.missingXp(),
          next: level + 1,
        })
      : this.i18n.t('accounting.stats.levelMax', { level });
  });

  protected readonly currentXp = computed(() =>
    this.regionalFormat.number(this.course().currentXp),
  );
  protected readonly levelXp = computed(() => this.regionalFormat.number(this.course().levelXp));

  /** Accessible name of the XP bar, in the active language. */
  protected readonly xpBarLabel = computed(() => {
    this.i18n.lang();
    return `${this.i18n.t('accounting.stats.xpBar')}: ${this.currentXp()} / ${this.levelXp()}`;
  });

  protected filterLabel(resource: MovementResource): string {
    return this.active() === resource
      ? 'accounting.stats.clearFilter'
      : 'accounting.stats.filterMovements';
  }

  protected toggle(resource: MovementResource): void {
    this.filter.emit(this.active() === resource ? 'all' : resource);
  }
}
