import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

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
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChallengeDetailPageComponent {
  challengeId = input<string>();
  challenge = signal<any>(null);
}