import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { IngestionEventsTableComponent } from '../../ui/ingestion-events-table/ingestion-events-table.component';
import { IngestionSummaryPanelComponent } from '../../ui/ingestion-summary-panel/ingestion-summary-panel.component';

/**
 * Ingestion monitor (Slice 6, HU08): metrics for `courses.lifecycle` (T02)
 * and `challenges.results` (T03), a deduplication counter and a Dead
 * Letter Topic viewer with the discard reason.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericSpinner,
    GenericCallout,
    GenericButton,
    IngestionSummaryPanelComponent,
    IngestionEventsTableComponent,
  ],
  template: `
    <section class="ingestion-monitor-page">
      <header>
        <h2>Monitor de Ingesta</h2>
        <p class="context">
          Eventos consumidos de
          <code>courses.lifecycle</code>
          (T02) y
          <code>challenges.results</code>
          (T03), con deduplicación por eventId y derivación a Dead Letter Topic.
        </p>
      </header>

      @if (eventsResource.isLoading()) {
        <generic-spinner label="Cargando eventos de ingesta..." />
      } @else if (eventsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudieron cargar los eventos de ingesta.</p>
          <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else {
        <app-ingestion-summary-panel [events]="events()" />

        <h3>Todos los eventos</h3>
        <app-ingestion-events-table
          [events]="events()"
          emptyTitle="Sin eventos de ingesta"
          emptyDescription="Todavía no se observó ningún evento de courses.lifecycle o challenges.results."
        />

        <h3>Dead Letter Topic</h3>
        <app-ingestion-events-table
          [events]="deadLetterEvents()"
          emptyTitle="Sin eventos en el DLT"
          emptyDescription="Ningún evento fue derivado al Dead Letter Topic."
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .ingestion-monitor-page {
        display: grid;
        gap: 1.5rem;
        padding: 1.5rem;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly service = inject(IngestionMonitorService);

  readonly eventsResource = this.service.events;
  readonly events = computed(() => this.eventsResource.value()?.data ?? []);
  readonly deadLetterEvents = computed(() =>
    this.events().filter(event => event.status === 'dead-letter'),
  );
}
