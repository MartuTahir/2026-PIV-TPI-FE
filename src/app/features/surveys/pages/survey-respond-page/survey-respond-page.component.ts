import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-survey-respond-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Responder encuesta</h2>
      @if (true) {
        <form>
          <p>Calificá de 1 a 5 estrellas</p>
        </form>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyRespondPageComponent {
  readonly surveyId = input<string>();
}
