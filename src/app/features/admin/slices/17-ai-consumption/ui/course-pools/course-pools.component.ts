import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCard,
  GenericPagination,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { courseLabelOf, moneyOf } from '../../data-access/ai-consumption-format';
import { CoursePool } from '../../data-access/ai-consumption.models';

/** Prefix of the translation keys of the pools. */
const KEYS = 'admin.aiConsumption.users.pools';

/** Pools per page, in both views: the same ten rows as the tables of the screen. */
export const POOLS_PAGE_SIZE = 10;

/**
 * Presentational list of the course pools of the tab: per course, its total, its
 * allocated part and the part still available, plus a "Fijar total" action that names the course
 * it edits. It shows them as cards or as a table (list-views skill): the same data, actions and
 * order in both, switched with `GenericViewToggle`. The page owns the view, so it can keep it in
 * the URL. The pools come from the same answer as the rows (every course of the tab), so they are
 * paged ten at a time with the kit's pager, like the tables above.
 */
@Component({
  selector: 'app-course-pools',
  standalone: true,
  imports: [
    GenericButton,
    GenericCard,
    GenericPagination,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
  ],
  template: `
    <section class="pools" aria-labelledby="pools-title">
      <div class="pools-head">
        <h3 id="pools-title" class="pools-title">
          {{ 'admin.aiConsumption.users.pools.title' | t }}
        </h3>
        @if (pools().length > 0) {
          <generic-view-toggle
            size="compact"
            [mode]="view()"
            (modeChange)="viewChange.emit($event)"
            [groupLabel]="'admin.aiConsumption.users.pools.view.label' | t"
            [cardsLabel]="'admin.aiConsumption.users.pools.view.cards' | t"
            [cardsTitle]="'admin.aiConsumption.users.pools.view.cards' | t"
            [listLabel]="'admin.aiConsumption.users.pools.view.list' | t"
            [listTitle]="'admin.aiConsumption.users.pools.view.list' | t"
          />
        }
      </div>
      @if (pools().length === 0) {
        <p class="pools-empty">{{ 'admin.aiConsumption.users.pools.empty' | t }}</p>
      } @else if (view() === 'list') {
        <generic-table
          class="pools-table"
          rowKey="courseCohortId"
          [columns]="columns()"
          [rows]="rows()"
          [searchable]="false"
          [pageSize]="rows().length"
          [caption]="'admin.aiConsumption.users.pools.title' | t"
        >
          <ng-template genericTableCell="action" let-row>
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="disabled()"
              [ariaLabel]="row.actionLabel"
              (click)="onFixTotal(row.courseCohortId)"
            >
              {{ 'admin.aiConsumption.users.pools.setBudget' | t }}
            </generic-button>
          </ng-template>
        </generic-table>
      } @else {
        <div class="pools-grid">
          @for (pool of pagePools(); track pool.courseCohortId) {
            <generic-card class="pool-card" padding="sm" [attr.aria-label]="cardLabel(pool)">
              <div class="pool-head">
                <p class="pool-course">
                  {{ courseLabel(pool.courseCohortId) }}
                </p>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="disabled()"
                  (click)="onFixTotal(pool.courseCohortId)"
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
      <!-- A plain block, as the pager of the tables: it measures its own box to lay out its row. -->
      @if (pools().length > pageSize) {
        <div class="pools-pager">
          <generic-pagination
            [noun]="'admin.aiConsumption.users.pools.noun' | t"
            [page]="page()"
            [pageSize]="pageSize"
            [pageSizeOptions]="[]"
            [total]="pools().length"
            [navLabel]="'admin.aiConsumption.users.pager.nav' | t"
            [previousLabel]="'admin.aiConsumption.users.pager.previous' | t"
            [nextLabel]="'admin.aiConsumption.users.pager.next' | t"
            [pageLabel]="'admin.aiConsumption.users.pager.pageButton' | t"
            [showingLabel]="'admin.aiConsumption.users.pager.showing' | t"
            [ofLabel]="'admin.aiConsumption.users.pager.of' | t"
            (pageChange)="page.set($event)"
          />
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    /* Title on the left, the view switch on the right; the switch wraps under it when narrow. */
    .pools-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-block-end: 0.75rem;
    }
    .pools-title {
      margin: 0;
      font-size: var(--fs-ui);
      font-weight: 600;
    }
    .pools-pager {
      display: block;
      margin-block-start: var(--space-4);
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
      font-size: var(--fs-ui);
      font-weight: 600;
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
      font-size: var(--fs-ui);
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

  /** Pools of the courses of the tab. */
  readonly pools = input.required<CoursePool[]>();

  /** True while a total is being saved; the fix actions disable so no drawer crosses another. */
  readonly disabled = input(false);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** How the pools are shown: cards (the default) or a table. */
  readonly view = input<ViewMode>('cards');

  /** The ADMIN switched between cards and table. */
  readonly viewChange = output<ViewMode>();

  /** The ADMIN asked to fix the total of a specific course. */
  readonly fixTotalRequested = output<string>();

  protected readonly pageSize = POOLS_PAGE_SIZE;

  /** Zero-based page of the pools; back to the first one when other pools come in. */
  readonly page = linkedSignal<string, number>({
    source: () =>
      this.pools()
        .map(pool => pool.courseCohortId)
        .join('|'),
    computation: () => 0,
  });

  /** Pools of the page on screen, the same in both views. */
  readonly pagePools = computed<CoursePool[]>(() => {
    const start = this.page() * POOLS_PAGE_SIZE;
    return this.pools().slice(start, start + POOLS_PAGE_SIZE);
  });

  /** Columns of the table view; amounts align right like in the cards. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'course', header: this.t('courseColumn') },
      { key: 'total', header: this.t('total'), align: 'right' },
      { key: 'allocated', header: this.t('allocated'), align: 'right' },
      { key: 'available', header: this.t('available'), align: 'right' },
      { key: 'action', header: this.t('actions'), align: 'right' },
    ];
  });

  /** Rows of the table view: the same pools and order as the cards, with the labels written. */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.pagePools().map(pool => ({
      courseCohortId: pool.courseCohortId,
      course: this.courseLabel(pool.courseCohortId),
      total: this.totalCell(pool),
      allocated: this.allocatedCell(pool),
      available: this.availableCell(pool),
      action: '',
      actionLabel: this.cardLabel(pool),
    }));
  });

  /** Total of a course, printed in the locale of the user. */
  protected readonly totalCell = (pool: CoursePool): string =>
    moneyOf(pool.totalUsd, this.i18n.locale());

  /** Allocated part of a course, printed in the locale of the user. */
  protected readonly allocatedCell = (pool: CoursePool): string =>
    moneyOf(pool.allocatedUsd, this.i18n.locale());

  /** Available part of a course, printed in the locale of the user. */
  protected readonly availableCell = (pool: CoursePool): string =>
    moneyOf(pool.availableUsd, this.i18n.locale());

  /** Accessible label of a pool card or row action, naming the course it edits. */
  protected cardLabel(pool: CoursePool): string {
    return this.i18n.t('admin.aiConsumption.users.pools.setBudgetLabel', {
      id: this.courseLabel(pool.courseCohortId),
    });
  }

  /** Name of a course, or the "unnamed course" text; never its id. */
  protected courseLabel(courseId: string): string {
    return courseLabelOf(
      courseId,
      this.courseNames(),
      this.i18n.t('admin.aiConsumption.users.courseUnnamed'),
    );
  }

  /**
   * Asks the page to fix the total of a course. The table hands the cell value with the loose type
   * of every cell, so it is checked here.
   *
   * @param courseId course of the card or row.
   */
  protected onFixTotal(courseId: GenericTableRow[string]): void {
    if (typeof courseId === 'string' && courseId !== '') {
      this.fixTotalRequested.emit(courseId);
    }
  }

  private t(key: string): string {
    return this.i18n.t(`${KEYS}.${key}`);
  }
}
