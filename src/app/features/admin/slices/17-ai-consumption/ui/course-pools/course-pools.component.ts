import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  CONSUMPTION_UUID_VISIBLE,
  abbreviateUuid,
  moneyOf,
} from '../../data-access/ai-consumption-format';
import { CoursePool } from '../../data-access/ai-consumption.models';

/**
 * Presentational list of the course pools of the current page: one card per course with its
 * total, its allocated part and the part still available, plus a "Fijar total" action that names
 * the course it edits. The pools come from the same answer as the rows, so they always match
 * what the page shows.
 */
@Component({
  selector: 'app-course-pools',
  standalone: true,
  imports: [GenericButton, GenericCard, TPipe],
  template: `
    <section class="pools" aria-labelledby="pools-title">
      <h3 id="pools-title" class="pools-title">
        {{ 'admin.aiConsumption.users.pools.title' | t }}
      </h3>
      @if (pools().length === 0) {
        <p class="pools-empty">{{ 'admin.aiConsumption.users.pools.empty' | t }}</p>
      } @else {
        <div class="pools-grid">
          @for (pool of pools(); track pool.courseCohortId) {
            <generic-card class="pool-card" padding="sm" [attr.aria-label]="cardLabel(pool)">
              <div class="pool-head">
                <p class="pool-course" [attr.title]="pool.courseCohortId">
                  {{ courseLabel(pool.courseCohortId) }}
                </p>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="disabled()"
                  (click)="fixTotal(pool)"
                >
                  {{ 'admin.aiConsumption.users.pools.setBudget' | t }}
                </generic-button>
              </div>
              <dl class="pool-values">
                <div>
                  <dt>{{ 'admin.aiConsumption.users.pools.total' | t }}</dt>
                  <dd>{{ totalCell(pool) }}</dd>
                </div>
                <div>
                  <dt>{{ 'admin.aiConsumption.users.pools.allocated' | t }}</dt>
                  <dd>{{ allocatedCell(pool) }}</dd>
                </div>
                <div>
                  <dt>{{ 'admin.aiConsumption.users.pools.available' | t }}</dt>
                  <dd>{{ availableCell(pool) }}</dd>
                </div>
              </dl>
            </generic-card>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .pools-title {
      margin: 0 0 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
    }
    .pools-empty {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .pools-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
      gap: 0.75rem;
    }
    .pool-card {
      display: grid;
      gap: 0.5rem;
    }
    .pool-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .pool-course {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
    }
    .pool-values {
      display: grid;
      gap: 0.25rem;
      margin: 0;
    }
    .pool-values div {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.875rem;
    }
    .pool-values dt {
      color: var(--tpi-text-secondary);
    }
    .pool-values dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePoolsComponent {
  private readonly i18n = inject(I18nPort);

  /** Pools of the courses of the current page. */
  readonly pools = input.required<CoursePool[]>();

  /** True while a total is being saved; the fix actions disable so no drawer crosses another. */
  readonly disabled = input(false);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** The ADMIN asked to fix the total of a specific course. */
  readonly fixTotalRequested = output<string>();

  /** Total of a course, printed in the locale of the user. */
  protected readonly totalCell = (pool: CoursePool): string =>
    moneyOf(pool.totalUsd, this.i18n.locale());

  /** Allocated part of a course, printed in the locale of the user. */
  protected readonly allocatedCell = (pool: CoursePool): string =>
    moneyOf(pool.allocatedUsd, this.i18n.locale());

  /** Available part of a course, printed in the locale of the user. */
  protected readonly availableCell = (pool: CoursePool): string =>
    moneyOf(pool.availableUsd, this.i18n.locale());

  /** Accessible label of a pool card, naming the course it edits. */
  protected cardLabel(pool: CoursePool): string {
    return this.i18n.t('admin.aiConsumption.users.pools.setBudgetLabel', {
      id: this.courseLabel(pool.courseCohortId),
    });
  }

  /** Label of a course: its resolved name, or an abbreviated id. */
  protected courseLabel(courseId: string): string {
    return this.courseNames().get(courseId) ?? abbreviateUuid(courseId, CONSUMPTION_UUID_VISIBLE);
  }

  /** Asks the page to fix the total of the course of this card. */
  protected fixTotal(pool: CoursePool): void {
    this.fixTotalRequested.emit(pool.courseCohortId);
  }
}
