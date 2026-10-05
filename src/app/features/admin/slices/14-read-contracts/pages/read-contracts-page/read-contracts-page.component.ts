import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ReadContractsService } from '../../data-access/read-contracts.service';
import { ReadContractCardComponent } from '../../ui/read-contract-card/read-contract-card.component';

/** Totals shown above the cards. */
export interface ReadContractsSummary {
  total: number;
  agreed: number;
  stale: number;
}

/**
 * Read contracts registry (S8, HT01 #3522): one card per source theme with
 * its contract state and live ingestion freshness.
 */
@Component({
  selector: 'app-read-contracts-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    ReadContractCardComponent,
  ],
  template: `
    <section class="read-contracts-page">
      <header>
        <h2>Contratos de lectura</h2>
        <p class="context">
          Qué datos recibe la consola de administración de cada tema, por qué mecanismo, en qué
          estado está el acuerdo y si los datos llegan al día según PAR-23.
        </p>
      </header>

      @if (contractsResource.isLoading()) {
        <generic-spinner label="Cargando contratos de lectura..." />
      } @else if (contractsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudieron cargar los contratos de lectura.</p>
          <generic-button variant="ghost" size="sm" (click)="contractsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (contracts().length === 0) {
        <generic-empty-state
          title="Sin contratos registrados"
          description="El backend no informó ningún contrato de lectura."
        />
      } @else {
        <p class="summary">
          {{ summary().total }} temas · {{ summary().agreed }} acordados ·
          @if (summary().stale === 0) {
            ninguno desactualizado
          } @else {
            {{ summary().stale }} desactualizado{{ summary().stale === 1 ? '' : 's' }}
          }
        </p>
        <div class="contracts-grid">
          @for (contract of contracts(); track contract.sourceTeam) {
            <app-read-contract-card [contract]="contract" />
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .read-contracts-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 1.5rem;
        padding: 1.5rem;
      }

      .context,
      .summary {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .contracts-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
        gap: 1rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadContractsPageComponent {
  private readonly service = inject(ReadContractsService);

  readonly contractsResource = this.service.contractsResource();

  readonly contracts = computed(() => this.contractsResource.value() ?? []);
  readonly summary = computed<ReadContractsSummary>(() => {
    const contracts = this.contracts();
    return {
      total: contracts.length,
      agreed: contracts.filter(contract => contract.contractStatus === 'AGREED').length,
      stale: contracts.filter(contract => contract.freshness === 'STALE').length,
    };
  });
}
