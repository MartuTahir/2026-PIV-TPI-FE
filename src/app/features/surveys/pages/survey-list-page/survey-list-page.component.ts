import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { SurveysService } from '../../data-access/surveys.service';

@Component({
  selector: 'app-survey-list-page',
  standalone: true,
  imports: [GenericEmptyState, GenericCallout, GenericButton, GenericSpinner, TPipe],
  template: `
    <section class="placeholder-page">
      <header>
        <h2>{{ 'surveys.list.title' | t }}</h2>
        <p>{{ 'surveys.list.subtitle' | t }}</p>
      </header>

      @if (itemsResource.isLoading()) {
        <generic-spinner [label]="'surveys.list.loading' | t" />
      } @else if (itemsResource.error()) {
        <generic-callout tone="danger" [title]="'surveys.list.errorTitle' | t">
          <p>{{ 'surveys.list.loadError' | t }}</p>
          <generic-button action variant="ghost" size="sm" (click)="itemsResource.reload()">
            {{ 'surveys.list.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if ((itemsResource.value()?.length ?? 0) === 0) {
        <generic-empty-state
          [title]="'surveys.list.emptyTitle' | t"
          [description]="'surveys.list.emptyDescription' | t"
        />
      } @else {
        <!-- Placeholder rendering until the real models for this feature are defined. -->
        <ul class="items-list">
          @for (item of itemsResource.value() ?? []; track $index) {
            <li>
              <p class="item-card">{{ label(item) }}</p>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .placeholder-page {
        display: grid;
        gap: var(--page-gap);
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .items-list {
        display: grid;
        gap: 1rem;
        padding: 0;
        list-style: none;
      }

      .item-card {
        margin: 0;
        padding: 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card);
        background: var(--tpi-surface);
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyListPageComponent {
  private readonly service = inject(SurveysService);
  readonly itemsResource = this.service.items;

  // ponytail: placeholder until the API contract exists; shows only a readable name, never raw ids.
  label(item: unknown): string {
    const { title, titulo, name, nombre } = (item ?? {}) as Record<string, unknown>;
    const text = [title, titulo, name, nombre].find(v => typeof v === 'string' && v.trim());
    return (text as string | undefined) ?? 'Elemento sin nombre';
  }
}
