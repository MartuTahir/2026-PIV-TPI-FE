import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { GenericCard } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { formatUsd } from '../../data-access/decimal-usd';
import { CoursePool } from '../../data-access/ai-consumption.models';

/**
 * Presentational list of the course pools of the current page of the users consumption screen:
 * one card per course with its total, its allocated part and the part still available. The pools
 * come from the same answer as the rows, so they always match what the page shows.
 */
@Component({
  selector: 'app-course-pools',
  standalone: true,
  imports: [GenericCard, TPipe],
  template: `
    <section class="pools" aria-labelledby="pools-title">
      <h3 id="pools-title" class="pools-title">
        {{ 'admin.aiConsumption.users.pools.title' | t }}
      </h3>
      @if (pools().length === 0) {
        <p class="pools-empty">{{ 'admin.aiConsumption.users.emptyDescription' | t }}</p>
      } @else {
        <div class="pools-grid">
          @for (pool of pools(); track pool.courseCohortId) {
            <article class="pool-card" [attr.aria-label]="poolLabel(pool)">
              <p class="pool-course">{{ poolLabel(pool) }}</p>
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
            </article>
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
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-surface);
    }
    .pool-course {
      margin: 0 0 0.5rem;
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

  /** Visible name of a course in the pool, from the directory when it is known. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  protected readonly totalCell = (pool: CoursePool): string =>
    courseCell(pool.totalUsd, $localeOf(this.i18n.lang()));
  protected readonly allocatedCell = (pool: CoursePool): string =>
    courseCell(pool.allocatedUsd, $localeOf(this.i18n.lang()));
  protected readonly availableCell = (pool: CoursePool): string =>
    courseCell(pool.availableUsd, $localeOf(this.i18n.lang()));

  /** Label of a course: its name, or an abbreviated id. */
  protected poolLabel(pool: CoursePool): string {
    const name = this.courseNames().get(pool.courseCohortId);
    if (name) {
      return name;
    }
    const id = pool.courseCohortId;
    return id.length <= 12 ? id : `${id.slice(0, 12)}…`;
  }
}

/** Locale of the pool amounts, from the active language. */
function $localeOf(lang: string): string {
  return lang === 'en' ? 'en-US' : 'es-AR';
}

/** Money of a course to print, from its exact string. */
function courseCell(amount: string, locale: string): string {
  return formatUsd(amount, locale);
}
