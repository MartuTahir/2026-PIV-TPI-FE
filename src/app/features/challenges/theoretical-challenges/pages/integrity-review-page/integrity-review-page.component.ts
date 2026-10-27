import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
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
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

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
    TheoryNavComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="review-page">
      <app-theory-nav />
      <header>
        <generic-title [level]="2">{{ 'integrity.title' | t }}</generic-title>
        <p>{{ 'integrity.subtitle' | t }}</p>
      </header>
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
                      <span class="student-missing">{{ 'integrity.studentUnavailable' | t }}</span>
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
                                  studentName(item.studentName) ?? formatDate(item.submittedAt),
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
