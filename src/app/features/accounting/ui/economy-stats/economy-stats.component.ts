import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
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

/**
 * One row with the lives, coins and XP of the student in one course. Lives and coins double as
 * the filter of the movements: the cell of the active filter is marked and its action clears it.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [
    TPipe,
    GenericButton,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    GenericXpBar,
    HelpHintComponent,
  ],
  template: `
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
        <div>
          <p class="res-num">{{ coins() }}</p>
          <p class="res-sub">{{ 'accounting.stats.coinsHint' | t }}</p>
        </div>
      </article>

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
                class="xp-bar"
                [currentXp]="course().currentXp"
                [levelXp]="course().levelXp"
                [level]="null"
                [xpLabel]="xpLabel()"
                [caption]="'accounting.stats.xp' | t"
              />
            </div>
            <p class="res-sub">
              <!-- The last level of the curve has no next one: its bar is drawn full. -->
              @if (course().currentXp < course().levelXp) {
                {{
                  'accounting.stats.levelProgress'
                    | t: { level: course().level, missing: missingXp(), next: course().level + 1 }
                }}
              } @else {
                {{ 'accounting.stats.levelMax' | t: { level: course().level } }}
              }
            </p>
          </div>
        }
      </article>
    </section>
  `,
  styleUrl: './economy-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyStatsComponent {
  readonly course = input.required<CourseAccounting>();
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
  protected readonly totalXp = computed(() => this.number().format(this.course().totalXp));
  protected readonly missingXp = computed(() =>
    this.number().format(Math.max(this.course().levelXp - this.course().currentXp, 0)),
  );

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
