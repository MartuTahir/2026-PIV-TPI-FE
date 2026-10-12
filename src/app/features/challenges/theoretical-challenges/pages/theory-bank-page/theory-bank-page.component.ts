import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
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
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  BANK_SORT_FIELDS,
  BankPage,
  BankSort,
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  TheoryItemSummary,
  isTheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import { TheoryBankTableComponent } from '../../ui/theory-bank-table/theory-bank-table.component';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/** Order the backend applies when none is asked for: newest questions first. */
export const DEFAULT_SORT = 'item_id,desc';

/** Wait after the last keystroke before searching, so each letter does not trigger requests. */
export const SEARCH_DELAY_MS = 500;

/** Minimum characters required to trigger automatic live search. */
export const SEARCH_MIN_LENGTH = 2;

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
    GenericTitle,
    TheoryBankTableComponent,
  ],
  template: `
    <app-theory-nav />
    <section class="bank-page">
      <header class="bank-header">
        <div class="bank-title">
          <generic-title [level]="2">Banco de preguntas</generic-title>
          @if (items.hasValue()) {
            <generic-badge tone="cyan" appearance="outline">
              {{ totalItems() }} {{ totalItems() === 1 ? 'pregunta' : 'preguntas' }}
            </generic-badge>
          }
        </div>
        <div class="bank-header-actions">
          <generic-button variant="secondary" (click)="goToGenerator()">
            Generar con IA
          </generic-button>
          <generic-button variant="magenta" (click)="goToCreateQuestion()">
            Nueva pregunta
          </generic-button>
        </div>
      </header>

      @if (showCreatedBanner()) {
        <div class="created-banner" role="status">
          <span>{{ created() ? 'Pregunta #' + created() + ' creada' : 'Pregunta creada' }}</span>
          <generic-button variant="ghost" size="sm" (click)="dismissCreatedBanner()">
            Cerrar
          </generic-button>
        </div>
      }

      <div class="bank-filters">
        <div class="bank-search">
          <generic-input
            type="search"
            label="Buscar por enunciado"
            placeholder="Ej.: encapsulamiento"
            [value]="searchInput()"
            (valueChange)="onSearchInput($event)"
            (keydown.enter)="applySearch()"
          />
          <generic-button variant="secondary" (click)="applySearch()">Buscar</generic-button>
          @if (service.search()) {
            <generic-button variant="ghost" (click)="clearSearch()">Limpiar</generic-button>
          }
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

      @if (items.isLoading() && !lastPage()) {
        <generic-spinner label="Buscando tus preguntas..." />
      } @else if (items.error() && !lastPage()) {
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
        <div class="bank-table-container">
          @if (items.error()) {
            <generic-callout tone="red" title="No pudimos actualizar las preguntas">
              <p>El servicio no respondió al filtrar. Probá de nuevo en unos segundos.</p>
              <generic-button variant="ghost" size="sm" (click)="items.reload()">
                Reintentar
              </generic-button>
            </generic-callout>
          }
          <app-theory-bank-table [items]="pageItems()" (rowClick)="onRowClick($event)" />
          <app-bank-pager
            label="Paginación del banco"
            [page]="currentPage()"
            [totalPages]="totalPages()"
            (pageChange)="goToPage($event)"
          />
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1rem 1.5rem;
      }

      .bank-page {
        display: grid;
        gap: 0.75rem;
      }

      .bank-table-container {
        display: grid;
        gap: 0.75rem;
        align-content: start;
      }

      .bank-header {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
        align-items: center;
        justify-content: space-between;
      }

      .bank-title {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }

      .created-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 0.25rem 0.25rem 0.25rem 1rem;
        border: 1px solid var(--tpi-success);
        border-radius: var(--tpi-radius-md);
        color: var(--tpi-success);
        font-weight: 600;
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
        display: flex;
        gap: 0.5rem;
        align-items: flex-end;
        flex: 1 1 24rem;
        max-width: 38rem;
      }

      .bank-search generic-input {
        flex: 1;
      }

      .bank-filter {
        flex: 0 1 13rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankPageComponent implements OnInit {
  protected readonly service = inject(TheoryBankService);
  private readonly router = inject(Router);

  /** Optional item ID when arriving from question-editor-page upon creation. */
  readonly created = input<string | undefined>();
  readonly createdDismissed = signal(false);
  readonly showCreatedBanner = computed(() => !!this.created() && !this.createdDismissed());

  ngOnInit(): void {
    if (this.created()) {
      this.service.resetFilters();
      this.searchInput.set('');
    }
    this.service.items.reload();
  }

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

  /**
   * Last successfully fetched page of bank items.
   * Angular's `httpResource` clears its `value` (and `hasValue()` drops to false)
   * whenever request parameters change. Preserving the last known good page
   * across refetches prevents the UI from tearing down the table and flashing
   * the spinner on sub-second queries.
   */
  readonly lastPage = linkedSignal<
    BankPage<TheoryItemSummary> | undefined,
    BankPage<TheoryItemSummary> | undefined
  >({
    source: () => this.items.value(),
    computation: (current, prev) => current ?? prev?.value,
  });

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
  readonly pageItems = computed(() => this.lastPage()?.content ?? []);

  /** Number of questions of the bank across every page, with the current filter. */
  readonly totalItems = computed(() => this.lastPage()?.totalElements ?? 0);

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => this.lastPage()?.totalPages ?? 0);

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
   * Updates typed text in the signal without triggering network requests while typing.
   * @param text the current text of the search box
   */
  onSearchInput(text: string): void {
    this.searchInput.set(text);
  }

  /**
   * Applies the search query to the backend when clicking Buscar or pressing Enter.
   */
  applySearch(): void {
    this.service.searchStatements(this.searchInput());
  }

  /** Empties the search box and lists the whole bank again. */
  clearSearch(): void {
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
   * HU85: opens the question generator of LLM, where the professor asks for
   * generated questions to review and import into this bank.
   */
  goToGenerator(): void {
    void this.router.navigate(['/challenges/theoretical/generator']);
  }

  /**
   * Navigates to edit a question when its table row is clicked.
   */
  onRowClick(row: GenericTableRow): void {
    if (row['itemId']) {
      void this.router.navigate(['/challenges/theoretical/questions', row['itemId'], 'edit']);
    }
  }

  /**
   * Dismisses the created question notification and clears the query param.
   */
  dismissCreatedBanner(): void {
    this.createdDismissed.set(true);
    void this.router.navigate([], {
      queryParams: { created: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
