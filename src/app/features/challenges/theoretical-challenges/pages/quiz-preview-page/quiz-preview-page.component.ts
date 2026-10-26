import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';

import { GenericCallout, GenericPageLoading, GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

import { gradeScaleOf } from '../../data-access/grade-scale';
import { TeacherContentViewService } from '../../data-access/teacher-content-view.service';
import { TPipe } from '../../../../../core/i18n';
import { TheoryQuestionViewComponent } from '../../ui/theory-question-view/theory-question-view.component';

/**
 * The professor's preview of a composed content (HU60 CA4): every question
 * rendered the same way the student will see it, with no correct answer
 * ever indicated.
 */
@Component({
  selector: 'app-quiz-preview-page',
  imports: [
    GenericCallout,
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
          <p>{{ 'myQuiz.preview.errorDescription' | t }}</p>
        </generic-callout>
      } @else {
        <div class="questions">
          @for (question of content.value()?.questions ?? []; track question.itemVersionId) {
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
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .preview-page {
        display: grid;
        gap: var(--page-gap);
      }

      .questions {
        display: grid;
        gap: 1rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizPreviewPageComponent {
  private readonly service = inject(TeacherContentViewService);

  /** The content to preview, bound from the `:contentId` route segment. */
  readonly contentId = input.required<string>();

  /** The previewed content, with its questions. */
  readonly content = this.service.content;

  /** The scale the professor chose for the content (HU71); 100 until it loads. */
  readonly gradeScale = computed(() => gradeScaleOf(this.content.value()?.gradeScale));

  constructor() {
    effect(() => this.service.view(this.contentId()));
  }
}
