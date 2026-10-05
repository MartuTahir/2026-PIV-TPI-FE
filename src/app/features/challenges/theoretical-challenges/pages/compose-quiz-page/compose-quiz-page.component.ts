import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { catchError, concatMap, from, switchMap, tap, throwError, toArray } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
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
  DEFAULT_GRADE_SCALE,
  GRADE_SCALES,
  GradeScale,
  convertScaleCents,
  formatCents,
  fullScoreCents,
  gradeScaleLabel,
  gradeScaleOf,
  toScaleCents,
  toStoredCents,
} from '../../data-access/grade-scale';
import {
  BANK_PAGE_SIZE,
  BankPage,
  FieldErrors,
  THEORY_ITEM_TYPE_LABELS,
  THEORY_ITEM_TYPES,
  TheoryItemBase,
  TheoryItemSummary,
  TheoryItemType,
  isTheoryItemType,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import { TheoryBankService, bankPageRequest } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import {
  TheoryItemFormComponent,
  isEditableTheoryItemType,
  joinPositions,
} from '../../ui/theory-item-form/theory-item-form.component';

/** A bank question chosen for the content, with its points as raw text. */
interface BankSelection {
  kind: 'bank';
  key: string;
  /** A listed question or one just created from a draft: only their common fields are used. */
  item: TheoryItemBase;
  pointsInput: string;
}

/**
 * A new question added to the content, still to be filled in. It is saved in
 * the bank when the content is saved, since a content only references bank
 * versions.
 */
interface DraftSelection {
  kind: 'draft';
  key: string;
  type: TheoryItemType;
  pointsInput: string;
}

/** A question of the content being composed, in its final order. */
export type SelectedQuestion = BankSelection | DraftSelection;

/** A draft that the bank rejected while saving the content. */
interface DraftSaveError {
  draftKey: string;
  error: unknown;
}

/** What the side panel shows: the ways to add questions, or the bank. */
type SidePanel = 'add' | 'bank';

/** Type filter value that stands for "every type". */
const ALL_TYPES = 'ALL';

/** Most new questions of one type that can be added at once. */
export const MAX_DRAFTS_PER_ADD = 20;

/** An engine challenge id: the UUID the engine sends in the authoring redirect (HU64). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** The i18n key the service answers when the points do not add up to 100,00 (HU49). */
const TOTAL_MISMATCH_KEY = 'content.points.total-mismatch';

/**
 * Reads the 422 the service answers when the points do not add up to 100,00
 * (HU49): `puntaje: content.points.total-mismatch; suma: 90.00`. The sum comes
 * from the service, so the message says how far the saved points really are
 * from the full score, even if the live sum on screen said otherwise.
 *
 * The sum comes on 100 and the message speaks in the scale the professor loads
 * the points in (HU71): 90.00 on a scale of 10 reads 9,00 of 10,00. It divides
 * exactly, because on that scale every point was sent multiplied by 10.
 * @param error the error of the compose request
 * @param scale the scale the professor loads the points in
 * @returns the message for the professor, or null when it is another error
 */
const totalMismatchMessage = (error: unknown, scale: GradeScale): string | null => {
  const { fieldErrors } = parseBackendError(error);
  if (fieldErrors['puntaje'] !== TOTAL_MISMATCH_KEY) {
    return null;
  }
  const fullScore = fullScoreCents(scale);
  const sum = fieldErrors['suma'];
  if (sum === undefined) {
    return `Los puntajes tienen que sumar exactamente ${formatCents(fullScore)}.`;
  }
  const cents = toScaleCents(toCents(sum) / 100, scale);
  const gap =
    cents < fullScore
      ? `faltan ${formatCents(fullScore - cents)}`
      : `sobran ${formatCents(cents - fullScore)}`;
  return (
    `Los puntajes suman ${formatCents(cents)} y tienen que sumar exactamente ` +
    `${formatCents(fullScore)}: ${gap}.`
  );
};

/**
 * A number with up to 3 whole digits and 2 decimals, with "," or "."
 * (`NUMERIC(5,2)`). The minus sign is read only to say that it is not allowed.
 */
const POINTS_PATTERN = /^-?\d{1,3}([.,]\d{1,2})?$/;

/** What is wrong with the points typed for a question, if anything. */
type PointsProblem = 'empty' | 'invalid' | 'notPositive' | null;

/**
 * Checks the points typed for a question. They have to be positive: a
 * question that takes away points does it through its own penalty, not by
 * being worth less than zero.
 * @param raw the text typed in the points field
 * @returns the problem found, or null when the points can be sent
 */
const pointsProblem = (raw: string): PointsProblem => {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return 'empty';
  }
  if (!POINTS_PATTERN.test(trimmed)) {
    return 'invalid';
  }
  return toCents(trimmed) <= 0 ? 'notPositive' : null;
};

