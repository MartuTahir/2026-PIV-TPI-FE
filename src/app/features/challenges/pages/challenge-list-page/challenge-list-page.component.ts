import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Challenge } from '../../data-access/challenges.models';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Challenges</h2>
      @if (challenges().length === 0) {
        <p>No challenges found.</p>
      } @else {
        <ul>
          @for (c of challenges(); track c.id) {
            <li>{{ c.title }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  readonly challenges = signal<Challenge[]>([]);
}
