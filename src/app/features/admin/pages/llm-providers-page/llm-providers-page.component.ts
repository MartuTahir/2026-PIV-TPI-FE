import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LlmProvider } from '../../data-access/admin.models';

@Component({
  selector: 'app-llm-providers-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>LLM Providers</h2>
      @if (providers().length === 0) {
        <p>No providers configured.</p>
      } @else {
        <ul>
          @for (p of providers(); track p.id) {
            <li>{{ p.name }} - {{ p.enabled }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProvidersPageComponent {
  readonly providers = signal<LlmProvider[]>([]);
}
