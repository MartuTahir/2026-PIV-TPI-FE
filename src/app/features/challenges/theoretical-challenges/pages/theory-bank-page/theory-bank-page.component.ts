import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  isTheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { TheoryBankTableComponent } from '../../ui/theory-bank-table/theory-bank-table.component';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/**
 * Professor-facing listing of the theory question bank (Tema 04), with a
 * filter by question type.
 */
@Component({
  selector: 'app-theory-bank-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSelect,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    TheoryBankTableComponent,
  ],
  template: `
    <section class="bank-page">
      <header class="bank-header">
        <div>
          <generic-title [level]="2">Banco de preguntas</generic-title>
          <generic-subtitle>
            Las preguntas que cargaste. Editar una crea una versión nueva sin tocar las anteriores.
          </generic-subtitle>
        </div>
        @if (items.hasValue()) {
          <generic-badge tone="cyan" appearance="outline">
            {{ totalItems() }} {{ totalItems() === 1 ? 'pregunta' : 'preguntas' }}
          </generic-badge>
        }
      </header>

      <div class="bank-filter">
        <generic-select
          label="Tipo de pregunta"
          [options]="typeOptions"
          [value]="selectedTypeValue()"
          (valueChange)="onTypeChange($event)"
        />
      </div>

      @if (items.isLoading()) {
        <generic-spinner label="Buscando tus preguntas..." />
      } @else if (items.error()) {
        <generic-callout tone="red" title="No pudimos traer el banco">
          <p>El servicio de desafíos teóricos no respondió. Probá de nuevo en unos segundos.</p>
          <generic-button variant="ghost" size="sm" (click)="items.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (totalItems() === 0) {
        <generic-empty-state
          [title]="emptyTitle()"
          description="Cuando cargues una pregunta, va a aparecer acá con su número de versión."
        />
      } @else {
        <app-theory-bank-table [items]="items.value() ?? []" />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .bank-page {
        display: grid;
        gap: 1.25rem;
      }

      .bank-header {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
        align-items: flex-start;
        justify-content: space-between;
      }

      .bank-filter {
        max-width: 18rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankPageComponent {
  private readonly service = inject(TheoryBankService);

  /** Reactive bank listing. */
  readonly items = this.service.items;

  /** Options of the type filter: every type first, then one per type. */
  readonly typeOptions: GenericSelectOption[] = [
    { value: ALL_TYPES, label: 'Todos los tipos' },
    ...THEORY_ITEM_TYPES.map(type => ({ value: type, label: THEORY_ITEM_TYPE_LABELS[type] })),
  ];

  /** Value shown by the type filter. */
  readonly selectedTypeValue = computed(() => this.service.selectedType() ?? ALL_TYPES);

  /** Number of questions currently listed. */
  readonly totalItems = computed(() => this.items.value()?.length ?? 0);

  /** Title of the empty state, which depends on whether a filter is applied. */
  readonly emptyTitle = computed(() => {
    const type = this.service.selectedType();
    return type
      ? `No tenés preguntas de tipo ${THEORY_ITEM_TYPE_LABELS[type].toLowerCase()}`
      : 'Todavía no cargaste ninguna pregunta';
  });

  /**
   * Applies the type chosen in the filter.
   * @param value the selected option value
   */
  onTypeChange(value: string): void {
    this.service.filterByType(isTheoryItemType(value) ? value : undefined);
  }
}
