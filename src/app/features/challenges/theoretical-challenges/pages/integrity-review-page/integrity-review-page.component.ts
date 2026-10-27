import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';
import { RegionalFormatService } from '../../../../../core/format';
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
                      {{ dateTimeLabel(item.submittedAt) }}
                    </time>
                    <a class="detail-link" [routerLink]="[item.evaluationId]">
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
      .detail-link {
        color: var(--tpi-primary);
        font-weight: 600;
        text-decoration: underline;
      }
    `,
  ],
})
export class IntegrityReviewPageComponent {
  protected readonly service = inject(IntegrityReviewService);
  private readonly regionalFormat = inject(RegionalFormatService);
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
  protected dateTimeLabel(value: string): string {
    return this.regionalFormat.dateTime(value);
  }
  protected studentDisplayName(value: string | null): string {
    const name = value?.trim();
    return name && name.length > 0 ? name : this.i18n.t('integrity.studentUnavailable');
  }
}
