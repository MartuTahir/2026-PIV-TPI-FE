import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-survey-respond-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Respond to Survey</h2>
      @if (true) {
        <form>
          <p>Rate from 1 to 5 stars</p>
        </form>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SurveyRespondPageComponent {
  surveyId = input<string>();
}