/** Short text shown under a points field with a problem. */
const POINTS_FIELD_ERRORS: Readonly<Record<Exclude<PointsProblem, null>, string>> = {
  empty: 'Falta',
  invalid: 'No válido',
  notPositive: 'Mayor a 0',
};

/**
 * Names the questions of the content in a message: "la pregunta 2" or
 * "las preguntas 2 y 4".
 * @param positions one-based positions
 * @returns the questions named for a message
 */
const questionsNamed = (positions: number[]): string =>
  positions.length === 1
    ? `la pregunta ${positions[0]}`
    : `las preguntas ${joinPositions(positions)}`;

/**
 * Tells a draft rejected by the bank apart from any other save error.
 * @param value what the save pipeline failed with
 * @returns true when it names the draft that failed
 */
const isDraftSaveError = (value: unknown): value is DraftSaveError =>
  typeof value === 'object' && value !== null && 'draftKey' in value;

/**
 * "Armar cuestionario" (HU60 CA2): the professor builds the content from new
 * questions or from the bank, orders them and assigns points that must add up
 * to exactly the full score of the scale chosen: 10,00 or 100,00 (HU71), sent
 * always on 100. New questions are added empty, one or several of a type
 * at a time, and filled in right in the content; saving creates them in the
 * bank first and then composes the content. The bank comes one page at a
 * time and can be filtered by type (HU58); the chosen questions survive
 * changing the page or the filter.
 */
