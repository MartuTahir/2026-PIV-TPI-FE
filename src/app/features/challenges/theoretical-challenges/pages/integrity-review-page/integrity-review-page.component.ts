import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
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
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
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
        <generic-input
          [label]="'integrity.contentFilter' | t"
          [value]="service.contentId()"
          (valueChange)="setContent($event)"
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
                    <h3>{{ item.contentTitle }}</h3>
                    <generic-badge tone="neutral" appearance="outline">
                      {{ item.attemptLabel }}
                    </generic-badge>
                  </div>
                  <p class="student-name">
                    <strong>{{ 'integrity.studentNameLabel' | t }}</strong>
                    {{ studentDisplayName(item.studentName) }}
                  </p>
                  <p>
                    {{ 'integrity.openAlerts' | t: { count: item.openFlags } }} ·
                    {{ 'integrity.flaggedQuestions' | t: { count: item.flaggedQuestions } }}
                  </p>
                  <time [attr.datetime]="item.submittedAt">{{ formatDate(item.submittedAt) }}</time>
                  <a class="detail-link" [routerLink]="[item.evaluationId]">
                    {{ 'integrity.viewDetail' | t }}
                  </a>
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
      .detail-link {
        display: inline-block;
        margin-top: var(--space-2);
        color: var(--tpi-primary);
        text-decoration: underline;
      }
      .pagination {
        display: flex;
        justify-content: center;
      }
    `,
  ],
})
export class IntegrityReviewPageComponent {
  protected readonly service = inject(IntegrityReviewService);
  private readonly i18n = inject(I18nPort);
  protected setContent(value: string): void {
    this.service.contentId.set(value);
    this.service.page.set(0);
  }
  protected formatDate(value: string): string {
    return new Date(value).toLocaleString(this.i18n.locale());
  }
  protected studentDisplayName(value: string | null): string {
    const name = value?.trim();
    return name && name.length > 0 ? name : this.i18n.t('integrity.studentUnavailable');
  }
}
