import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Survey } from '../../data-access/surveys.models';

@Component({
  selector: 'app-survey-list-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Pending Surveys</h2>
      @if (surveys().length === 0) {
        <p>No pending surveys.</p>
      } @else {
        <ul>
          @for (s of surveys(); track s.id) {
            <li>{{ s.title }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyListPageComponent {
  readonly surveys = signal<Survey[]>([]);
}
