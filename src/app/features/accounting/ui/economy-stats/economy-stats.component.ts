import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import type { MovementResource } from '../../data-access/accounting-movements';
import type { CourseAccounting } from '../../data-access/accounting.models';

const NUMBER = new Intl.NumberFormat('es-AR');

/**
 * Three-column strip with the lives, coins and XP of the student in one course.
 * Each column offers a shortcut to filter the movements by that resource.
 */
@Component({
  selector: 'app-economy-stats',
  imports: [GenericIcon, GenericProgress],
  template: `
    <section class="stats" aria-label="Resumen del curso">
      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="heart" [size]="14" />
            Vidas
          </span>
          <button type="button" class="link" (click)="filter.emit('lives')">
            Filtrar movimientos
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
        <p class="note">
          Tenés
          <b>{{ lifeItems() }}</b>
          {{ lifeItems() === 1 ? 'poción' : 'pociones' }} de vida en el inventario
        </p>
      </article>

      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="coin" [size]="14" />
            Monedas
          </span>
          <button type="button" class="link" (click)="filter.emit('coins')">
            Filtrar movimientos
          </button>
        </header>
        <p class="value gold">{{ coins() }}</p>
      </article>

      <article class="stat">
        <header>
          <span class="label">
            <generic-icon name="star" [size]="14" />
            XP
          </span>
        </header>
        @if (course().xpUnavailable) {
          <p class="value">-</p>
          <p class="note">XP no disponible por ahora.</p>
        } @else {
          <p class="value">
            {{ currentXp() }}
            <span class="of">/ {{ levelXp() }}</span>
          </p>
          <div
            class="bar"
            role="progressbar"
            aria-label="XP del nivel"
            [attr.aria-valuenow]="course().currentXp"
            aria-valuemin="0"
            [attr.aria-valuemax]="course().levelXp"
          >
            <span [style.width.%]="xpPercent()"></span>
          </div>
          <p class="note">
            <!-- The last level of the curve has no next one: its bar is drawn full. -->
            @if (course().currentXp < course().levelXp) {
              Nivel {{ course().level }} · faltan {{ missingXp() }} XP para el
              {{ course().level + 1 }}
            } @else {
              Nivel {{ course().level }} · nivel máximo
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

  protected readonly coins = computed(() => NUMBER.format(this.course().coins));
  protected readonly currentXp = computed(() => NUMBER.format(this.course().currentXp));
  protected readonly levelXp = computed(() => NUMBER.format(this.course().levelXp));
  protected readonly missingXp = computed(() =>
    NUMBER.format(Math.max(this.course().levelXp - this.course().currentXp, 0)),
  );

  protected readonly xpPercent = computed(() => {
    const { currentXp, levelXp } = this.course();
    return levelXp > 0 ? Math.min((currentXp / levelXp) * 100, 100) : 0;
  });

  /** Owned units of life items; the only life-related stock the inventory tracks. */
  protected readonly lifeItems = computed(() =>
    this.course()
      .unlockedItems.filter(item => item.kind === 'LIFE')
      .reduce((total, item) => total + item.quantity, 0),
  );
}
