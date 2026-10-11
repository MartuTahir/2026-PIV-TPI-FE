import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import type { MovementResource } from '../../data-access/accounting-movements';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Three-column strip with the lives, coins and XP of the student in one course.
 * Each column offers a shortcut to filter the movements by that resource.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [TPipe, GenericIcon, GenericProgress],
  template: `
    <section class="stats" [attr.aria-label]="'accounting.stats.ariaLabel' | t">
      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="heart" [size]="14" />
            {{ 'accounting.stats.lives' | t }}
          </span>
          <button type="button" class="link" (click)="filter.emit('lives')">
            {{ 'accounting.stats.filterMovements' | t }}
          </button>
        </header>
        <div class="hearts">
          <generic-progress
            [hearts]="true"
            [value]="course().lives"
            [max]="course().maxLives"
            size="sm"
          />
          <span class="value">{{ course().lives }}/{{ course().maxLives }}</span>
        </div>
      </article>

      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="coin" [size]="14" />
            {{ 'accounting.stats.coins' | t }}
          </span>
          <button type="button" class="link" (click)="filter.emit('coins')">
            {{ 'accounting.stats.filterMovements' | t }}
          </button>
        </header>
        <p class="value gold">{{ coins() }}</p>
      </article>

      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="star" [size]="14" />
            {{ 'accounting.stats.xp' | t }}
          </span>
        </header>
        @if (course().xpUnavailable) {
          <p class="value">-</p>
          <p class="note">{{ 'accounting.stats.xpUnavailable' | t }}</p>
        } @else {
          <p class="value">
            {{ currentXp() }}
            <span class="of">/ {{ levelXp() }}</span>
          </p>
          <div
            class="bar"
            role="progressbar"
            [attr.aria-label]="'accounting.stats.xpBar' | t"
            [attr.aria-valuenow]="course().currentXp"
            aria-valuemin="0"
            [attr.aria-valuemax]="course().levelXp"
          >
            <span [style.width.%]="xpPercent()"></span>
          </div>
          <p class="note">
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
        }
      </article>
    </section>
  `,
  styleUrl: './economy-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyStatsComponent {
  readonly course = input.required<CourseAccounting>();

  /** Emitted when "Filtrar movimientos" of a column is pressed. */
  readonly filter = output<MovementResource>();

  private readonly i18n = inject(I18nPort);
  /** Numbers follow the language the user picked. */
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));

  protected readonly coins = computed(() => this.number().format(this.course().coins));
  protected readonly currentXp = computed(() => this.number().format(this.course().currentXp));
  protected readonly levelXp = computed(() => this.number().format(this.course().levelXp));
  protected readonly missingXp = computed(() =>
    this.number().format(Math.max(this.course().levelXp - this.course().currentXp, 0)),
  );

  protected readonly xpPercent = computed(() => {
    const { currentXp, levelXp } = this.course();
    return levelXp > 0 ? Math.min((currentXp / levelXp) * 100, 100) : 0;
  });
}
