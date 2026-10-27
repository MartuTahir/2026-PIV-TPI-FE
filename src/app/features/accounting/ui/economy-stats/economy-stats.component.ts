import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericProgress,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import type {
  MovementResource,
  MovementResourceFilter,
} from '../../data-access/accounting-movements';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/** Cells the strip shows: lives and coins, only the XP, or all three. */
export type EconomyStatsParts = 'all' | 'balance' | 'xp';

/**
 * One row with the lives, coins and XP of the student in one course (or part of them, see
 * `parts`). Lives and coins double as the filter of the movements: the cell of the active filter
 * is marked and its action clears it. Next to the coins, the reserved ones (held by auction bids
 * or purchases in progress) link to the auctions of the course. Only the XP (`parts="xp"`) is a kit card of its own, like
 * the other cards of the wallet, with the same icon and name as the lives and coins cells.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [
    TPipe,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    GenericXpBar,
    HelpHintComponent,
  ],
  template: `
    @if (parts() === 'xp') {
      <!-- A card of its own in the wallet: the total, the bar, the level and the latest XP. -->
      <generic-card class="xp-card">
        <div class="xp-body">
          <div class="xp-head">
            <span class="res-ico" aria-hidden="true">
              <generic-icon name="star" [size]="22" />
            </span>
            <h2 class="res-k">{{ 'accounting.stats.xp' | t }}</h2>
            <p class="res-num">{{ course().xpUnavailable ? '-' : totalXp() }}</p>
          </div>
          @if (course().xpUnavailable) {
            <p class="res-sub">{{ 'accounting.stats.xpUnavailable' | t }}</p>
          } @else {
            <generic-xp-bar
              [levelLabel]="'kit.level' | t"
              [currentXp]="course().currentXp"
              [levelXp]="course().levelXp"
              [level]="null"
              [xpLabel]="xpLabel()"
              [caption]="'accounting.stats.xp' | t"
            />
            <p class="res-sub">{{ levelLine() }}</p>
          }
          <div class="xp-recent">
            <h3 class="xp-recent-title">{{ 'accounting.stats.xpRecentTitle' | t }}</h3>
            <!-- Roadmap only reports the XP total of the course, not what added up to it. -->
            <generic-empty-state
              [title]="'accounting.stats.xpRecentEmptyTitle' | t"
              [description]="'accounting.stats.xpRecentUnavailable' | t"
            >
              <generic-icon icon name="inbox" [size]="28" />
            </generic-empty-state>
          </div>
        </div>
      </generic-card>
    } @else {
      <section class="strip" [attr.aria-label]="'accounting.stats.ariaLabel' | t">
        <article class="res coins" [class.active]="active() === 'coins'">
          <span class="res-ico" aria-hidden="true">
            <generic-item-icon kind="coin" [size]="26" />
          </span>
          <div class="res-top">
            <div class="res-name">
              <h3 class="res-k">{{ 'accounting.stats.coins' | t }}</h3>
              <app-help-hint [topic]="help.coins" />
            </div>
            <generic-button variant="link" size="sm" (click)="toggle('coins')">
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
              variant="link"
              size="sm"
              [routerLink]="['/marketplace/course', course().courseId, 'auctions']"
            >
              {{ 'accounting.stats.myAuctions' | t }}
            </a>
          </div>
          <p class="res-num">{{ reservedCoins() }}</p>
        </article>

        <article class="res lives" [class.active]="active() === 'lives'">
          <span class="res-ico" aria-hidden="true">
            <generic-item-icon kind="heart" [size]="26" />
          </span>
          <div class="res-top">
            <div class="res-name">
              <h3 class="res-k">{{ 'accounting.stats.lives' | t }}</h3>
              <app-help-hint [topic]="help.lives" />
            </div>
            <generic-button variant="link" size="sm" (click)="toggle('lives')">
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
          <article class="res xp">
            <span class="res-ico" aria-hidden="true">
              <generic-icon name="star" [size]="22" />
            </span>
            <div class="res-top">
              <h3 class="res-k">{{ 'accounting.stats.xp' | t }}</h3>
            </div>
            @if (course().xpUnavailable) {
              <div>
                <p class="res-num">-</p>
                <p class="res-sub">{{ 'accounting.stats.xpUnavailable' | t }}</p>
              </div>
            } @else {
              <div>
                <div class="res-v">
                  <span class="res-num">{{ totalXp() }}</span>
                  <generic-xp-bar
                    [levelLabel]="'kit.level' | t"
                    class="xp-bar"
                    [currentXp]="course().currentXp"
                    [levelXp]="course().levelXp"
                    [level]="null"
                    [xpLabel]="xpLabel()"
                    [caption]="'accounting.stats.xp' | t"
                  />
                </div>
                <p class="res-sub">{{ levelLine() }}</p>
              </div>
            }
          </article>
        }
      </section>
    }
  `,
  styleUrl: './economy-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyStatsComponent {
  readonly course = input.required<CourseAccounting>();
  /** Cells to show; the wallet puts the XP apart from lives and coins. */
  readonly parts = input<EconomyStatsParts>('all');
  /** Resource the movements are filtered by, so its cell is marked. */
  readonly active = input<MovementResourceFilter>('all');

  /** Emitted with the resource to filter the movements by, or `all` to clear the filter. */
  readonly filter = output<MovementResourceFilter>();

  /** Help of lives and coins. XP has none: Accounting does not handle it. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);
  /** Numbers follow the language the user picked. */
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));

  protected readonly coins = computed(() => this.number().format(this.course().coins));
  protected readonly reservedCoins = computed(() =>
    this.number().format(this.course().reservedCoins),
  );
  protected readonly totalXp = computed(() => this.number().format(this.course().totalXp));
  protected readonly missingXp = computed(() =>
    this.number().format(Math.max(this.course().levelXp - this.course().currentXp, 0)),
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

  /** Accessible name of the XP bar, in the active language. */
  protected readonly xpLabel = computed(() => {
    this.i18n.lang();
    const name = this.i18n.t('accounting.stats.xpBar');
    return (current: number, required: number): string =>
      `${name}: ${this.number().format(current)} / ${this.number().format(required)}`;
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
