import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { BreadcrumbService } from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PageComponent } from '../../../../../core/layout/page/page.component';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

@Component({
  selector: 'app-integrity-review-page',
  standalone: true,
  imports: [
    RouterLink,
    PageComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
    GenericSpinner,
    TheoryNavComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page
      focusTitle
      [title]="'integrity.title' | t"
      [subtitle]="'integrity.subtitle' | t"
      [backLink]="backTree()"
      [backLabel]="backLabel()"
    >
      <section class="review-page">
        @if (!cohortId()) {
          <app-theory-nav />
        }
        <div class="filter">
          <generic-select
            [label]="'integrity.challengeFilter' | t"
            [options]="challengeOptions()"
            [value]="service.challengeId()"
            (valueChange)="setChallenge($event)"
          />
        </div>
        @if (service.list.isLoading() && !service.list.value()) {
          <generic-spinner [label]="'integrity.loading' | t" />
        } @else if (service.list.error()) {
          <generic-empty-state
            [title]="'integrity.errorTitle' | t"
            [description]="'integrity.errorDescription' | t"
          >
            <generic-button variant="ghost" (click)="service.list.reload()">
              {{ 'integrity.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if ((service.list.value()?.items?.length ?? 0) === 0) {
          <generic-empty-state
            [title]="'integrity.emptyTitle' | t"
            [description]="'integrity.emptyDescription' | t"
          />
        } @else {
          <ul
            class="reviews"
            aria-label="{{ 'integrity.listLabel' | t }}"
            aria-busy="{{ service.list.isLoading() }}"
          >
            @for (item of service.list.value()?.items ?? []; track item.evaluationId) {
              <li>
                <generic-card padding="md">
                  <article>
                    <div class="review-head">
                      <h3>{{ challengeTitle(item.challengeId) }}</h3>
                      <generic-badge tone="neutral" appearance="outline">
                        {{ item.attemptLabel }}
                      </generic-badge>
                    </div>
                    <p class="student-name">
                      <strong>{{ 'integrity.studentNameLabel' | t }}</strong>
                      {{ studentDisplayName(item.studentName) }}
                    </p>
                    <p>
                      {{ countLabel('integrity.openAlerts', item.openFlags) }} ·
                      {{ countLabel('integrity.flaggedQuestions', item.flaggedQuestions) }}
                    </p>
                    <footer class="review-foot">
                      <time [attr.datetime]="item.submittedAt">
                        {{ formatDate(item.submittedAt) }}
                      </time>
                      <a
                        genericButton
                        variant="secondary"
                        size="sm"
                        [routerLink]="[item.evaluationId]"
                        queryParamsHandling="preserve"
                      >
                        {{ 'integrity.viewDetail' | t }}
                      </a>
                    </footer>
                  </article>
                </generic-card>
              </li>
            }
          </ul>
          @if (service.list.value(); as result) {
            <nav class="pagination" [attr.aria-label]="'integrity.pagination' | t">
              <generic-pagination
                [page]="service.page()"
                (pageChange)="service.page.set($event)"
                [pageSize]="service.size()"
                [pageSizeOptions]="[]"
                [total]="result.total"
                [noun]="'integrity.attemptsNoun' | t"
                [navLabel]="'integrity.pagination' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
              />
            </nav>
          }
        }
      </section>
    </app-page>
  `,
  styles: [
    `
      .review-page {
        display: grid;
        gap: var(--space-4);
      }
      .filter {
        max-width: 32rem;
      }
      .reviews {
        display: grid;
        gap: var(--space-3);
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .review-head {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
      }
      .student-name {
        font-weight: 600;
      }
      h3 {
        margin: 0;
      }
      article {
        display: grid;
        gap: var(--space-2);
      }
      p {
        margin: 0;
      }
      .review-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2) var(--space-4);
        flex-wrap: wrap;
      }
      .review-foot time {
        color: var(--tpi-text-secondary);
      }
    `,
  ],
})
export class IntegrityReviewPageComponent {
  protected readonly service = inject(IntegrityReviewService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly query = inject(ActivatedRoute).queryParamMap;
  /** The course the professor came from (`?cohortId=`); empty when the review is opened on its own. */
  protected readonly cohortId = toSignal(
    this.query.pipe(map(params => params.get('cohortId') ?? '')),
    {
      initialValue: '',
    },
  );
  /**
   * The challenge the review was opened from (`?challengeId=`), not the one the filter shows: the
   * filter only changes what the list holds, so the way back must not follow it.
   */
  private readonly originChallengeId = toSignal(
    this.query.pipe(map(params => params.get('challengeId') ?? '')),
    { initialValue: '' },
  );

  /**
   * Back to where the professor came from: the tracking of the challenge in that course, or the
   * corrections of the course. A tree, not a path: the tracking carries its course in the query.
   */
  protected readonly backTree = computed(() => {
    const cohortId = this.cohortId();
    if (!cohortId) return undefined;
    const challengeId = this.originChallengeId();
    return challengeId
      ? this.router.createUrlTree(['/challenges', challengeId, 'tracking'], {
          queryParams: { cohortId },
        })
      : this.router.createUrlTree(['/courses', cohortId, 'grades', 'corrections']);
  });

  protected readonly backLabel = computed(() =>
    this.i18n.t(this.originChallengeId() ? 'submissionTracking.title' : 'manualCorrection.title'),
  );

  constructor() {
    // Opened from a course, the crumb above the page goes back to where the professor came from: the
    // tracking of the challenge in that course, or the corrections of the course.
    inject(BreadcrumbService).bindParentCrumb(() => {
      const cohortId = this.cohortId();
      if (!cohortId) return null;
      const challengeId = this.originChallengeId();
      return challengeId
        ? {
            label: this.i18n.t('submissionTracking.title'),
            path: `/challenges/${challengeId}/tracking?cohortId=${cohortId}`,
          }
        : {
            label: this.i18n.t('manualCorrection.title'),
            path: `/courses/${cohortId}/grades/corrections`,
          };
    });
    // The service outlives the page: every visit says which course and challenge it is about.
    this.query.pipe(takeUntilDestroyed()).subscribe(params => {
      this.service.cohortId.set(params.get('cohortId') ?? '');
      this.service.challengeId.set(params.get('challengeId') ?? '');
      this.service.page.set(0);
    });
  }
  protected readonly challengeOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('integrity.challengeFilterAll') },
    ...[...this.service.filterTitles()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale())),
  ]);
  protected setChallenge(value: string): void {
    this.service.challengeId.set(value);
    this.service.page.set(0);
  }
  protected challengeTitle(challengeId: string | null): string {
    return this.service.titleOf(challengeId) ?? this.i18n.t('integrity.untitledChallenge');
  }
  protected countLabel(key: string, count: number): string {
    return this.i18n.t(`${key}.${count === 1 ? 'one' : 'many'}`, { count });
  }
  protected formatDate(value: string): string {
    return new Date(value).toLocaleString(this.i18n.locale());
  }
  protected studentDisplayName(value: string | null): string {
    const name = value?.trim();
    return name && name.length > 0 ? name : this.i18n.t('integrity.studentUnavailable');
  }
}