@Component({
  selector: 'app-compose-quiz-page',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericIcon,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    BankPagerComponent,
    TheoryItemFormComponent,
  ],
  template: `
    <section class="compose-page">
      <header>
        <generic-title [level]="2">Armar cuestionario</generic-title>
        <generic-subtitle>
          Agregá preguntas nuevas o de tu banco, ordenalas y reparti el puntaje hasta llegar a
          {{ fullScoreLabel() }}.
        </generic-subtitle>
      </header>

      <div class="compose-columns">
        <generic-card padding="md">
          @if (sidePanel() === 'bank') {
            <div class="panel-header">
              <h3>Banco de preguntas</h3>
              <generic-button variant="ghost" size="sm" (click)="showAddOptions()">
                ← Volver
              </generic-button>
            </div>
            <div class="narrow-field">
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
              @if (bankIsEmpty()) {
                <p class="hint">
                  Todavía no tenés preguntas en tu banco. Volvé y agregá una pregunta personalizada.
                </p>
              } @else if (pageItems().length === 0) {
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
                        {{ labelOf(item.type) }}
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
          } @else {
            <h3>Agregar preguntas</h3>
            <div class="add-options">
              <generic-button variant="magenta" (click)="toggleCustomQuestion()">
                Agregar pregunta personalizada
              </generic-button>

              @if (customQuestionOpen()) {
                <section class="custom-question" aria-labelledby="available-items-title">
                  <h4 id="available-items-title">Ítems disponibles</h4>
                  <p class="hint">
                    Elegí del menú desplegable y definí la cantidad para agregar al cuestionario.
                  </p>
                  @for (reset of [draftTypeResets()]; track reset) {
                    <generic-select
                      placeholder="Seleccione el ítem teórico"
                      [options]="draftTypeOptions"
                      [value]="pendingDraftType()"
                      (valueChange)="onDraftTypeChange($event)"
                    />
                  }
                  <div class="quantity-row">
                    <div class="quantity-input">
                      <generic-input
                        label="Cantidad"
                        type="number"
                        [value]="quantityInput()"
                        (valueChange)="quantityInput.set($event)"
                        [error]="quantityError()"
                      />
                    </div>
                    @if (needsConfirmation()) {
                      <generic-button
                        variant="cyan"
                        [disabled]="!canConfirmDrafts()"
                        (click)="confirmDrafts()"
                      >
                        Confirmar
                      </generic-button>
                    }
                  </div>
                </section>
              }

              <generic-button variant="cyan" (click)="showBank()">
                Agregar pregunta del banco
              </generic-button>
            </div>
          }
        </generic-card>

        <generic-card padding="md">
          <h3>Tu cuestionario</h3>
          <div class="narrow-field">
            <generic-select
              label="Escala de nota"
              [options]="gradeScaleOptions"
              [value]="gradeScaleValue()"
              (valueChange)="onGradeScaleChange($event)"
            />
          </div>
          <p class="hint">
            Los puntajes tienen que sumar {{ fullScoreLabel() }}. Para que una pregunta reste al
            errarla, activá su penalización al editarla.
          </p>
          @if (selected().length === 0) {
            <p class="hint">Agregá una pregunta personalizada o de tu banco para empezar.</p>
          } @else {
            <ol
              class="selected-list"
              cdkDropList
              cdkDropListLockAxis="y"
              (cdkDropListDropped)="dropQuestion($event)"
            >
              @for (selection of selected(); track selection.key; let index = $index) {
                <li class="selected-row" cdkDrag>
                  <div class="selected-order">{{ index + 1 }}</div>
                  <div class="selected-body">
                    @if (selection.kind === 'draft') {
                      <p class="statement">
                        {{ draftStatement(selection.key) || 'Nueva pregunta sin enunciado' }}
                      </p>
                      <div class="badges">
                        <generic-badge tone="cyan" appearance="outline" size="sm">
                          {{ labelOf(selection.type) }}
                        </generic-badge>
                        @if (isDraftComplete(selection.key)) {
                          <generic-badge tone="green" appearance="outline" size="sm">
                            Completa
                          </generic-badge>
                        } @else {
                          <generic-badge tone="gold" appearance="outline" size="sm">
                            Sin completar
                          </generic-badge>
                        }
                      </div>
                    } @else {
                      <p class="statement">{{ selection.item.statement }}</p>
                      <generic-badge tone="cyan" appearance="outline" size="sm">
                        {{ labelOf(selection.item.type) }}
                      </generic-badge>
                    }
                  </div>
                  <generic-input
                    placeholder="Puntaje"
                    [value]="selection.pointsInput"
                    (valueChange)="setPoints(index, $event)"
                    [error]="pointsFieldError(selection.pointsInput)"
                  />
                  <div class="selected-actions">
                    <div class="action-buttons">
                      @if (selection.kind === 'draft') {
                        @if (isExpanded(selection.key)) {
                          <generic-button
                            class="close-editor"
                            variant="ghost"
                            size="sm"
                            title="Cerrar"
                            (click)="toggleDraftEditor(selection.key)"
                          >
                            <generic-icon name="close" [size]="14" />
                            <span class="visually-hidden">Cerrar</span>
                          </generic-button>
                        } @else {
                          <generic-button
                            variant="ghost"
                            size="sm"
                            (click)="toggleDraftEditor(selection.key)"
                          >
                            Editar
                          </generic-button>
                        }
                      }
                      <generic-button
                        class="remove-question"
                        variant="ghost"
                        size="sm"
                        title="Quitar"
                        (click)="removeItem(index)"
                      >
                        <svg
                          class="trash-icon"
                          viewBox="0 0 24 24"
                          width="14"
                          height="14"
                          aria-hidden="true"
                        >
                          <path
                            d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z"
                          />
                        </svg>
                        <span class="visually-hidden">Quitar</span>
                      </generic-button>
                    </div>
                    <!-- The grip: drag from here, or focus it and use the arrow keys -->
                    <span
                      #dragHandle
                      class="drag-handle"
                      cdkDragHandle
                      role="button"
                      tabindex="0"
                      title="Arrastrá para mover la pregunta"
                      [attr.aria-label]="
                        'Mover la pregunta ' +
                        (index + 1) +
                        ': arrastrala o usá las flechas arriba y abajo'
                      "
                      (keydown.arrowup)="moveWithKeyboard($event, index, -1)"
                      (keydown.arrowdown)="moveWithKeyboard($event, index, 1)"
                    >
                      <span></span>
                      <span></span>
                      <span></span>
                    </span>
                  </div>
                  @if (selection.kind === 'draft') {
                    @let problems = draftProblems(selection.key);
                    @if (problems.length > 0) {
                      <ul
                        class="draft-problems"
                        [attr.aria-label]="'Falta en la pregunta ' + (index + 1)"
                      >
                        @for (problem of problems; track problem) {
                          <li>{{ problem }}</li>
                        }
                      </ul>
                    }
                    <!-- Stays rendered while closed so what was typed is kept -->
                    <div class="draft-editor" [hidden]="!isExpanded(selection.key)">
                      <app-theory-item-form
                        [key]="selection.key"
                        [type]="selection.type"
                        [fieldErrors]="draftErrors()[selection.key] ?? {}"
                      />
                    </div>
                  }
                </li>
              }
            </ol>
          }

          <footer class="compose-footer">
            <div class="sum-row">
              <generic-badge [tone]="sumTone()" appearance="solid">
                Suma: {{ sumLabel() }} / {{ fullScoreLabel() }}
              </generic-badge>
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="selected().length === 0"
                (click)="splitPointsEvenly()"
              >
                Repartir equitativamente
              </generic-button>
            </div>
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
        grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
        gap: 1.25rem;
        align-items: start;
      }

      @media (width <= 960px) {
        .compose-columns {
          grid-template-columns: minmax(0, 1fr);
        }
      }

      h3 {
        margin: 0 0 0.75rem;
      }

      h4 {
        margin: 0;
      }

      .panel-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        margin-bottom: 0.5rem;
      }

      .panel-header h3 {
        margin: 0;
      }

      .add-options {
        display: grid;
        gap: 0.75rem;
      }

      .custom-question {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: 0.375rem;
      }

      .custom-question .hint {
        margin: 0;
      }

      .quantity-row {
        display: flex;
        align-items: flex-end;
        gap: 0.75rem;
      }

      .quantity-input {
        width: 8rem;
      }

      .narrow-field {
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
        grid-template-columns: auto 1fr 7rem auto;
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

      .badges {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
      }

      .selected-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
      }

      .action-buttons {
        display: flex;
        gap: 0.25rem;
      }

      .trash-icon {
        display: block;
        fill: currentcolor;
      }

      .drag-handle {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 0.25rem 0.5rem;
        cursor: grab;
        border-radius: 0.25rem;
      }

      .drag-handle > span {
        display: block;
        width: 1.25rem;
        height: 2px;
        border-radius: 1px;
        background: var(--tpi-text-secondary, #9ca3af);
      }

      .drag-handle:hover > span,
      .drag-handle:focus-visible > span {
        background: var(--tpi-cyan-400, #22d3ee);
      }

      .drag-handle:focus-visible {
        outline: 2px solid var(--tpi-cyan-400, #22d3ee);
      }

      .selected-row.cdk-drag-preview {
        border: 1px solid var(--tpi-cyan-400, #22d3ee);
        border-radius: 0.375rem;
        background: var(--tpi-surface, #1f2937);
        box-shadow: 0 8px 24px rgb(0 0 0 / 35%);
      }

      .selected-row.cdk-drag-placeholder {
        opacity: 0.3;
      }

      .selected-list.cdk-drop-list-dragging .selected-row:not(.cdk-drag-placeholder) {
        transition: transform 200ms ease;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .draft-editor {
        grid-column: 1 / -1;
      }

      .draft-problems {
        grid-column: 2 / -1;
        margin: 0;
        padding-left: 1.25rem;
        font-size: 0.875rem;
        color: var(--tpi-gold-400, #f59e0b);
      }

      .sum-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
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
  private readonly bankService = inject(TheoryBankService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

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

  /** The scale the professor loads the points in (HU71); they are sent on 100. */
  readonly gradeScale = signal<GradeScale>(DEFAULT_GRADE_SCALE);

  /** Options of the scale selector, "0 a 100" first. */
  readonly gradeScaleOptions: GenericSelectOption[] = GRADE_SCALES.map(scale => ({
    value: String(scale),
    label: gradeScaleLabel(scale),
  }));

  /** Value shown by the scale selector. */
  readonly gradeScaleValue = computed(() => String(this.gradeScale()));

  /** What the points have to add up to, in cents of the scale: 1000 or 10000. */
  readonly fullScore = computed(() => fullScoreCents(this.gradeScale()));

  /** {@link fullScore} for the professor, e.g. "10,00". */
  readonly fullScoreLabel = computed(() => formatCents(this.fullScore()));

  /** Value shown by the type filter. */
  readonly selectedTypeValue = computed(() => this.bankType() ?? ALL_TYPES);

  /** Questions of the bank page being browsed. */
  readonly pageItems = computed(() => (this.bank.hasValue() ? this.bank.value().content : []));

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => (this.bank.hasValue() ? this.bank.value().totalPages : 0));

  /**
   * Whether the professor has no question at all in the bank: the whole
   * bank, without a filter, is empty and nothing was chosen from it.
   */
  readonly bankIsEmpty = computed(
    () =>
      this.bank.hasValue() &&
      this.bank.value().totalElements === 0 &&
      this.bankType() === undefined &&
      this.selected().every(selection => selection.kind === 'draft'),
  );

  /** Questions chosen for the content, in their final order. */
  readonly selected = signal<SelectedQuestion[]>([]);

  /** Whether the content is being saved. */
  readonly submitting = signal(false);

  /** The last save error, or null when there is none to show. */
  readonly submitError = signal<string | null>(null);

  /** What the side panel is showing. */
  readonly sidePanel = signal<SidePanel>('add');

  /** Whether the "Agregar pregunta personalizada" block is open. */
  readonly customQuestionOpen = signal(false);

  /** Options of the new question menu; types without an editor yet are disabled. */
  readonly draftTypeOptions: GenericSelectOption[] = THEORY_ITEM_TYPES.map(type =>
    isEditableTheoryItemType(type)
      ? { value: type, label: THEORY_ITEM_TYPE_LABELS[type] }
      : { value: type, label: `${THEORY_ITEM_TYPE_LABELS[type]} (próximamente)`, disabled: true },
  );

  /** Type picked in the new question menu while it waits for "Confirmar". */
  readonly pendingDraftType = signal<TheoryItemType | ''>('');

  /** Bumped to redraw the new question menu back on its placeholder. */
  readonly draftTypeResets = signal(0);

  /** How many new questions to add, as raw text. */
  readonly quantityInput = signal('1');

  /** {@link quantityInput} as a whole number, or null when it is not valid. */
  readonly quantity = computed(() => {
    const raw = this.quantityInput().trim();
    const parsed = Number(raw);
    return /^\d+$/.test(raw) && parsed >= 1 && parsed <= MAX_DRAFTS_PER_ADD ? parsed : null;
  });

  /** Message of an invalid quantity, empty when it is valid. */
  readonly quantityError = computed(() =>
    this.quantity() === null ? `Ingresá un número entero entre 1 y ${MAX_DRAFTS_PER_ADD}.` : '',
  );

  /**
   * Whether adding waits for "Confirmar": always when adding several
   * questions; a single one is added as soon as its type is picked.
   */
  readonly needsConfirmation = computed(
    () => this.quantity() !== 1 || this.pendingDraftType() !== '',
  );

  /** Whether "Confirmar" can add the new questions. */
  readonly canConfirmDrafts = computed(
    () => this.pendingDraftType() !== '' && this.quantity() !== null,
  );

  /** New questions whose editor is open. */
  readonly expandedDrafts = signal<ReadonlySet<string>>(new Set());

  /** Backend validation messages of each new question, by its key. */
  readonly draftErrors = signal<Readonly<Record<string, FieldErrors>>>({});

  /** The editors of the new questions, one per draft. */
  private readonly draftForms = viewChildren(TheoryItemFormComponent);

  /** The grip of each question, in the order of the content. */
  private readonly dragHandles = viewChildren('dragHandle', { read: ElementRef });

  /** Counter behind the key of each new question. */
  private draftSequence = 0;

  /** Questions of the current bank page not chosen yet. */
  readonly availableItems = computed(() => {
    const chosen = new Set(
      this.selected().flatMap(selection =>
        selection.kind === 'bank' ? [selection.item.itemVersionId] : [],
      ),
    );
    return this.pageItems().filter(item => !chosen.has(item.itemVersionId));
  });

  /** One-based positions of the new questions not filled in yet. */
  readonly incompleteDraftPositions = computed(() =>
    this.selected().flatMap((selection, index) =>
      selection.kind === 'draft' && !this.isDraftComplete(selection.key) ? [index + 1] : [],
    ),
  );

  /** The live sum of the chosen points, in cents of the scale to avoid floating-point drift. */
  readonly totalCents = computed(() =>
    this.selected().reduce((sum, selection) => sum + toCents(selection.pointsInput), 0),
  );

  /** User-facing sum, e.g. "60,00". */
  readonly sumLabel = computed(() => formatCents(this.totalCents()));

  /** Badge tone: green once the sum is exact, gold while it still needs adjusting. */
  readonly sumTone = computed(() => (this.totalCents() === this.fullScore() ? 'green' : 'gold'));

  /** One-based positions of the questions whose points have each kind of problem. */
  readonly pointsProblems = computed(() => {
    const found: Record<Exclude<PointsProblem, null>, number[]> = {
      empty: [],
      invalid: [],
      notPositive: [],
    };
    this.selected().forEach((selection, index) => {
      const problem = pointsProblem(selection.pointsInput);
      if (problem) {
        found[problem].push(index + 1);
      }
    });
    return found;
  });

  /** Explains why "Guardar" is disabled (HU70 CA). */
  readonly disabledReason = computed(() => {
    const id = this.challengeId()?.trim();
    if (!id || !UUID_PATTERN.test(id)) {
      return 'Falta el identificador del desafío (UUID) asignado por el motor.';
    }
    if (this.selected().length === 0) {
      return 'Agregá al menos una pregunta para componer el cuestionario.';
    }
    const incomplete = this.incompleteDraftPositions();
    if (incomplete.length === 1) {
      const selection = this.selected()[incomplete[0] - 1];
      const problems = selection ? this.draftProblems(selection.key) : [];
      return `Completá la pregunta ${incomplete[0]}: ${problems.join(' ')}`;
    }
    if (incomplete.length > 1) {
      return `Completá ${questionsNamed(incomplete)}; debajo de cada una dice qué le falta.`;
    }
    const { empty, invalid, notPositive } = this.pointsProblems();
    if (empty.length > 0) {
      return `Falta el puntaje de ${questionsNamed(empty)}.`;
    }
    if (invalid.length > 0) {
      return (
        `El puntaje de ${questionsNamed(invalid)} no es válido: usá hasta 3 enteros y ` +
        '2 decimales, por ejemplo 33,33.'
      );
    }
    if (notPositive.length > 0) {
      return (
        `El puntaje de ${questionsNamed(notPositive)} tiene que ser mayor a 0. Para que una ` +
        'pregunta reste al errarla, activá su penalización.'
      );
    }
    const fullScore = this.fullScore();
    if (this.totalCents() < fullScore) {
      return `Faltan ${formatCents(fullScore - this.totalCents())} puntos para llegar a ${this.fullScoreLabel()}.`;
    }
    if (this.totalCents() > fullScore) {
      return `El puntaje supera el total por ${formatCents(this.totalCents() - fullScore)} puntos (debe ser exactamente ${this.fullScoreLabel()}).`;
    }
    return null;
  });

  /** Whether "Guardar" can be pressed (HU60 CA2, HU70). */
  readonly canSave = computed(() => this.disabledReason() === null);

  /** Shows the professor's bank to pick existing questions from. */
  showBank(): void {
    this.sidePanel.set('bank');
  }

  /** Goes back from the bank to the ways of adding questions. */
  showAddOptions(): void {
    this.sidePanel.set('add');
  }

  /** Opens or closes the new question menu. */
  toggleCustomQuestion(): void {
    this.customQuestionOpen.update(open => !open);
  }

  /**
   * Reacts to a type picked in the new question menu: with a quantity of 1
   * the question is added right away, otherwise it waits for "Confirmar".
   * @param value the selected option value
   */
  onDraftTypeChange(value: string): void {
    if (!isTheoryItemType(value) || !isEditableTheoryItemType(value)) {
      this.pendingDraftType.set('');
      return;
    }
    this.pendingDraftType.set(value);
    if (this.quantity() === 1) {
      this.addDrafts(value, 1);
    }
  }

  /** Adds the picked type as many times as the quantity says. */
  confirmDrafts(): void {
    const type = this.pendingDraftType();
    const count = this.quantity();
    if (type === '' || count === null) {
      return;
    }
    this.addDrafts(type, count);
  }

  /**
   * Adds empty new questions of one type at the end of the content. A single
   * one opens its editor; several stay closed so the list stays readable.
   * @param type  the question type
   * @param count how many to add
   */
  addDrafts(type: TheoryItemType, count: number): void {
    const drafts: DraftSelection[] = Array.from({ length: count }, () => ({
      kind: 'draft',
      key: `draft-${++this.draftSequence}`,
      type,
      pointsInput: '',
    }));
    this.selected.update(list => [...list, ...drafts]);
    if (count === 1) {
      this.expandedDrafts.update(open => new Set([...open, drafts[0].key]));
    }
    this.pendingDraftType.set('');
    this.quantityInput.set('1');
    this.draftTypeResets.update(resets => resets + 1);
  }

  /**
   * Opens or closes the editor of a new question.
   * @param key the draft key
   */
  toggleDraftEditor(key: string): void {
    this.expandedDrafts.update(open => {
      const next = new Set(open);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  /** Whether the editor of a new question is open. */
  isExpanded(key: string): boolean {
    return this.expandedDrafts().has(key);
  }

  /** Statement typed so far for a new question. */
  draftStatement(key: string): string {
    return this.formOf(key)?.statement().trim() ?? '';
  }

  /** Whether a new question has every field its type needs. */
  isDraftComplete(key: string): boolean {
    return this.formOf(key)?.isComplete() ?? false;
  }

  /** What a new question still needs, one message per problem. */
  draftProblems(key: string): string[] {
    return this.formOf(key)?.problems() ?? [];
  }

  /** Short text for a points field with a problem, empty when it is fine. */
  pointsFieldError(raw: string): string {
    const problem = pointsProblem(raw);
    return problem ? POINTS_FIELD_ERRORS[problem] : '';
  }

  /**
   * Splits the full score evenly among every question of the content, the first
   * ones taking the leftover cents: three questions get 33,34, 33,33 and 33,33,
   * or 3,34, 3,33 and 3,33 on a scale of 10.
   */
  splitPointsEvenly(): void {
    const count = this.selected().length;
    if (count === 0) {
      return;
    }
    const fullScore = this.fullScore();
    const base = Math.floor(fullScore / count);
    const remainder = fullScore - base * count;
    this.selected.update(list =>
      list.map((selection, index) => ({
        ...selection,
        pointsInput: formatCents(base + (index < remainder ? 1 : 0)),
      })),
    );
  }

  /**
   * Changes the scale before saving and moves the points already typed to it,
   * so the sum still closes: 50 + 50 on 100 become 5 + 5 on 10 (HU71). Going
   * down may lose a decimal (33,33 becomes 3,33); the live sum then shows the
   * gap. Points left empty or not valid stay as typed.
   * @param value the selected option value
   */
  onGradeScaleChange(value: string): void {
    const previous = this.gradeScale();
    const next = gradeScaleOf(Number(value));
    if (next === previous) {
      return;
    }
    this.gradeScale.set(next);
    this.selected.update(list =>
      list.map(selection =>
        POINTS_PATTERN.test(selection.pointsInput.trim())
          ? {
              ...selection,
              pointsInput: formatCents(
                convertScaleCents(toCents(selection.pointsInput), previous, next),
              ),
            }
          : selection,
      ),
    );
  }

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
    this.selected.update(list => [
      ...list,
      { kind: 'bank', key: `bank-${item.itemVersionId}`, item, pointsInput: '' },
    ]);
  }

  /**
   * Removes a chosen question.
   * @param index its position in {@link selected}
   */
  removeItem(index: number): void {
    this.selected.update(list => list.filter((_, current) => current !== index));
  }

  /**
   * Puts a question where it was dropped in the list.
   * @param event the drop, with the position it left and the one it took
   */
  dropQuestion(event: CdkDragDrop<SelectedQuestion[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const next = [...this.selected()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    this.selected.set(next);
  }

  /**
   * Moves a question one place with the arrow keys and keeps the focus on
   * its grip: re-rendering the list takes the row out of the page for an
   * instant, which would otherwise drop the focus and end the keyboard move.
   * @param event  the key press, whose default scroll is prevented
   * @param index  the question's current position
   * @param offset -1 to move it up, 1 to move it down
   */
  moveWithKeyboard(event: Event, index: number, offset: -1 | 1): void {
    event.preventDefault();
    const target = index + offset;
    if (target < 0 || target >= this.selected().length) {
      return;
    }
    this.swap(index, target);
    afterNextRender(
      () => (this.dragHandles()[target]?.nativeElement as HTMLElement | undefined)?.focus(),
      { injector: this.injector },
    );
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

  /** User-facing label of a question type. */
  labelOf(type: TheoryItemType): string {
    return THEORY_ITEM_TYPE_LABELS[type] ?? type;
  }

  /**
   * Saves the new questions in the bank, one at a time and in order, then
   * composes the content and returns to "Mis cuestionarios" (CA3). Each new
   * question saved becomes a bank question of the content, so a retry after
   * a failure never creates it twice.
   */
  save(): void {
    const id = this.challengeId()?.trim();
    if (!this.canSave() || !id) {
      return;
    }
    const drafts = this.selected().flatMap(selection => {
      const form = selection.kind === 'draft' ? this.formOf(selection.key) : undefined;
      return form ? [{ key: selection.key, request: form.buildRequest() }] : [];
    });
    this.submitting.set(true);
    this.submitError.set(null);
    this.draftErrors.set({});

    from(drafts)
      .pipe(
        concatMap(draft =>
          this.bankService.createItem(draft.request).pipe(
            tap(item => this.replaceDraft(draft.key, item)),
            catchError((error: unknown) =>
              throwError((): DraftSaveError => ({ draftKey: draft.key, error })),
            ),
          ),
        ),
        toArray(),
        switchMap(() => this.contentCatalog.compose(id, this.composeRequest(), this.gradeScale())),
      )
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.contentCatalog.reload();
          void this.router.navigate(['/challenges/theoretical/quizzes']);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          if (isDraftSaveError(error)) {
            this.showDraftError(error);
            return;
          }
          this.submitError.set(
            totalMismatchMessage(error, this.gradeScale()) ??
              ((error as HttpErrorResponse).error as { message?: string } | null)?.message ??
              'No se pudo guardar el cuestionario.',
          );
        },
      });
  }

  private formOf(key: string): TheoryItemFormComponent | undefined {
    return this.draftForms().find(form => form.key() === key);
  }

  /** The content request, once every question is a bank version, with the points on 100. */
  private composeRequest(): ComposeQuestionRequest[] {
    return this.selected().flatMap((selection, index) =>
      selection.kind === 'bank'
        ? [
            {
              itemVersionId: selection.item.itemVersionId,
              orden: index + 1,
              puntaje: toStoredCents(toCents(selection.pointsInput), this.gradeScale()) / 100,
            },
          ]
        : [],
    );
  }

  /** Turns a new question the bank just saved into a bank question of the content. */
  private replaceDraft(key: string, item: TheoryItemBase): void {
    this.selected.update(list =>
      list.map(selection =>
        selection.key === key
          ? {
              kind: 'bank',
              key: `bank-${item.itemVersionId}`,
              item,
              pointsInput: selection.pointsInput,
            }
          : selection,
      ),
    );
  }

  /**
   * Opens the new question the bank rejected, with its errors next to each field.
   * The form has no field for the type, so a type error (a deferred type, HU13)
   * goes in the message itself instead of pointing at fields that are fine.
   */
  private showDraftError({ draftKey, error }: DraftSaveError): void {
    const parsed = parseBackendError(error);
    const position = this.selected().findIndex(selection => selection.key === draftKey) + 1;
    this.draftErrors.set({ [draftKey]: parsed.fieldErrors });
    this.expandedDrafts.update(open => new Set([...open, draftKey]));
    this.submitError.set(
      `No se pudo guardar la pregunta ${position} en tu banco: ` +
        (parsed.generalError ?? parsed.fieldErrors['type'] ?? 'revisá los campos marcados.'),
    );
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
