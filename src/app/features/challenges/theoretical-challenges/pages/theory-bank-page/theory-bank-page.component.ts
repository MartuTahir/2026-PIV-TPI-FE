import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSubtitle,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  BANK_SORT_FIELDS,
  BankSort,
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  isTheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import { TheoryBankTableComponent } from '../../ui/theory-bank-table/theory-bank-table.component';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/** Order the backend applies when none is asked for: newest questions first. */
export const DEFAULT_SORT = 'item_id,desc';

/** Wait after the last keystroke before searching, so each letter is not a request. */
export const SEARCH_DELAY_MS = 300;

/**
 * Orders offered to the professor, as `field,dir` values the backend
 * understands. The table does not sort by itself: it would only reorder the
 * current page, and by the text it shows (a date as dd/mm/yyyy, "v2 de 3").
 */
export const SORT_OPTIONS: GenericSelectOption[] = [
  { value: DEFAULT_SORT, label: 'Más nuevas primero' },
  { value: 'item_id,asc', label: 'Más antiguas primero' },
  { value: 'updated_at,desc', label: 'Editadas más recientemente' },
  { value: 'updated_at,asc', label: 'Editadas hace más tiempo' },
  { value: 'statement,asc', label: 'Enunciado de la A a la Z' },
  { value: 'statement,desc', label: 'Enunciado de la Z a la A' },
  { value: 'version_number,desc', label: 'Con más versiones primero' },
];

/**
 * Reads a sort option value.
 * @param value a `field,dir` value
 * @returns the order, or undefined for the default or an unknown value
 */
export const parseSortOption = (value: string): BankSort | undefined => {
  const [field, direction] = value.split(',');
  if (value === DEFAULT_SORT || (direction !== 'asc' && direction !== 'desc')) {
    return undefined;
  }
  const known = BANK_SORT_FIELDS.find(candidate => candidate === field);
  return known ? { field: known, direction } : undefined;
};

/**
 * Professor-facing listing of the theory question bank (Tema 04), paginated,
 * filtered by question type, searched and ordered on the server (HU58).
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
    GenericInput,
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
            Las preguntas que cargaste. Editar una crea una versión nueva sin tocar las anteriores
            ni los cuestionarios que ya la usan: cada cuestionario guarda su propia copia.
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

      <div class="bank-filters">
        <div class="bank-search">
          <generic-input
            type="search"
            label="Buscar por enunciado"
            placeholder="Ej.: encapsulamiento"
            [value]="searchInput()"
            (valueChange)="onSearchInput($event)"
          />
        </div>
        <div class="bank-filter">
          <generic-select
            label="Tipo de pregunta"
            [options]="typeOptions"
            [value]="selectedTypeValue()"
            (valueChange)="onTypeChange($event)"
          />
        </div>
        <div class="bank-filter">
          <generic-select
            label="Ordenar por"
            [options]="sortOptions"
            [value]="selectedSortValue()"
            (valueChange)="onSortChange($event)"
          />
        </div>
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
        <generic-empty-state [title]="emptyTitle()" [description]="emptyDescription()">
          @if (service.search()) {
            <generic-button action variant="ghost" (click)="clearSearch()">
              Limpiar búsqueda
            </generic-button>
          } @else {
            <generic-button action variant="magenta" (click)="goToCreateQuestion()">
              Nueva pregunta
            </generic-button>
          }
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

      .bank-filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 1rem;
      }

      .bank-search {
        flex: 1 1 18rem;
        max-width: 28rem;
      }

      .bank-filter {
        flex: 0 1 16rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankPageComponent {
  protected readonly service = inject(TheoryBankService);
  private readonly router = inject(Router);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** Text typed in the search box, ahead of the search actually applied. */
  readonly searchInput = signal(this.service.search());

  /** Orders offered in the "Ordenar por" select. */
  readonly sortOptions = SORT_OPTIONS;

  /** Value shown by the "Ordenar por" select. */
  readonly selectedSortValue = computed(() => {
    const sort = this.service.sort();
    return sort ? `${sort.field},${sort.direction}` : DEFAULT_SORT;
  });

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
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
    // A page past the end (e.g. after deleting the last question of the last
    // page) comes back empty: move to the last page that still has questions.
    effect(() => {
      const pages = this.totalPages();
      if (pages > 0 && this.pageItems().length === 0 && this.currentPage() >= pages) {
        this.service.goToPage(pages - 1);
      }
    });
  }

  /** Title of the empty state, which depends on the search and the filter applied. */
  readonly emptyTitle = computed(() => {
    const search = this.service.search();
    const type = this.service.selectedType();
    if (search) {
      return `Ninguna pregunta coincide con «${search}»`;
    }
    return type
      ? `No tenés preguntas de tipo ${THEORY_ITEM_TYPE_LABELS[type].toLowerCase()}`
      : 'Todavía no cargaste ninguna pregunta';
  });

  /** Hint of the empty state: how to find something, or how to start the bank. */
  readonly emptyDescription = computed(() =>
    this.service.search() || this.service.selectedType()
      ? 'Probá con otras palabras o con otro tipo de pregunta.'
      : 'Cuando cargues una pregunta, va a aparecer acá con su número de versión.',
  );

  /**
   * Searches the typed text once the professor stops typing for a moment.
   * @param text the current text of the search box
   */
  onSearchInput(text: string): void {
    this.searchInput.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.service.searchStatements(text), SEARCH_DELAY_MS);
  }

  /** Empties the search box and lists the whole bank again. */
  clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchInput.set('');
    this.service.searchStatements('');
  }

  /**
   * Applies the order chosen in "Ordenar por".
   * @param value the selected `field,dir` option value
   */
  onSortChange(value: string): void {
    this.service.sortBy(parseSortOption(value));
  }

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
