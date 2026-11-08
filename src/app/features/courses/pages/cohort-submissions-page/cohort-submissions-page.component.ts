import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTablePaginationLabels,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { challengeSubmissions } from '../../data-access/cohort-grades.view';

/** Rows the table shows per page: the list standard. */
const TABLE_PAGE_SIZE = 10;

/**
 * "Entregas" of a course: one row per challenge with how many students submitted, passed and wait for
 * a correction, the most pending first, and the way into the submission tracking of each one. The
 * counts come from the same gradebook the grades tab reads, so they always agree with it.
 */
@Component({
  selector: 'app-cohort-submissions-page',
  imports: [
    ErrorStateComponent,
    GenericBadge,
    GenericEmptyState,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    PageComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page
      [title]="'courses.submissions.title' | t"
      [subtitle]="'courses.submissions.description' | t"
      [backLink]="gradesLink()"
      [backLabel]="'courses.routes.grades.title' | t"
    >
      <!-- Wrapped: app-page projects anything matching [actions] into its header, and the table binds [actions]. -->
      <div class="submissions">
        @switch (state()) {
          @case ('loading') {
            <generic-skeleton variant="text" [lines]="tablePageSize" />
          }
          @case ('error') {
            <app-error-state
              [title]="'courses.submissions.error.title' | t"
              [description]="'courses.submissions.error.description' | t"
              [retryLabel]="'common.actions.retry' | t"
              (retry)="gradebook.reload()"
            />
          }
          @case ('empty') {
            <generic-empty-state
              [title]="'courses.submissions.empty.title' | t"
              [description]="'courses.submissions.empty.description' | t"
            />
          }
          @default {
            <generic-table
              [caption]="'courses.submissions.caption' | t"
              [columns]="columns()"
              [rows]="tableRows()"
              rowKey="id"
              [pageSize]="tablePageSize"
              [paginationLabels]="paginationLabels()"
              [rangeLabel]="rangeLabel"
              [searchable]="true"
              [searchPlaceholder]="'courses.submissions.search' | t"
              [emptyMessage]="'courses.submissions.noMatch' | t"
              [actions]="actions()"
              [actionsHeader]="'courses.submissions.actions' | t"
              actionsMode="buttons"
              (actionClick)="open($event.row)"
              (rowClick)="open($event)"
            >
              <!-- The cell template gets the whole row, not the value of the cell. -->
              <ng-template genericTableCell="submitted" let-row>
                <generic-badge tone="primary" size="sm">{{ row['submitted'] }}</generic-badge>
              </ng-template>
              <ng-template genericTableCell="passed" let-row>
                <generic-badge tone="success" size="sm">{{ row['passed'] }}</generic-badge>
              </ng-template>
              <ng-template genericTableCell="pending" let-row>
                <generic-badge
                  [tone]="pendingTone(row)"
                  [appearance]="row['pending'] ? 'soft' : 'outline'"
                  size="sm"
                >
                  {{ row['pending'] }}
                </generic-badge>
              </ng-template>
            </generic-table>
          }
        }
      </div>
    </app-page>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .submissions {
      min-width: 0;
    }
  `,
})
export class CohortSubmissionsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly gradebook = inject(CohortGradesService).gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });

  readonly tablePageSize = TABLE_PAGE_SIZE;

  /** The paginator texts in the current language: the kit defaults are Spanish. */
  readonly paginationLabels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    return {
      noun: this.i18n.t('courses.submissions.noun'),
      showingLabel: this.i18n.t('common.pagination.showing'),
      ofLabel: this.i18n.t('common.pagination.of'),
      pageSizeLabel: this.i18n.t('common.pagination.pageSize'),
      navLabel: this.i18n.t('common.pagination.nav'),
      previousLabel: this.i18n.t('common.pagination.previous'),
      nextLabel: this.i18n.t('common.pagination.next'),
      pageLabel: this.i18n.t('common.pagination.page'),
    };
  });

  readonly rangeLabel = (range: { from: number; to: number; total: number }): string =>
    this.i18n.t('courses.submissions.range', range);

  /**
   * Back goes to the grades tab, where the submissions page is opened from: the parent crumb is the
   * course, because the course routes are siblings.
   */
  readonly gradesLink = computed(() => {
    const cohortId = this.cohortId();
    return cohortId ? '/courses/' + encodeURIComponent(cohortId) + '/grades' : undefined;
  });

  /** A failed load must not throw from `value()`; the error has its own state. */
  private readonly challenges = computed(() =>
    this.gradebook.hasValue() ? challengeSubmissions(this.gradebook.value()) : undefined,
  );

  readonly state = computed<'loading' | 'error' | 'empty' | 'ready'>(() => {
    const challenges = this.challenges();
    if (!challenges) {
      return this.gradebook.status() === 'error' ? 'error' : 'loading';
    }
    return challenges.length ? 'ready' : 'empty';
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.submissions.columns.${key}`);
    return [
      { key: 'challenge', header: header('challenge'), sortable: true },
      { key: 'type', header: header('type'), sortable: true, priority: 'secondary' },
      { key: 'submitted', header: header('submitted'), sortable: true, align: 'right' },
      { key: 'passed', header: header('passed'), sortable: true, align: 'right' },
      { key: 'pending', header: header('pending'), sortable: true, align: 'right' },
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'tracking', label: this.i18n.t('courses.submissions.tracking') }];
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.challenges() ?? []).map(challenge => ({
      id: challenge.challengeId,
      challenge: challenge.title,
      type: this.i18n.t(`courses.submissions.types.${challenge.contentType ?? 'unknown'}`),
      submitted: challenge.submitted,
      passed: challenge.passed,
      pending: challenge.pendingCorrection,
    }));
  });

  /** Pending corrections call for attention; none at all stays quiet. */
  pendingTone(row: GenericTableRow): 'gold' | 'neutral' {
    return row['pending'] ? 'gold' : 'neutral';
  }

  open(row: GenericTableRow): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/challenges', String(row['id']), 'tracking'], {
        queryParams: { cohortId },
      });
    }
  }
}
