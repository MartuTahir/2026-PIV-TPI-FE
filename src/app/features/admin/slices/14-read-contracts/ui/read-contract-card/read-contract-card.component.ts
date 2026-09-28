import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';

import { ArcadeTone, GenericBadge, GenericCard, GenericStat } from '@2026-p4-fe/ui';

import {
  ContractMechanism,
  ContractStatus,
  ReadContract,
} from '../../data-access/read-contract.model';

/** Badge content; the label always carries text, never color alone. */
export interface ContractBadge {
  tone: ArcadeTone;
  label: string;
}

// Partial: the backend may send a value this frontend does not know yet.
const CONTRACT_STATUS_BADGES: Readonly<Partial<Record<ContractStatus, ContractBadge>>> = {
  AGREED: { tone: 'green', label: 'Acordado' },
  REQUEST_READY: { tone: 'cyan', label: 'Solicitud lista' },
  IN_PROGRESS: { tone: 'gold', label: 'En curso' },
  PENDING: { tone: 'neutral', label: 'Pendiente' },
  NO_CONTRACT: { tone: 'neutral', label: 'Sin contrato' },
};

const MECHANISM_LABELS: Readonly<Partial<Record<ContractMechanism, string>>> = {
  KAFKA: 'Kafka',
  REST: 'REST',
  KAFKA_REST: 'Kafka + REST',
  NONE: 'Sin envío de datos',
};

/**
 * Maps the negotiation state of a contract to a textual badge. An unknown
 * state (added by the backend before the frontend) shows its raw value.
 */
export function describeContractStatus(status: ContractStatus): ContractBadge {
  return CONTRACT_STATUS_BADGES[status] ?? { tone: 'neutral', label: status };
}

/** Readable name of how a theme delivers its data. */
export function describeMechanism(mechanism: ContractMechanism): string {
  return MECHANISM_LABELS[mechanism] ?? mechanism;
}

/** Maps the backend freshness of a theme to a textual badge. */
export function describeFreshness(contract: ReadContract): ContractBadge {
  switch (contract.freshness) {
    case 'FRESH':
      return { tone: 'green', label: `Al día · hace ${contract.minutesSinceLastEvent ?? 0} min` };
    case 'STALE':
      return contract.minutesSinceLastEvent === null
        ? { tone: 'red', label: 'Desactualizado' }
        : {
            tone: 'red',
            label: `Desactualizado · ${contract.minutesSinceLastEvent} min (umbral ${contract.thresholdMinutes} min)`,
          };
    case 'NO_EVENTS':
      return { tone: 'neutral', label: 'Sin eventos todavía' };
    default:
      return { tone: 'neutral', label: 'No aplica' };
  }
}

/**
 * Presentational card of one read contract (S8, HT01 #3522): contract state,
 * mechanism, topic and event types, plus the live freshness badge and
 * ingestion counters of the theme.
 */
@Component({
  selector: 'app-read-contract-card',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericCard, GenericStat],
  template: `
    <generic-card>
      <article class="contract-card">
        <header class="contract-header">
          <div class="identity">
            <h4>{{ contract().sourceTeam }}</h4>
            <span class="source-name">{{ contract().sourceName }}</span>
          </div>
          <generic-badge [tone]="status().tone" size="sm">
            {{ status().label }}
            @if (contract().contractVersion) {
              · {{ contract().contractVersion }}
            }
          </generic-badge>
        </header>

        <dl class="details">
          <dt>Mecanismo</dt>
          <dd>{{ mechanism() }}</dd>
          <dt>Topic</dt>
          <dd>
            @if (contract().topic) {
              <code>{{ contract().topic }}</code>
            } @else {
              A definir
            }
          </dd>
          <dt>Eventos</dt>
          <dd>
            @if (contract().eventTypes.length > 0) {
              <ul class="event-types">
                @for (eventType of contract().eventTypes; track eventType) {
                  <li>
                    <code>{{ eventType }}</code>
                  </li>
                }
              </ul>
            } @else {
              Sin tipos de evento acordados
            }
          </dd>
        </dl>

        <div class="freshness">
          <generic-badge [tone]="freshness().tone" size="sm">{{ freshness().label }}</generic-badge>
        </div>

        @if (receivesData()) {
          <p class="last-event">
            Último evento:
            @if (contract().lastEventAt) {
              {{ contract().lastEventAt | date: 'dd/MM/yyyy HH:mm:ss' }}
            } @else {
              —
            }
          </p>
          <div class="counters">
            <generic-stat label="Procesados" [value]="contract().eventsProcessed" tone="green" />
            <generic-stat label="Duplicados" [value]="contract().duplicatesDiscarded" tone="cyan" />
            <generic-stat label="DLT" [value]="contract().deadLettered" tone="red" />
          </div>
        }
      </article>
    </generic-card>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .contract-card {
        display: grid;
        gap: 0.75rem;
      }

      .contract-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .identity {
        display: grid;
        gap: 0.125rem;
      }

      .identity h4 {
        margin: 0;
      }

      .source-name,
      .last-event {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .details {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: 0.25rem 0.75rem;
        margin: 0;
      }

      .details dt {
        font-weight: 700;
      }

      .details dd {
        margin: 0;
        overflow-wrap: anywhere;
      }

      .event-types {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .counters {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadContractCardComponent {
  readonly contract = input.required<ReadContract>();

  readonly status = computed(() => describeContractStatus(this.contract().contractStatus));
  readonly mechanism = computed(() => describeMechanism(this.contract().mechanism));
  readonly freshness = computed(() => describeFreshness(this.contract()));
  /** A theme that sends no data has no last event nor counters to show. */
  readonly receivesData = computed(() => this.contract().freshness !== 'NOT_APPLICABLE');
}
