import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-challenge-solve-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Resolver desafío</h2>
      @if (true) {
        <textarea placeholder="Escribí tu código acá…"></textarea>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSolvePageComponent {
  readonly challengeId = input<string>();
}
