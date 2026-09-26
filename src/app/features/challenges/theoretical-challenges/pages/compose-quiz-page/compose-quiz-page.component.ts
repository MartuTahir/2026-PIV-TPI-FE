import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../core/http';
import { ComposeQuestionRequest } from '../../data-access/content-catalog.models';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import {
  BANK_PAGE_SIZE,
  BankPage,
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  TheoryItemSummary,
  TheoryItemType,
  isTheoryItemType,
} from '../../data-access/theory-bank.models';
import { bankPageRequest } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';

/** A question chosen for the content being composed, with its points as raw text. */
interface SelectedQuestion {
  item: TheoryItemSummary;
  pointsInput: string;
}

/** Type filter value that stands for "every type". */
const ALL_TYPES = 'ALL';

/** An engine challenge id: the UUID the engine sends in the authoring redirect (HU64). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The puntaje every content must add up to exactly (CI-69). */
const FULL_SCORE_CENTS = 10000;

/**
 * Parses a points input (accepting "," or "." as the decimal separator) into
 * cents, so the live sum never drifts from floating-point rounding.
 * @param raw the text typed in the points field
 * @returns the amount in cents, or 0 when it cannot be parsed
 */
const toCents = (raw: string): number => {
  const parsed = Number(raw.replace(',', '.'));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

/**
 * Formats cents back as an Argentine-style decimal string.
 * @param cents the amount in cents
 * @returns the amount formatted with a comma, e.g. "100,00"
 */
const formatCents = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');

/**
 * "Armar cuestionario" (HU60 CA2): the professor picks questions from the
 * bank, orders them and assigns points that must add up to exactly 100,00.
 * The bank comes one page at a time and can be filtered by type (HU58); the
 * chosen questions survive changing the page or the filter.
 */
@Component({
  selector: 'app-compose-quiz-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    BankPagerComponent,
    RouterLink,
  ],
  template: `
    <section class="compose-page">
      <header>
        <generic-title [level]="2">Armar cuestionario</generic-title>
        <generic-subtitle>
          Elegi preguntas de tu banco, ordenalas y reparti el puntaje hasta llegar a 100,00.
        </generic-subtitle>
      </header>

      @if (bankIsEmpty()) {
        <generic-empty-state
          title="Todavia no tenes preguntas en tu banco"
          description="Cargá preguntas en tu banco antes de armar un cuestionario."
        >
          <a action routerLink="/challenges/theoretical/bank">
            <generic-button variant="magenta">Ir al banco de preguntas</generic-button>
          </a>
        </generic-empty-state>
      } @else {
        <div class="compose-columns">
          <generic-card padding="md">
            <h3>Banco disponible</h3>
            <div class="bank-filter">
              <generic-select
                label="Tipo de pregunta"
                [options]="typeOptions"
                [value]="selectedTypeValue()"
                (valueChange)="onTypeChange($event)"
              />
            </div>
            @if (bank.isLoading()) {
              <generic-spinner label="Buscando tu banco de preguntas..." />
            } @else if (bank.error()) {
              <generic-callout tone="red" title="No pudimos traer tu banco">
                <p>
                  El servicio de desafios teoricos no respondio. Proba de nuevo en unos segundos.
                </p>
                <generic-button variant="ghost" size="sm" (click)="bank.reload()">
                  Reintentar
                </generic-button>
              </generic-callout>
            } @else {
              @if (pageItems().length === 0) {
                <p class="hint">No tenés preguntas de este tipo en tu banco.</p>
              } @else if (availableItems().length === 0) {
                <p class="hint">Ya agregaste todas las preguntas de esta página.</p>
              }
              <ul class="bank-list">
                @for (item of availableItems(); track item.itemVersionId) {
                  <li class="bank-row">
                    <div>
                      <p class="statement">{{ item.statement }}</p>
                      <generic-badge tone="cyan" appearance="outline" size="sm">
                        {{ typeLabel(item) }}
                      </generic-badge>
                    </div>
                    <generic-button variant="ghost" size="sm" (click)="addItem(item)">
                      Agregar
                    </generic-button>
                  </li>
                }
              </ul>
              <app-bank-pager
                label="Paginación del banco disponible"
                [page]="bankPage()"
                [totalPages]="totalPages()"
                (pageChange)="goToBankPage($event)"
              />
            }
          </generic-card>

          <generic-card padding="md">
            <h3>Tu cuestionario</h3>
            @if (selected().length === 0) {
              <p class="hint">Agrega preguntas del banco para empezar.</p>
            } @else {
              <ol class="selected-list">
                @for (
                  selection of selected();
                  track selection.item.itemVersionId;
                  let index = $index
                ) {
                  <li class="selected-row">
                    <div class="selected-order">{{ index + 1 }}</div>
                    <div class="selected-body">
                      <p class="statement">{{ selection.item.statement }}</p>
                      <generic-badge tone="cyan" appearance="outline" size="sm">
                        {{ typeLabel(selection.item) }}
                      </generic-badge>
                    </div>
                    <generic-input
                      placeholder="Puntaje"
                      [value]="selection.pointsInput"
                      (valueChange)="setPoints(index, $event)"
                    />
                    <div class="selected-actions">
                      <generic-button
                        variant="ghost"
                        size="sm"
                        [disabled]="index === 0"
                        (click)="moveUp(index)"
                      >
                        Subir
                      </generic-button>
                      <generic-button
                        variant="ghost"
                        size="sm"
                        [disabled]="index === selected().length - 1"
                        (click)="moveDown(index)"
                      >
                        Bajar
                      </generic-button>
                      <generic-button variant="ghost" size="sm" (click)="removeItem(index)">
                        Quitar
                      </generic-button>
                    </div>
                  </li>
                }
              </ol>
            }

            <footer class="compose-footer">
              <generic-badge [tone]="sumTone()" appearance="solid">
                Suma: {{ sumLabel() }} / 100,00
              </generic-badge>
              @if (!canSave() && disabledReason(); as reason) {
                <p class="disabled-reason">{{ reason }}</p>
              }
              @if (submitError(); as errorMessage) {
                <generic-callout tone="red" title="No se pudo guardar">
                  <p>{{ errorMessage }}</p>
                </generic-callout>
              }
              <generic-button
                variant="green"
                [disabled]="!canSave() || submitting()"
                (click)="save()"
              >
                {{ submitting() ? 'Guardando...' : 'Guardar' }}
              </generic-button>
            </footer>
          </generic-card>
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .compose-page {
        display: grid;
        gap: 1.25rem;
      }

      .compose-columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1.25rem;
        align-items: start;
      }

      h3 {
        margin: 0 0 0.75rem;
      }

      .bank-filter {
        max-width: 18rem;
        margin-bottom: 0.75rem;
      }

      app-bank-pager {
        display: block;
        margin-top: 0.75rem;
      }

      .hint {
        color: var(--tpi-text-secondary, #4b5563);
      }

      .bank-list,
      .selected-list {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .bank-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .selected-row {
        display: grid;
        grid-template-columns: auto 1fr auto auto;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .selected-order {
        font-weight: 700;
      }

      .statement {
        margin: 0 0 0.25rem;
      }

      .selected-actions {
        display: flex;
        gap: 0.25rem;
      }

      .compose-footer {
        margin-top: 1rem;
        display: grid;
        gap: 0.75rem;
        justify-items: start;
      }

      .disabled-reason {
        margin: 0;
        font-size: 0.875rem;
        color: var(--tpi-gold-400, #f59e0b);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComposeQuizPageComponent {
  private readonly httpService = inject(HttpGenericService);
  private readonly contentCatalog = inject(ContentCatalogService);
  private readonly router = inject(Router);

  /**
   * The engine challenge, bound from `/authoring/:challengeId` when the
   * professor arrives through the engine redirect (HU64, HU70).
   */
  readonly challengeId = input<string>();

  /** Question type the bank is filtered by, if any. */
  readonly bankType = signal<TheoryItemType | undefined>(undefined);

  /** Zero-based page of the bank being browsed. */
  readonly bankPage = signal(0);

  /** One page of the professor's own bank, paginated and filtered on the server. */
  readonly bank = this.httpService.resource<BankPage<TheoryItemSummary>>(() =>
    bankPageRequest({ type: this.bankType(), page: this.bankPage(), size: BANK_PAGE_SIZE }),
  );

  /** Options of the type filter: every type first, then one per type. */
  readonly typeOptions: GenericSelectOption[] = [
    { value: ALL_TYPES, label: 'Todos los tipos' },
    ...THEORY_ITEM_TYPES.map(type => ({ value: type, label: THEORY_ITEM_TYPE_LABELS[type] })),
  ];

  /** Value shown by the type filter. */
  readonly selectedTypeValue = computed(() => this.bankType() ?? ALL_TYPES);

  /** Questions of the bank page being browsed. */
  readonly pageItems = computed(() => (this.bank.hasValue() ? this.bank.value().content : []));

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => (this.bank.hasValue() ? this.bank.value().totalPages : 0));

  /**
   * Whether the professor has no question at all to compose with: the whole
   * bank, without a filter, is empty and nothing was chosen.
   */
  readonly bankIsEmpty = computed(
    () =>
      this.bank.hasValue() &&
      this.bank.value().totalElements === 0 &&
      this.bankType() === undefined &&
      this.selected().length === 0,
  );

  /** Questions chosen for the content, in their final order. */
  readonly selected = signal<SelectedQuestion[]>([]);

  /** Whether the composition request is in flight. */
  readonly submitting = signal(false);

  /** The last composition error, or null when there is none to show. */
  readonly submitError = signal<string | null>(null);

  /** Questions of the current bank page not chosen yet. */
  readonly availableItems = computed(() => {
    const chosen = new Set(this.selected().map(selection => selection.item.itemVersionId));
    return this.pageItems().filter(item => !chosen.has(item.itemVersionId));
  });

  /** The live sum of the chosen points, in cents to avoid floating-point drift. */
  readonly totalCents = computed(() =>
    this.selected().reduce((sum, selection) => sum + toCents(selection.pointsInput), 0),
  );

  /** User-facing sum, e.g. "60,00". */
  readonly sumLabel = computed(() => formatCents(this.totalCents()));

  /** Badge tone: green once the sum is exact, gold while it still needs adjusting. */
  readonly sumTone = computed(() => (this.totalCents() === FULL_SCORE_CENTS ? 'green' : 'gold'));

  /** Whether every chosen question has a positive score. */
  readonly everyPointIsPositive = computed(
    () =>
      this.selected().length > 0 &&
      this.selected().every(selection => toCents(selection.pointsInput) > 0),
  );

  /** Explains why "Guardar" is disabled (HU70 CA). */
  readonly disabledReason = computed(() => {
    const id = this.challengeId()?.trim();
    if (!id || !UUID_PATTERN.test(id)) {
      return 'Falta el identificador del desafío (UUID) asignado por el motor.';
    }
    if (this.selected().length === 0) {
      return 'Agregá al menos una pregunta de tu banco para componer el cuestionario.';
    }
    if (!this.everyPointIsPositive()) {
      return 'Todas las preguntas seleccionadas deben tener un puntaje mayor a 0.';
    }
    if (this.totalCents() < FULL_SCORE_CENTS) {
      return `Faltan ${formatCents(FULL_SCORE_CENTS - this.totalCents())} puntos para llegar a 100,00.`;
    }
    if (this.totalCents() > FULL_SCORE_CENTS) {
      return `El puntaje supera el total por ${formatCents(this.totalCents() - FULL_SCORE_CENTS)} puntos (debe ser exactamente 100,00).`;
    }
    return null;
  });

  /** Whether "Guardar" can be pressed (HU60 CA2, HU70). */
  readonly canSave = computed(() => this.disabledReason() === null);

  /**
   * Filters the bank by the type chosen, starting again from its first page.
   * @param value the selected option value
   */
  onTypeChange(value: string): void {
    this.bankType.set(isTheoryItemType(value) ? value : undefined);
    this.bankPage.set(0);
  }

  /**
   * Browses another page of the bank.
   * @param page zero-based page number
   */
  goToBankPage(page: number): void {
    this.bankPage.set(page);
  }

  /**
   * Adds a bank question to the content being composed.
   * @param item the question to add
   */
  addItem(item: TheoryItemSummary): void {
    this.selected.update(list => [...list, { item, pointsInput: '' }]);
  }

  /**
   * Removes a chosen question.
   * @param index its position in {@link selected}
   */
  removeItem(index: number): void {
    this.selected.update(list => list.filter((_, current) => current !== index));
  }

  /**
   * Moves a chosen question one place earlier.
   * @param index its current position
   */
  moveUp(index: number): void {
    this.swap(index, index - 1);
  }

  /**
   * Moves a chosen question one place later.
   * @param index its current position
   */
  moveDown(index: number): void {
    this.swap(index, index + 1);
  }

  /**
   * Updates the raw points text of one chosen question.
   * @param index    its position in {@link selected}
   * @param newValue the text typed in the points field
   */
  setPoints(index: number, newValue: string): void {
    this.selected.update(list =>
      list.map((selection, current) =>
        current === index ? { ...selection, pointsInput: newValue } : selection,
      ),
    );
  }

  /** User-facing label of a bank question's type. */
  typeLabel(item: TheoryItemSummary): string {
    return THEORY_ITEM_TYPE_LABELS[item.type] ?? item.type;
  }

  /** Composes the content and, on success, returns to "Mis cuestionarios" (CA3). */
  save(): void {
    const id = this.challengeId()?.trim();
    if (!this.canSave() || !id) {
      return;
    }
    this.submitting.set(true);
    this.submitError.set(null);
    const items: ComposeQuestionRequest[] = this.selected().map((selection, index) => ({
      itemVersionId: selection.item.itemVersionId,
      orden: index + 1,
      puntaje: toCents(selection.pointsInput) / 100,
    }));
    this.contentCatalog.compose(id, items).subscribe({
      next: () => {
        this.submitting.set(false);
        this.contentCatalog.reload();
        void this.router.navigate(['/challenges/theoretical/quizzes']);
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.submitError.set(
          (error.error as { message?: string } | null)?.message ??
            'No se pudo guardar el cuestionario.',
        );
      },
    });
  }

  private swap(fromIndex: number, toIndex: number): void {
    const list = this.selected();
    if (toIndex < 0 || toIndex >= list.length) {
      return;
    }
    const next = [...list];
    [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
    this.selected.set(next);
  }
}
