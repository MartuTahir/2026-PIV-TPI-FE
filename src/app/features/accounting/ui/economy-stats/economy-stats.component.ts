import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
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
  WalletMovement,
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
 * is marked and its action clears it. Only the XP (`parts="xp"`) is a kit card of its own, like
 * the other cards of the wallet, with the same icon and name as the lives and coins cells.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [
    TPipe,
    GenericButton,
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
            @if (recentXp().length > 0) {
              <ul class="xp-rows">
                @for (movement of recentXp(); track movement.id) {
                  <li class="xp-row">
                    <span class="xp-row-amount" [class.negative]="movement.amount < 0">
                      {{ signedXp(movement.amount) }}
                    </span>
                    <span class="xp-row-title">{{ movement.title }}</span>
                    <span class="xp-row-when">{{ day(movement.occurredAt) }}</span>
                  </li>
                }
              </ul>
            } @else {
              <!-- No detail is not "no XP": a failed read of Roadmap says so in its own words. -->
              <generic-empty-state
                [title]="'accounting.stats.xpRecentEmptyTitle' | t"
                [description]="
                  (xpDetailUnavailable()
                    ? 'accounting.stats.xpRecentUnavailable'
                    : 'accounting.stats.xpRecentEmpty'
                  ) | t
                "
              >
                <generic-icon icon name="inbox" [size]="28" />
              </generic-empty-state>
            }
          </div>
        </div>
      </generic-card>
    } @else {
      <section class="strip" [attr.aria-label]="'accounting.stats.ariaLabel' | t">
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
  /** Latest XP movements of the course, newest first; only the XP card lists them. */
  readonly recentXp = input<readonly WalletMovement[]>([]);
  /** True when Roadmap could not be read: the card says it has no detail, not that there is none. */
  readonly xpDetailUnavailable = input(false);

  /** Emitted with the resource to filter the movements by, or `all` to clear the filter. */
  readonly filter = output<MovementResourceFilter>();

  /** Help of lives and coins. XP has none: Accounting does not handle it. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);
  /** Numbers follow the language the user picked. */
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));

  protected readonly coins = computed(() => this.number().format(this.course().coins));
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

  /** Day and month a movement happened on, e.g. `14/10`. The card has no room for the time. */
  private readonly dayFormat = computed(
    () => new Intl.DateTimeFormat(this.i18n.locale(), { day: '2-digit', month: '2-digit' }),
  );

  protected day(occurredAt: Date): string {
    return this.dayFormat().format(occurredAt);
  }

  /** XP of a movement with its sign, e.g. `+50 XP` or `−30 XP`; a correction can subtract. */
  protected signedXp(amount: number): string {
    const sign = amount > 0 ? '+' : amount < 0 ? '−' : '';
    return `${sign}${this.number().format(Math.abs(amount))} ${this.i18n.t('accounting.stats.xp')}`;
  }

  protected filterLabel(resource: MovementResource): string {
    return this.active() === resource
      ? 'accounting.stats.clearFilter'
      : 'accounting.stats.filterMovements';
  }

  protected toggle(resource: MovementResource): void {
    this.filter.emit(this.active() === resource ? 'all' : resource);
  }
}
