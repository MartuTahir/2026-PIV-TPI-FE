import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';

@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [JsonPipe, GenericEmptyState, GenericCallout, GenericButton, GenericSpinner],
  template: `
    <section class="placeholder-page">
      <header>
        <h2>Detalle del desafío</h2>
        <p>Datos de ejemplo. Reemplazar cuando exista el contrato real de la API.</p>
      </header>

      @if (challengeId(); as currentContext) {
        <p class="context">Contexto del desafío: {{ currentContext }}</p>
      }

      @if (itemsResource.isLoading()) {
        <generic-spinner label="Cargando datos…" />
      } @else if (itemsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No pudimos cargar los datos de esta sección.</p>
          <generic-button variant="ghost" size="sm" (click)="itemsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if ((itemsResource.value()?.length ?? 0) === 0) {
        <generic-empty-state
          title="No hay elementos para mostrar"
          description="Esta pantalla es un andamiaje de ejemplo hasta que exista el endpoint real."
        />
      } @else {
        <!-- Placeholder rendering until the real models for this feature are defined. -->
        <ul class="items-list">
          @for (item of itemsResource.value() ?? []; track $index) {
            <li>
              <pre class="item-card">{{ item | json }}</pre>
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
        padding: 1.5rem;
      }

      .placeholder-page {
        display: grid;
        gap: 1rem;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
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
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent {
  private readonly service = inject(ChallengesService);

  readonly challengeId = input<string>();
  readonly itemsResource = this.service.items;
}
