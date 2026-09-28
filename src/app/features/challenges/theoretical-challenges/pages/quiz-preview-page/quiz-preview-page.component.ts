import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericCallout, GenericSpinner, GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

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
    GenericSpinner,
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

      @if (content.isLoading()) {
        <generic-spinner label="Buscando el cuestionario..." />
      } @else if (content.error()) {
        <generic-callout tone="red" title="No pudimos traer el cuestionario">
          <p>El cuestionario no existe o no te pertenece.</p>
        </generic-callout>
      } @else {
        <div class="questions">
          @for (question of content.value()?.questions ?? []; track question.itemVersionId) {
            <app-theory-question-view
              [statement]="question.statement"
              [type]="question.type"
              [payload]="question.payload"
              [points]="question.points"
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

  constructor() {
    effect(() => this.service.view(this.contentId()));
  }
}
