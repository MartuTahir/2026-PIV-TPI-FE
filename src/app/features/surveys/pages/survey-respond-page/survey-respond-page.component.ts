import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-survey-respond-page',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <section>
      <h2>{{ 'surveys.respond.title' | t }}</h2>
      @if (true) {
        <form>
          <p>{{ 'surveys.respond.scaleHint' | t }}</p>
        </form>
      }
    </section>
  `,
  styles: [':host { display: block; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyRespondPageComponent {
  readonly surveyId = input<string>();
}
