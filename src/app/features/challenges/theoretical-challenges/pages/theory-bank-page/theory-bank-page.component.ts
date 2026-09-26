import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSubtitle,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  isTheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import { TheoryBankTableComponent } from '../../ui/theory-bank-table/theory-bank-table.component';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/**
 * Professor-facing listing of the theory question bank (Tema 04), paginated on
 * the server and filtered by question type (HU58).
 */
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
@Component({
  selector: 'app-theory-bank-page',
  imports: [
    TheoryNavComponent,
    BankPagerComponent,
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
    <app-theory-nav />
    <section class="bank-page">
      <header class="bank-header">
        <div>
          <generic-title [level]="2">Banco de preguntas</generic-title>
          <generic-subtitle>
            Las preguntas que cargaste. Editar una crea una versión nueva sin tocar las anteriores.
          </generic-subtitle>
        </div>
        <div class="bank-header-actions">
          <generic-button variant="magenta" (click)="goToCreateQuestion()">
            Nueva pregunta
          </generic-button>
          @if (items.hasValue()) {
            <generic-badge tone="cyan" appearance="outline">
              {{ totalItems() }} {{ totalItems() === 1 ? 'pregunta' : 'preguntas' }}
            </generic-badge>
          }
        </div>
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
        >
          <generic-button action variant="magenta" (click)="goToCreateQuestion()">
            Nueva pregunta
          </generic-button>
        </generic-empty-state>
      } @else {
        <app-theory-bank-table [items]="pageItems()" (rowClick)="onRowClick($event)" />
        <app-bank-pager
          label="Paginación del banco"
          [page]="currentPage()"
          [totalPages]="totalPages()"
          (pageChange)="goToPage($event)"
        />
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

      .bank-header-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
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
  private readonly router = inject(Router);

  /** Reactive bank listing. */
  readonly items = this.service.items;

  /** Options of the type filter: every type first, then one per type. */
  readonly typeOptions: GenericSelectOption[] = [
    { value: ALL_TYPES, label: 'Todos los tipos' },
    ...THEORY_ITEM_TYPES.map(type => ({ value: type, label: THEORY_ITEM_TYPE_LABELS[type] })),
  ];

  /** Value shown by the type filter. */
  readonly selectedTypeValue = computed(() => this.service.selectedType() ?? ALL_TYPES);

  /** Zero-based page currently listed. */
  readonly currentPage = this.service.currentPage;

  /** Questions of the current page. */
  readonly pageItems = computed(() => (this.items.hasValue() ? this.items.value().content : []));

  /** Number of questions of the bank across every page, with the current filter. */
  readonly totalItems = computed(() =>
    this.items.hasValue() ? this.items.value().totalElements : 0,
  );

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => (this.items.hasValue() ? this.items.value().totalPages : 0));

  constructor() {
    // A page past the end (e.g. after deleting the last question of the last
    // page) comes back empty: move to the last page that still has questions.
    effect(() => {
      const pages = this.totalPages();
      if (pages > 0 && this.pageItems().length === 0 && this.currentPage() >= pages) {
        this.service.goToPage(pages - 1);
      }
    });
  }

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

  /**
   * Lists another page of the bank.
   * @param page zero-based page number
   */
  goToPage(page: number): void {
    this.service.goToPage(page);
  }

  /**
   * Navigates to create a new question in the bank.
   */
  goToCreateQuestion(): void {
    void this.router.navigate(['/challenges/theoretical/questions/new']);
  }

  /**
   * Navigates to edit a question when its table row is clicked.
   */
  onRowClick(row: GenericTableRow): void {
    if (row['itemId']) {
      void this.router.navigate(['/challenges/theoretical/questions', row['itemId'], 'edit']);
    }
  }
}
