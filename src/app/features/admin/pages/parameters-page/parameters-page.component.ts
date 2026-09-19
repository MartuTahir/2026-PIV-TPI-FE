import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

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
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParametersPageComponent {
  parameters = signal<any[]>([]);
}