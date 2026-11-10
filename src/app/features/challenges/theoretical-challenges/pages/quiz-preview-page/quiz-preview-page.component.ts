import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPageLoading,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { gradeScaleOf } from '../../data-access/grade-scale';
import { QUIZ_RETURNS, quizReturnOf, quizReturnUrl } from '../../data-access/quiz-links';
import { TeacherContentViewService } from '../../data-access/teacher-content-view.service';
import { BreadcrumbService } from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { errorCodeMessage } from '../../../../../core/http';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { TheoryQuestionViewComponent } from '../../ui/theory-question-view/theory-question-view.component';

/**
 * The professor's preview of a composed content (HU60 CA4): every question
 * rendered the same way the student will see it, with no correct answer
 * ever indicated.
 */
@Component({
  selector: 'app-quiz-preview-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPageLoading,
    GenericSubtitle,
    GenericTitle,
    TheoryQuestionViewComponent,
    TPipe,
  ],
  template: `
    <section class="preview-page">
      <header>
        <generic-title [level]="2">{{ 'myQuiz.preview.title' | t }}</generic-title>
        <generic-subtitle>{{ 'myQuiz.preview.subtitle' | t }}</generic-subtitle>
      </header>

      <generic-page-loading
        [title]="'myQuiz.preview.loading' | t"
        [level]="3"
        [loading]="content.isLoading()"
      />
      @if (content.isLoading()) {
        <!-- The page loading above covers the first load. -->
      } @else if (content.error()) {
        <generic-callout tone="danger" [title]="'myQuiz.preview.errorTitle' | t">
          <p>{{ loadError() }}</p>
          <generic-button variant="secondary" size="sm" (click)="content.reload()">
            {{ 'common.actions.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (content.value(); as loaded) {
        @if (loaded.questions.length === 0) {
          <generic-empty-state
            appearance="plain"
            [title]="'myQuiz.preview.emptyTitle' | t"
            [description]="'myQuiz.preview.empty' | t"
          />
        } @else {
          @if (drawNote(); as note) {
            <p class="draw-note">{{ note }}</p>
          }
          <div class="questions">
            @for (question of loaded.questions; track question.itemVersionId) {
              <app-theory-question-view
                [statement]="question.statement"
                [type]="question.type"
                [payload]="question.payload"
                [points]="question.points"
                [gradeScale]="gradeScale()"
              />
            }
          </div>
        }
      }
    </section>
  `,
  styleUrls: ['./quiz-preview-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizPreviewPageComponent {
  private readonly service = inject(TeacherContentViewService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** The content to preview, bound from the `:contentId` route segment. */
  readonly contentId = input.required<string>();
  /** The quiz this version belongs to and the screen that linked here (`editor` or `history`). */
  readonly challengeId = input<string>();
  readonly from = input<string>();

  /** The previewed content, with its questions. */
  readonly content = this.service.content;
  readonly loadError = computed(() => {
    const failure = this.content.error();
    const cause = failure?.cause ?? failure;
    const key =
      httpStatusOf(cause) === 403
        ? 'myQuiz.preview.forbidden'
        : httpStatusOf(cause) === 404
          ? 'myQuiz.preview.notAvailable'
          : 'myQuiz.preview.errorDescription';
    return errorCodeMessage(cause, this.i18n) ?? this.i18n.t(key);
  });

  /** The scale the professor chose for the content (HU71); 100 until it loads. */
  readonly gradeScale = computed(() => gradeScaleOf(this.content.value()?.gradeScale));

  /**
   * The draw of a question pool with one rule: each student gets K of the N questions, so the preview
   * says so. Null for a fixed quiz, or one with several draw groups.
   */
  readonly drawNote = computed(() => {
    this.i18n.lang();
    const loaded = this.content.value();
    const [rule] = loaded?.drawRules ?? [];
    if (!loaded || loaded.drawRules?.length !== 1 || !rule) return null;
    return this.i18n.t('myQuiz.preview.draw', {
      count: rule.drawCount,
      total: loaded.questions.length,
    });
  });

  constructor() {
    // The way back is the screen that linked here, not the list of quizzes, which says nothing of
    // this version. Without one (a link made elsewhere) the route's own crumb stays.
    inject(BreadcrumbService).bindParentCrumb(() => {
      this.i18n.lang();
      const challengeId = this.challengeId();
      const target = quizReturnOf(this.from());
      if (!challengeId || !target) return null;
      const context = readChallengeAuthoringContext(this.route.snapshot.queryParamMap);
      return {
        label: this.i18n.t(QUIZ_RETURNS[target].labelKey),
        path: quizReturnUrl(this.router, target, challengeId, context),
      };
    });
    effect(() => this.service.view(this.contentId()));
  }
}
