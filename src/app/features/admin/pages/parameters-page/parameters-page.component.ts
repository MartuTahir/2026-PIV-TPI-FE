import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GlobalParameter } from '../../data-access/admin.models';

@Component({
  selector: 'app-parameters-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Global Parameters</h2>
      @if (parameters().length === 0) {
        <p>No parameters found.</p>
      } @else {
        <ul>
          @for (p of parameters(); track p.key) {
            <li>{{ p.key }} - {{ p.value }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParametersPageComponent {
  readonly parameters = signal<GlobalParameter[]>([]);
}
