import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';

import { TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-challenge-solve-page',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <section>
      <h2>{{ 'solvePage.title' | t }}</h2>
      @if (true) {
        <textarea [placeholder]="'solvePage.placeholder' | t"></textarea>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSolvePageComponent {
  readonly challengeId = input<string>();
}
