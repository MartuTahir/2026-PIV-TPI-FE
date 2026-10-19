import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericCallout, GenericPageLoading, GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

import { gradeScaleOf } from '../../data-access/grade-scale';
import { TeacherContentViewService } from '../../data-access/teacher-content-view.service';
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
    RouterLink,
    TheoryQuestionViewComponent,
  ],
  template: `
    <section class="preview-page">
      <header>
        <a routerLink="/challenges/theoretical/quizzes" class="back-link">
          &larr; Mis cuestionarios
        </a>
        <generic-title [level]="2">Vista previa</generic-title>
        <generic-subtitle>
          Asi lo va a ver el alumno: sin ninguna respuesta marcada.
        </generic-subtitle>
      </header>

      <generic-page-loading
        title="Buscando el cuestionario..."
        [level]="3"
        [loading]="content.isLoading()"
      />
      @if (content.isLoading()) {
        <!-- The page loading above covers the first load. -->
      } @else if (content.error()) {
        <generic-callout tone="danger" title="No pudimos traer el cuestionario">
          <p>El cuestionario no existe o no es tuyo.</p>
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
        padding: 1.5rem;
      }

      .preview-page {
        display: grid;
        gap: 1.25rem;
      }

      .back-link {
        display: inline-block;
        margin-bottom: 0.5rem;
        color: var(--tpi-text-secondary, #4b5563);
        text-decoration: none;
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
