import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericCard, GenericStat } from '@2026-p4-fe/ui';

import { IngestionEvent, IngestionSummary } from '../../data-access/ingestion-event.model';

/**
 * Presentational summary of ingestion totals: processed / duplicates /
 * dead-lettered, plus the breakdown by source topic.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [GenericCard, GenericStat],
  template: `
    <div class="summary-grid">
      <generic-card>
        <generic-stat
          label="Procesados"
          [value]="summary().totalProcessed"
          tone="green"
          hint="Eventos aceptados por los consumers"
        />
      </generic-card>
      <generic-card>
        <generic-stat
          label="Duplicados descartados"
          [value]="summary().totalDuplicates"
          tone="cyan"
          hint="Descartados por eventId ya procesado"
        />
      </generic-card>
      <generic-card>
        <generic-stat
          label="Enviados a Dead Letter Topic"
          [value]="summary().totalDeadLettered"
          tone="red"
          hint="Eventos malformados"
        />
      </generic-card>
      <generic-card>
        <generic-stat
          label="courses.lifecycle"
          [value]="summary().byTopic['courses.lifecycle']"
          tone="magenta"
          hint="Eventos de T02"
        />
      </generic-card>
      <generic-card>
        <generic-stat
          label="challenges.results"
          [value]="summary().byTopic['challenges.results']"
          tone="gold"
          hint="Eventos de T03"
        />
      </generic-card>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryPanelComponent {
  readonly events = input.required<IngestionEvent[]>();

  readonly summary = computed<IngestionSummary>(() => {
    const events = this.events();
    return {
      totalProcessed: events.filter(event => event.status === 'processed').length,
      totalDuplicates: events.filter(event => event.status === 'duplicate').length,
      totalDeadLettered: events.filter(event => event.status === 'dead-letter').length,
      byTopic: {
        'courses.lifecycle': events.filter(event => event.sourceTopic === 'courses.lifecycle')
          .length,
        'challenges.results': events.filter(event => event.sourceTopic === 'challenges.results')
          .length,
      },
    };
  });
}
