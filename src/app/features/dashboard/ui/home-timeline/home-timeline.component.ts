import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericSearchField,
  GenericSelect,
  GenericTitle,
  Tone,
} from '@2026-p4-fe/ui';

import {
  TimelineActivity,
  TimelineFilter,
  TimelineSort,
  TimelineStatus,
  filterTimelineActivities,
} from '../../data-access/dashboard-home.models';

const STATUS_TONE: Record<TimelineStatus, Extract<Tone, 'danger' | 'gold' | 'neutral'>> = {
  overdue: 'danger',
  urgent: 'gold',
  open: 'neutral',
};

/**
 * Deadline timeline of the student home.
 *
 * Presentational: owns only toolbar UI state (filter, sort, search) and
 * renders the matching activities (mock `student-timeline-list`). Without
 * activities it shows only an empty state. Deadline actions navigate to the
 * challenges list; deep links arrive with the real backend contract.
 */
@Component({
  selector: 'app-home-timeline',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericTitle,
  ],
  template: `
    <section class="timeline" aria-labelledby="timeline-heading">
      <div class="timeline-head">
        <generic-title [level]="2" id="timeline-heading">Línea de tiempo</generic-title>
        @if (activities().length > 0) {
          <div class="timeline-toolbar">
            <generic-select
              label="Filtrar actividades"
              [options]="filterOptions"
              [value]="filter()"
              (valueChange)="onFilterChange($event)"
            />
            <generic-select
              label="Ordenar actividades"
              [options]="sortOptions"
              [value]="sort()"
              (valueChange)="onSortChange($event)"
            />
            <generic-search-field
              label="Buscar actividad"
              placeholder="Buscar actividad o materia..."
              clearLabel="Limpiar búsqueda"
              size="sm"
              [(value)]="search"
            />
          </div>
        }
      </div>

      @if (activities().length === 0) {
        <generic-empty-state
          title="Sin vencimientos"
          description="Tus entregas y fechas límite van a aparecer acá."
        />
      } @else if (visible().length === 0) {
        <generic-empty-state
          title="Sin actividades"
          description="No hay actividades que coincidan con el filtro actual."
        />
      } @else {
        <ol class="timeline-list">
          @for (activity of visible(); track activity.id) {
            <li>
              <generic-card padding="md">
                <article class="timeline-item">
                  <p class="timeline-date">{{ activity.dateLabel }}</p>
                  <div class="timeline-badges">
                    <generic-badge [tone]="statusTone(activity.status)" size="sm">
                      {{ activity.statusLabel }}
                    </generic-badge>
                    <generic-badge tone="neutral" size="sm">{{ activity.kind }}</generic-badge>
                  </div>
                  <h3 class="timeline-title">{{ activity.title }}</h3>
                  <p class="timeline-course">{{ activity.courseName }}</p>
                  <p class="timeline-reward">{{ activity.reward }}</p>
                  <div class="timeline-foot">
                    <generic-button variant="primary" size="sm" routerLink="/challenges">
                      {{ activity.actionLabel }}
                    </generic-button>
                  </div>
                </article>
              </generic-card>
            </li>
          }
        </ol>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .timeline-head {
      display: grid;
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }

    .timeline-toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: flex-end;
    }

    .timeline-list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .timeline-item {
      display: grid;
      gap: 0.35rem;
    }

    .timeline-date,
    .timeline-course,
    .timeline-reward {
      margin: 0;
      font-size: 0.875rem;
    }

    .timeline-date {
      color: var(--tpi-text-secondary);
    }

    .timeline-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .timeline-title {
      margin: 0;
      font-size: 1rem;
    }

    .timeline-course {
      color: var(--tpi-text-secondary);
    }

    .timeline-foot {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeTimelineComponent {
  readonly activities = input.required<readonly TimelineActivity[]>();

  readonly filter = signal<TimelineFilter>('all');
  readonly sort = signal<TimelineSort>('date');
  readonly search = signal('');

  readonly filterOptions = [
    { value: 'all', label: 'Todos los plazos' },
    { value: 'overdue', label: 'Atrasados (Críticos)' },
    { value: 'upcoming', label: 'Próximos vencimientos' },
  ];

  readonly sortOptions = [
    { value: 'date', label: 'Ordenar por fecha' },
    { value: 'course', label: 'Ordenar por materia' },
  ];

  readonly visible = computed(() =>
    filterTimelineActivities(this.activities(), this.filter(), this.sort(), this.search()),
  );

  onFilterChange(value: string): void {
    if (value === 'all' || value === 'overdue' || value === 'upcoming') {
      this.filter.set(value);
    }
  }

  onSortChange(value: string): void {
    if (value === 'date' || value === 'course') {
      this.sort.set(value);
    }
  }

  statusTone(status: TimelineStatus): Extract<Tone, 'danger' | 'gold' | 'neutral'> {
    return STATUS_TONE[status];
  }
}
