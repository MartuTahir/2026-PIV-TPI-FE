import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-challenge-solve-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Solve Challenge</h2>
      @if (true) {
        <textarea placeholder="Write your code here..."></textarea>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChallengeSolvePageComponent {
  challengeId = input<string>();
}