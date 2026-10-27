import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import {
  IntegrityReviewRow,
  IntegrityReviewTableComponent,
} from '../../ui/integrity-review-table/integrity-review-table.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
import { windowFitHeight } from '../../ui/window-fit';

/** UI preference: the view of the integrity queue the professor chose last (`list-views` skill). */
export const INTEGRITY_VIEW_KEY = 'tpi.view.challenges.integrityReview';

/** The view saved last; cards by default, since each attempt reads as a unit to open. */
const savedViewMode = (): ViewMode => {
  try {
    return localStorage.getItem(INTEGRITY_VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
};

@Component({
  selector: 'app-integrity-review-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
    GenericSpinner,
    GenericTitle,
    GenericViewToggle,
    IntegrityReviewTableComponent,
    TheoryNavComponent,
    TPipe,
  ],
  host: { 'data-fit-viewport': '' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="review-page" [style.height.px]="frameHeight()">
      <app-theory-nav />
      <header>
        <generic-title [level]="2">{{ 'integrity.title' | t }}</generic-title>
        <p>{{ 'integrity.subtitle' | t }}</p>
      </header>
      <div class="toolbar">
        <generic-select
          class="filter"
          [label]="'integrity.challengeFilter' | t"
          [options]="challengeOptions()"
          [value]="service.challengeId()"
          (valueChange)="setChallenge($event)"
        />
        <generic-view-toggle
          class="view-toggle"
          size="control"
          [mode]="viewMode()"
          (modeChange)="setViewMode($event)"
          [groupLabel]="'integrity.view.label' | t"
          [cardsLabel]="'integrity.view.cards' | t"
          [cardsTitle]="'integrity.view.cardsTitle' | t"
          [listLabel]="'integrity.view.list' | t"
          [listTitle]="'integrity.view.listTitle' | t"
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
        <div class="results">
          <div class="results-scroll" [attr.aria-busy]="service.list.isLoading()">
            @if (viewMode() === 'list') {
              <app-integrity-review-table [caption]="'integrity.listLabel' | t" [items]="rows()" />
            } @else {
              <ul class="reviews" aria-label="{{ 'integrity.listLabel' | t }}">
                @for (item of service.list.value()?.items ?? []; track item.evaluationId) {
                  <li>
                    <generic-card padding="md">
                      <article class="review">
                        <div class="review-head">
                          <h3>{{ challengeTitle(item.challengeId) }}</h3>
                          <generic-badge tone="neutral" appearance="outline" size="sm">
                            {{ item.attemptLabel }}
                          </generic-badge>
                        </div>
                        <p class="student">
                          <span class="student-label">{{ 'integrity.studentNameLabel' | t }}</span>
                          @if (studentName(item.studentName); as name) {
                            <span class="student-name">{{ name }}</span>
                          } @else {
                            <span class="student-missing">
                              {{ 'integrity.studentUnavailable' | t }}
                            </span>
                          }
                        </p>
                        <div class="review-counts">
                          <generic-badge tone="gold" appearance="soft" size="sm">
                            {{ countLabel('integrity.openAlerts', item.openFlags) }}
                          </generic-badge>
                          <span>
                            {{ countLabel('integrity.flaggedQuestions', item.flaggedQuestions) }}
                          </span>
                        </div>
                        <footer class="review-foot">
                          <time [attr.datetime]="item.submittedAt">
                            {{ formatDate(item.submittedAt) }}
                          </time>
                          <a
                            genericButton
                            variant="secondary"
                            size="sm"
                            [routerLink]="[item.evaluationId]"
                            [attr.aria-label]="
                              'integrityResolution.actionOn'
                                | t
                                  : {
                                      action: ('integrity.viewDetail' | t),
                                      subject:
                                        studentName(item.studentName) ??
                                        formatDate(item.submittedAt),
                                    }
                            "
                          >
                            {{ 'integrity.viewDetail' | t }}
                          </a>
                        </footer>
                      </article>
                    </generic-card>
                  </li>
                }
              </ul>
            }
          </div>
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
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      /* Fixed to what the window leaves: tabs, title and filters on top, the results fill the rest. */
      .review-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto auto auto minmax(0, 1fr);
        gap: var(--space-4);
        min-height: 24rem;
        /* A fallback: on a low window or at 200 % zoom, what does not fit is still reachable. */
        overflow-y: auto;
      }
      header p {
        margin: 0;
      }
      .toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--space-3) var(--space-4);
      }
      .filter {
        flex: 0 1 32rem;
        min-width: 0;
      }
      .view-toggle {
        flex: 0 0 auto;
        margin-left: auto;
      }
      /* The attempts scroll on top and the pager stays pinned to the bottom, whatever the page holds. */
      .results {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        min-height: 0;
      }
      .results-scroll {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
      }
      .pagination {
        flex: none;
        margin-top: auto;
        padding-block: var(--space-2);
        border-top: 1px solid var(--tpi-border);
      }
      .pagination > generic-pagination {
        display: block;
        width: 100%;
        min-width: 0;
      }
      .reviews {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
        gap: var(--space-3);
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .reviews generic-card {
        display: block;
        height: 100%;
      }
      .review {
        display: grid;
        gap: var(--space-2);
        height: 100%;
        align-content: start;
      }
      .review-head,
      .review-counts {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        flex-wrap: wrap;
      }
      h3 {
        margin: 0;
        font-size: var(--fs-body);
      }
      p {
        margin: 0;
      }
      .student-label {
        margin-inline-end: var(--space-1);
        color: var(--tpi-text-secondary);
      }
      .student-name {
        font-weight: 600;
      }
      .student-missing,
      .review-counts span {
        color: var(--tpi-text-secondary);
      }
      .review-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2) var(--space-4);
        flex-wrap: wrap;
        margin-top: var(--space-2);
      }
      .review-foot time {
        color: var(--tpi-text-secondary);
        font-variant-numeric: tabular-nums;
      }
    `,
  ],
})
export class IntegrityReviewPageComponent {
  protected readonly service = inject(IntegrityReviewService);
  private readonly i18n = inject(I18nPort);
  /** The queue takes what the window leaves, so the pager stays at the bottom however many attempts. */
  protected readonly frameHeight = windowFitHeight();
  /** Cards or table; the choice is remembered for the next visit. */
  protected readonly viewMode = signal<ViewMode>(savedViewMode());

  /** The attempts of the page as table rows, with their texts worked out. */
  protected readonly rows = computed((): readonly IntegrityReviewRow[] => {
    this.i18n.lang();
    return (this.service.list.value()?.items ?? []).map(item => {
      const student = this.studentName(item.studentName);
      const submittedLabel = this.formatDate(item.submittedAt);
      return {
        evaluationId: item.evaluationId,
        challenge: this.challengeTitle(item.challengeId),
        attempt: item.attemptLabel,
        student,
        openAlerts: this.countLabel('integrity.openAlerts', item.openFlags),
        flaggedQuestions: this.countLabel('integrity.flaggedQuestions', item.flaggedQuestions),
        submittedAt: item.submittedAt,
        submittedLabel,
        reviewLabel: this.i18n.t('integrityResolution.actionOn', {
          action: this.i18n.t('integrity.viewDetail'),
          subject: student ?? submittedLabel,
        }),
      };
    });
  });

  /**
   * Shows the cards or the table, and remembers the choice.
   * @param mode the chosen view
   */
  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(INTEGRITY_VIEW_KEY, mode);
    } catch {
      // The preference is a convenience: without storage the default view is used.
    }
  }
  protected readonly challengeOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('integrity.challengeFilterAll') },
    ...[...this.service.challengeTitles()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale())),
  ]);
  protected setChallenge(value: string): void {
    this.service.challengeId.set(value);
    this.service.page.set(0);
  }
  protected challengeTitle(challengeId: string | null): string {
    return (
      (challengeId ? this.service.challengeTitles().get(challengeId) : undefined) ??
      this.i18n.t('integrity.untitledChallenge')
    );
  }
  protected countLabel(key: string, count: number): string {
    return this.i18n.t(`${key}.${count === 1 ? 'one' : 'many'}`, { count });
  }
  protected formatDate(value: string): string {
    return new Date(value).toLocaleString(this.i18n.locale());
  }
  /** The student's name, or `null` when the back could not resolve it. */
  protected studentName(value: string | null): string | null {
    const name = value?.trim();
    return name && name.length > 0 ? name : null;
  }
}
