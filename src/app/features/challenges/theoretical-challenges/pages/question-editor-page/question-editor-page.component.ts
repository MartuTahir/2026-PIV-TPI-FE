import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  FieldErrors,
  MatchingPair,
  parseBackendError,
  TheoryItemRequest,
  TheoryItem,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';

/**
 * Question Editor Page component for creating, editing, and logically deleting
 * theoretical questions across the 4 supported types (HU59, Tasks #3021, #3022, #3023; HU70, Task #3472).
 */
@Component({
  selector: 'app-question-editor-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCheckbox,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericModal,
    GenericBadge,
    GenericCallout,
    GenericSpinner,
  ],
  templateUrl: './question-editor-page.component.html',
  styleUrl: './question-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionEditorPageComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly bankService = inject(TheoryBankService);

  /**
   * Optional itemId input from route param (e.g. /questions/:itemId/edit).
   */
  readonly itemId = input<string | undefined>();

  // State signals
  readonly isEditMode = computed(() => !!this.itemId());
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleteModalOpen = signal(false);
  readonly isDeleting = signal(false);

  // Existing item details in edit mode (HU59 #3023)
  readonly activeItem = signal<TheoryItem | null>(null);

  // Common Question Form Fields
  readonly statement = signal('');
  readonly selectedType = signal<TheoryItemType>('MULTIPLE_CHOICE');

  // Type-specific Editor States (HU59 #3021, HU70 #3472, #3473)
  // 1. MULTIPLE_CHOICE
  readonly mcOptions = signal<string[]>(['', '']);
  readonly mcCorrectIndex = signal<number>(0);
  readonly mcWeights = signal<number[]>([100, 0]);
  readonly mcCustomWeights = signal<boolean>(false);
  readonly mcMultipleAnswers = signal<boolean>(false);

  readonly mcPositiveWeightsSum = computed(() =>
    this.mcWeights()
      .filter(w => w > 0)
      .reduce((acc, w) => acc + w, 0),
  );

  readonly mcHasInvalidWeightRange = computed(() =>
    this.mcWeights().some(w => isNaN(w) || w < -100 || w > 100),
  );

  readonly mcWeightsValid = computed(
    () => !this.mcHasInvalidWeightRange() && this.mcPositiveWeightsSum() === 100,
  );

  // 2. TRUE_FALSE
  readonly tfCorrectValue = signal<boolean>(true);

  // 3. MATCHING
  readonly matchingLeft = signal<string[]>(['', '']);
  readonly matchingRight = signal<string[]>(['', '']);
  readonly matchingPairs = signal<MatchingPair[]>([]);

  // 4. ORDERING
  readonly orderingItems = signal<string[]>(['', '']);

  // Error feedback state (HU59 #3022)
  readonly fieldErrors = signal<FieldErrors>({});
  readonly generalError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Type dropdown options
  readonly typeOptions: GenericSelectOption[] = [
    { value: 'MULTIPLE_CHOICE', label: 'Opción Múltiple' },
    { value: 'TRUE_FALSE', label: 'Verdadero / Falso' },
    { value: 'MATCHING', label: 'Emparejar' },
    { value: 'ORDERING', label: 'Ordenar' },
  ];

  // Options for True/False selector
  readonly tfOptions: GenericSelectOption[] = [
    { value: 'true', label: 'Verdadero' },
    { value: 'false', label: 'Falso' },
  ];

  ngOnInit(): void {
    const id = this.itemId();
    if (id) {
      this.loadItem(Number(id));
    }
  }

  /**
   * Loads an existing question for versioned editing (#3023).
   */
  loadItem(id: number): void {
    this.isLoading.set(true);
    this.bankService.getItem(id).subscribe({
      next: item => {
        this.activeItem.set(item);
        this.statement.set(item.statement);
        this.selectedType.set(item.type);
        this.populateTypeSpecificFields(item);
        this.isLoading.set(false);
      },
      error: err => {
        const parsed = parseBackendError(err);
        this.generalError.set(parsed.generalError ?? 'No se pudo cargar la pregunta');
        this.isLoading.set(false);
      },
    });
  }

  private populateTypeSpecificFields(item: TheoryItem): void {
    switch (item.type) {
      case 'MULTIPLE_CHOICE': {
        const payload = item.payload as { options?: string[]; multipleAnswers?: boolean };
        const criterion = item.criterion as { correctIndex?: number; weights?: number[] };
        if (payload?.options?.length) {
          this.mcOptions.set([...payload.options]);
        }
        const optCount = payload?.options?.length ?? this.mcOptions().length;
        if (Array.isArray(criterion?.weights) && criterion.weights.length > 0) {
          this.mcWeights.set([...criterion.weights]);
          this.mcCustomWeights.set(true);
          const positiveIndex = criterion.weights.findIndex(w => w > 0);
          if (positiveIndex >= 0) {
            this.mcCorrectIndex.set(positiveIndex);
          }
          const positiveCount = criterion.weights.filter(w => w > 0).length;
          this.mcMultipleAnswers.set(Boolean(payload?.multipleAnswers) || positiveCount > 1);
        } else if (typeof criterion?.correctIndex === 'number') {
          this.mcCorrectIndex.set(criterion.correctIndex);
          const initialWeights: number[] = Array.from({ length: optCount }, (_, i): number =>
            i === criterion.correctIndex ? 100 : 0,
          );
          this.mcWeights.set(initialWeights);
          this.mcMultipleAnswers.set(Boolean(payload?.multipleAnswers));
          this.mcCustomWeights.set(false);
        }
        break;
      }
      case 'TRUE_FALSE': {
        const criterion = item.criterion as { correctValue?: boolean };
        this.tfCorrectValue.set(criterion?.correctValue ?? true);
        break;
      }
      case 'MATCHING': {
        const payload = item.payload as { left?: string[]; right?: string[] };
        const criterion = item.criterion as { pairs?: MatchingPair[] };
        if (payload?.left?.length) {
          this.matchingLeft.set([...payload.left]);
        }
        if (payload?.right?.length) {
          this.matchingRight.set([...payload.right]);
        }
        if (criterion?.pairs?.length) {
          this.matchingPairs.set([...criterion.pairs]);
        }
        break;
      }
      case 'ORDERING': {
        const criterion = item.criterion as { order?: string[] };
        const payload = item.payload as { items?: string[] };
        const list = criterion?.order ?? payload?.items ?? [];
        if (list.length) {
          this.orderingItems.set([...list]);
        }
        break;
      }
    }
  }

  // --- Handlers for MULTIPLE_CHOICE ---
  addMcOption(): void {
    this.mcOptions.update(opts => [...opts, '']);
    this.mcWeights.update(weights => [...weights, 0]);
  }

  removeMcOption(index: number): void {
    this.mcOptions.update(opts => opts.filter((_, i) => i !== index));
    this.mcWeights.update(weights => weights.filter((_, i) => i !== index));
    if (this.mcCorrectIndex() >= this.mcOptions().length) {
      this.mcCorrectIndex.set(Math.max(0, this.mcOptions().length - 1));
    }
  }

  updateMcOption(index: number, value: string): void {
    this.mcOptions.update(opts => {
      const copy = [...opts];
      copy[index] = value;
      return copy;
    });
  }

  updateMcWeight(index: number, weight: number): void {
    this.mcWeights.update(weights => {
      const copy = [...weights];
      copy[index] = isNaN(weight) ? 0 : weight;
      return copy;
    });
  }

  setMcCorrectIndex(index: number): void {
    this.mcCorrectIndex.set(index);
    this.mcWeights.update(weights => weights.map((_, i) => (i === index ? 100 : 0)));
  }

  toggleMultipleAnswers(enabled?: boolean): void {
    const nextVal = typeof enabled === 'boolean' ? enabled : !this.mcMultipleAnswers();
    this.mcMultipleAnswers.set(nextVal);
    if (!nextVal) {
      const idx = Math.min(this.mcCorrectIndex(), this.mcOptions().length - 1);
      this.setMcCorrectIndex(idx >= 0 ? idx : 0);
    } else {
      this.redistributeEqualWeights();
    }
  }

  toggleMcCorrectOption(index: number): void {
    if (!this.mcMultipleAnswers() && !this.mcCustomWeights()) {
      this.setMcCorrectIndex(index);
      return;
    }
    const currentWeights = [...this.mcWeights()];
    const isCurrentlyCorrect = (currentWeights[index] ?? 0) > 0;

    let correctIndices = currentWeights.map((w, i) => (w > 0 ? i : -1)).filter(i => i >= 0);

    if (isCurrentlyCorrect) {
      if (correctIndices.length > 1) {
        correctIndices = correctIndices.filter(i => i !== index);
      }
    } else {
      correctIndices.push(index);
    }

    if (!this.mcCustomWeights()) {
      const equalWeight = Math.floor(100 / correctIndices.length);
      const remainder = 100 % correctIndices.length;
      currentWeights.forEach((w, i) => {
        if (correctIndices.includes(i)) {
          const bonus = correctIndices.indexOf(i) < remainder ? 1 : 0;
          currentWeights[i] = equalWeight + bonus;
        } else if (w > 0) {
          currentWeights[i] = 0;
        }
      });
    } else {
      currentWeights[index] = isCurrentlyCorrect ? 0 : 50;
    }

    this.mcWeights.set(currentWeights);
    if (correctIndices.length > 0) {
      this.mcCorrectIndex.set(correctIndices[0]);
    }
  }

  private redistributeEqualWeights(): void {
    const currentWeights = [...this.mcWeights()];
    let correctIndices = currentWeights.map((w, i) => (w > 0 ? i : -1)).filter(i => i >= 0);
    if (correctIndices.length === 0) {
      correctIndices = [Math.min(this.mcCorrectIndex(), this.mcOptions().length - 1)];
    }
    const equalWeight = Math.floor(100 / correctIndices.length);
    const remainder = 100 % correctIndices.length;
    currentWeights.forEach((w, i) => {
      if (correctIndices.includes(i)) {
        const bonus = correctIndices.indexOf(i) < remainder ? 1 : 0;
        currentWeights[i] = equalWeight + bonus;
      } else if (w > 0) {
        currentWeights[i] = 0;
      }
    });
    this.mcWeights.set(currentWeights);
  }

  toggleCustomWeights(enabled?: boolean): void {
    const nextVal = typeof enabled === 'boolean' ? enabled : !this.mcCustomWeights();
    this.mcCustomWeights.set(nextVal);
    if (nextVal) {
      if (this.mcPositiveWeightsSum() === 0 && this.mcWeights().length > 0) {
        const idx = Math.min(this.mcCorrectIndex(), this.mcWeights().length - 1);
        this.mcWeights.update(weights => weights.map((_, i) => (i === idx ? 100 : 0)));
      }
    }
  }

  getMcWeight(index: number): string {
    return (this.mcWeights()[index] ?? 0).toString();
  }

  // --- Handlers for MATCHING ---
  addMatchingLeft(): void {
    this.matchingLeft.update(items => [...items, '']);
  }

  removeMatchingLeft(index: number): void {
    const itemToRemove = this.matchingLeft()[index];
    this.matchingLeft.update(items => items.filter((_, i) => i !== index));
    this.matchingPairs.update(pairs => pairs.filter(p => p.left !== itemToRemove));
  }

  updateMatchingLeft(index: number, value: string): void {
    const oldVal = this.matchingLeft()[index];
    this.matchingLeft.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
    this.matchingPairs.update(pairs =>
      pairs.map(p => (p.left === oldVal ? { ...p, left: value } : p)),
    );
  }

  addMatchingRight(): void {
    this.matchingRight.update(items => [...items, '']);
  }

  removeMatchingRight(index: number): void {
    const itemToRemove = this.matchingRight()[index];
    this.matchingRight.update(items => items.filter((_, i) => i !== index));
    this.matchingPairs.update(pairs => pairs.filter(p => p.right !== itemToRemove));
  }

  updateMatchingRight(index: number, value: string): void {
    const oldVal = this.matchingRight()[index];
    this.matchingRight.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
    this.matchingPairs.update(pairs =>
      pairs.map(p => (p.right === oldVal ? { ...p, right: value } : p)),
    );
  }

  setMatchingPair(leftItem: string, rightItem: string): void {
    this.matchingPairs.update(pairs => {
      const filtered = pairs.filter(p => p.left !== leftItem);
      if (rightItem) {
        filtered.push({ left: leftItem, right: rightItem });
      }
      return filtered;
    });
  }

  getMatchedRightFor(leftItem: string): string {
    const found = this.matchingPairs().find(p => p.left === leftItem);
    return found ? found.right : '';
  }

  // --- Handlers for ORDERING ---
  addOrderingItem(): void {
    this.orderingItems.update(items => [...items, '']);
  }

  removeOrderingItem(index: number): void {
    this.orderingItems.update(items => items.filter((_, i) => i !== index));
  }

  updateOrderingItem(index: number, value: string): void {
    this.orderingItems.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
  }

  moveOrderingItemUp(index: number): void {
    if (index === 0) return;
    this.orderingItems.update(items => {
      const copy = [...items];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  }

  moveOrderingItemDown(index: number): void {
    if (index >= this.orderingItems().length - 1) return;
    this.orderingItems.update(items => {
      const copy = [...items];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  }

  // --- Error helper for #3022 ---
  getFieldError(fieldKey: string): string {
    return this.fieldErrors()[fieldKey] ?? '';
  }

  // --- Payload / Criterion Assembly ---
  private buildRequestDto(): TheoryItemRequest {
    const type = this.selectedType();
    let payload: unknown = {};
    let criterion: unknown = {};

    switch (type) {
      case 'MULTIPLE_CHOICE': {
        const positiveIndices = this.mcWeights()
          .map((w, i) => (w > 0 ? i : -1))
          .filter(i => i >= 0);
        const positiveCount = positiveIndices.length;
        const isMultiple =
          this.mcMultipleAnswers() || (this.mcCustomWeights() && positiveCount > 1);
        const resolvedCorrectIndex =
          positiveIndices.length > 0
            ? positiveIndices[0]
            : Math.min(this.mcCorrectIndex(), Math.max(0, this.mcOptions().length - 1));

        payload = {
          options: this.mcOptions().map(o => o.trim()),
          ...(isMultiple ? { multipleAnswers: true } : {}),
        };
        criterion = {
          correctIndex: resolvedCorrectIndex,
          ...(this.mcCustomWeights() || isMultiple ? { weights: this.mcWeights() } : {}),
        };
        break;
      }
      case 'TRUE_FALSE':
        payload = {};
        criterion = { correctValue: this.tfCorrectValue() };
        break;
      case 'MATCHING':
        payload = {
          left: this.matchingLeft().map(i => i.trim()),
          right: this.matchingRight().map(i => i.trim()),
        };
        criterion = {
          pairs: this.matchingPairs().map(p => ({
            left: p.left.trim(),
            right: p.right.trim(),
          })),
        };
        break;
      case 'ORDERING':
        payload = { items: this.orderingItems().map(i => i.trim()) };
        criterion = { order: this.orderingItems().map(i => i.trim()) };
        break;
    }

    return {
      statement: this.statement().trim(),
      itemType: type,
      type,
      payload,
      criterion,
    };
  }

  // --- Save / Submit ---
  saveQuestion(): void {
    this.fieldErrors.set({});
    this.generalError.set(null);
    this.successMessage.set(null);

    if (this.selectedType() === 'MULTIPLE_CHOICE' && this.mcCustomWeights()) {
      if (this.mcHasInvalidWeightRange()) {
        this.generalError.set('Cada peso de opción debe estar entre -100 y 100 %');
        return;
      }
      if (this.mcPositiveWeightsSum() !== 100) {
        this.generalError.set(
          `Los pesos positivos deben sumar exactamente 100 % (suma actual: ${this.mcPositiveWeightsSum()} %)`,
        );
        return;
      }
    }

    const dto = this.buildRequestDto();
    this.isSaving.set(true);

    const activeId = this.itemId();
    if (activeId) {
      // Versioned update (HU59 #3023)
      this.bankService.updateItem(Number(activeId), dto).subscribe({
        next: response => {
          this.isSaving.set(false);
          this.activeItem.set(response);
          this.successMessage.set(
            `Pregunta actualizada exitosamente. Nueva versión creada: v${response.versionNumber}.`,
          );
        },
        error: err => {
          this.isSaving.set(false);
          const parsed = parseBackendError(err);
          this.fieldErrors.set(parsed.fieldErrors);
          if (parsed.generalError) {
            this.generalError.set(parsed.generalError);
          }
        },
      });
    } else {
      // Creation (HU59 #3021)
      this.bankService.createItem(dto).subscribe({
        next: response => {
          this.isSaving.set(false);
          this.successMessage.set('Pregunta creada exitosamente en el banco.');
          void this.router.navigate(['/challenges/theoretical/questions', response.itemId, 'edit']);
        },
        error: err => {
          this.isSaving.set(false);
          const parsed = parseBackendError(err);
          this.fieldErrors.set(parsed.fieldErrors);
          if (parsed.generalError) {
            this.generalError.set(parsed.generalError);
          }
        },
      });
    }
  }

  // --- Deletion Modal (HU59 #3023) ---
  openDeleteModal(): void {
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    if (this.isDeleting()) return;
    this.isDeleteModalOpen.set(false);
  }

  confirmDelete(): void {
    const id = this.itemId();
    if (!id) return;

    this.isDeleting.set(true);
    this.bankService.deleteItem(Number(id)).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.isDeleteModalOpen.set(false);
        void this.router.navigate(['/challenges/theoretical/bank']);
      },

      error: err => {
        this.isDeleting.set(false);
        const parsed = parseBackendError(err);
        this.generalError.set(parsed.generalError ?? 'No se pudo dar de baja la pregunta');
        this.isDeleteModalOpen.set(false);
      },
    });
  }
}
