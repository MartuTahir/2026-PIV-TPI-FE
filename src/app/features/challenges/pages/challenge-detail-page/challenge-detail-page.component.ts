import { Component, ChangeDetectionStrategy, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Challenge } from '../../data-access/challenges.models';

@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      @if (challenge()) {
        <h2>Challenge Detail</h2>
      } @else {
        <p>Loading...</p>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent {
  readonly challengeId = input<string>();
  readonly challenge = signal<Challenge | null>(null);
}
