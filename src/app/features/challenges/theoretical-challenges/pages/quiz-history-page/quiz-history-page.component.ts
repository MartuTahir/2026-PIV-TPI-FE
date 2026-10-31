import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import { ChallengesService } from '../../../data-access/challenges.service';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { ChallengeHistoryEntry } from '../../data-access/content-catalog.models';
import { ContentCatalogService } from '../../data-access/content-catalog.service';

@Component({
  selector: 'app-quiz-history-page',
  imports: [
    DatePipe,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    TPipe,
  ],
  template: `
    <section class="history-page" [attr.aria-busy]="history.isLoading() || restoring()">
      <header>
        <generic-title [level]="1">{{ 'quizHistory.title' | t }}</generic-title>
      </header>
      @if (history.isLoading()) {
        <generic-spinner [label]="'quizHistory.loading' | t" />
      } @else if (history.error()) {
        <generic-callout tone="danger" [title]="'quizHistory.loadFailed' | t">
          <generic-button variant="secondary" (click)="history.reload()">
            {{ 'quizHistory.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (!history.value()?.length) {
        <generic-empty-state [title]="'quizHistory.empty' | t" />
      } @else {
        <ol>
          @for (entry of history.value() ?? []; track entry.id) {
            <li>
              <generic-disclosure
                [title]="'quizHistory.version' | t: { number: entry.versionNumber }"
                [summary]="operation(entry.operation)"
              >
                <p>
                  {{
                    'quizHistory.actor' | t: { actor: entry.actorId, role: entry.actorRole || '—' }
                  }}
                </p>
                <p>{{ entry.occurredAt | date: 'medium' }}</p>
                <p>{{ detail(entry) }}</p>
                <a
                  genericButton
                  variant="secondary"
                  [routerLink]="['/challenges/theoretical/quizzes', entry.contentId, 'preview']"
                >
                  {{ 'quizHistory.viewVersion' | t }}
                </a>
                @if (canRestore() && entry.operation !== 'DEACTIVATE') {
                  <generic-button variant="primary" (click)="selected.set(entry)">
                    {{ 'quizHistory.restore' | t }}
                  </generic-button>
                }
              </generic-disclosure>
            </li>
          }
        </ol>
      }
      @if (error()) {
        <generic-callout tone="danger" [title]="'quizHistory.actionFailed' | t">
          <p>{{ error() }}</p>
        </generic-callout>
      }
      @if (selected(); as entry) {
        <generic-confirm-modal
          [open]="true"
          [title]="'quizHistory.confirmTitle' | t"
          [message]="'quizHistory.confirmMessage' | t: { number: entry.versionNumber }"
          [confirmLabel]="'quizHistory.restore' | t"
          [cancelLabel]="'quizHistory.cancel' | t"
          (confirmed)="restore(entry)"
          (cancelled)="selected.set(null)"
        />
      }
    </section>
  `,
  styles: [
    `
      .history-page {
        display: grid;
        gap: var(--page-gap);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizHistoryPageComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly challengeId = input.required<string>();
  readonly courseCohortId = input<string>();
  private readonly catalog = inject(ContentCatalogService);
  private readonly context = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);
  private readonly challenges = inject(ChallengesService);
  private readonly i18n = inject(I18nPort);
  readonly history = this.catalog.historyResource(() => this.challengeId());
  readonly challenge = this.challenges.getChallengeResource(() => this.challengeId());
  readonly canRestore = computed(
    () =>
      !!this.courseCohortId() &&
      this.context.cohort()?.id === this.courseCohortId() &&
      (!this.context.membership() ||
        this.context.membership()?.courseCohortId === this.courseCohortId()) &&
      this.context.canWrite() &&
      this.permissions.can('writeTheoreticalQuizzes') &&
      this.challenge.value()?.status !== 'ARCHIVED',
  );
  readonly selected = signal<ChallengeHistoryEntry | null>(null);
  readonly restoring = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // The way back is the editor the professor came from, with the course and the way out it had, not
    // the theory area, which has no screen of its own.
    inject(BreadcrumbService).bindParentCrumb(() => {
      this.i18n.lang();
      const context = readChallengeAuthoringContext(this.route.snapshot.queryParamMap);
      const editor = this.router.createUrlTree(
        ['/challenges/theoretical/authoring', this.challengeId()],
        { queryParams: { edit: 1, ...context } },
      );
      return { label: this.i18n.t('myQuiz.title'), path: this.router.serializeUrl(editor) };
    });
  }

  ngOnInit(): void {
    const id = this.courseCohortId();
    if (id) this.context.loadCohort(id);
  }

  operation(value: ChallengeHistoryEntry['operation']): string {
    return this.i18n.t(`quizHistory.operations.${value}`);
  }

  detail(entry: ChallengeHistoryEntry): string {
    const after = entry.detail['after'];
    const items = after && typeof after === 'object' && 'items' in after ? after.items : null;
    const count = Array.isArray(items) ? items.length : null;
    if (entry.operation === 'DEACTIVATE') return this.i18n.t('quizHistory.deactivated');
    if (entry.operation === 'EDIT_POINTS') {
      const affected = entry.detail['affectedCount'];
      return this.i18n.t('quizHistory.pointsDetail', {
        count: typeof affected === 'number' ? affected : 0,
      });
    }
    return count === null
      ? this.i18n.t('quizHistory.changeDetail')
      : this.i18n.t('quizHistory.questionDetail', { count });
  }

  restore(entry: ChallengeHistoryEntry): void {
    this.selected.set(null);
    if (!this.canRestore() || this.restoring()) return;
    this.restoring.set(true);
    this.error.set(null);
    this.catalog.restore(this.challengeId(), entry.contentId).subscribe({
      next: () => {
        this.restoring.set(false);
        this.history.reload();
        this.catalog.reload();
      },
      error: () => {
        this.restoring.set(false);
        this.error.set(this.i18n.t('quizHistory.restoreFailed'));
      },
    });
  }
}
