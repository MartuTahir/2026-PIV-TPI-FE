import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCard, GenericStepper, GenericStep } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiFieldErrors } from '../../data-access/catalog-manage.service';
import {
  ChestEditorFormValue,
  chestEditorFormFromResponse,
  emptyChestEditorForm,
  isChestDataStepValid,
  isChestEditorDirty,
} from '../../data-access/chest-editor-form';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestPreviewComponent } from './chest-preview/chest-preview.component';
import { ChestStepDataComponent } from './steps/chest-step-data/chest-step-data.component';

export const CHEST_EDITOR_STEPS = ['data', 'prizes', 'rarities', 'review'] as const;
export type ChestEditorStepId = (typeof CHEST_EDITOR_STEPS)[number];

/**
 * 4-step wizard editor for creating and editing course chests (US-14145, Task #14153).
 * Follows the offer-form and auction-form patterns:
 * - GenericStepper on top
 * - Current step form in a GenericCard
 * - Live preview on the right (21.25rem)
 * - Navigation actions at bottom: Cancelar / Volver a... and Siguiente: ...
 */
@Component({
  selector: 'app-chest-editor',
  standalone: true,
  imports: [
    GenericButton,
    GenericCard,
    GenericStepper,
    ChestPreviewComponent,
    ChestStepDataComponent,
    TPipe,
  ],
  templateUrl: './chest-editor.component.html',
  styleUrl: './chest-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly courseId = input.required<string>();
  readonly initialChest = input<ChestResponse | null>(null);
  readonly serverErrors = input<ApiFieldErrors>({});
  readonly isFrozen = input(false);

  readonly cancelled = output<void>();

  /** Pristine state to compute dirtyness. */
  private readonly pristine = computed<ChestEditorFormValue>(() => {
    const chest = this.initialChest();
    return chest ? chestEditorFormFromResponse(chest) : emptyChestEditorForm();
  });

  /** Current state of the entire wizard form. */
  readonly value = linkedSignal<ChestEditorFormValue>(() => this.pristine());

  /** Whether any field has been modified compared to initial state. */
  readonly isDirty = computed<boolean>(() => isChestEditorDirty(this.value(), this.pristine()));

  /** Whether prizes and weights are frozen by status. */
  readonly frozen = computed<boolean>(() => {
    const status = this.initialChest()?.status;
    return this.isFrozen() || status === 'PUBLISHED' || status === 'DEACTIVATED';
  });

  readonly step = signal<number>(0);
  readonly dataStepTouched = signal<boolean>(false);

  readonly steps = computed<GenericStep[]>(() =>
    CHEST_EDITOR_STEPS.map(id => ({
      id,
      label: this.i18n.t(`marketplace.chests.editor.steps.${id}`),
    })),
  );

  readonly nextStepLabel = computed<string>(() => {
    const nextIdx = this.step() + 1;
    if (nextIdx < CHEST_EDITOR_STEPS.length) {
      const nextId = CHEST_EDITOR_STEPS[nextIdx];
      const stepName = this.i18n.t(`marketplace.chests.editor.steps.${nextId}`);
      return this.i18n.t('marketplace.chests.editor.next', { step: stepName });
    }
    return '';
  });

  readonly prevStepLabel = computed<string>(() => {
    const prevIdx = this.step() - 1;
    if (prevIdx >= 0) {
      const prevId = CHEST_EDITOR_STEPS[prevIdx];
      const stepName = this.i18n.t(`marketplace.chests.editor.steps.${prevId}`);
      return this.i18n.t('marketplace.chests.editor.back', { step: stepName });
    }
    return this.i18n.t('marketplace.chests.editor.cancel');
  });

  readonly isLastStep = computed<boolean>(() => this.step() === CHEST_EDITOR_STEPS.length - 1);

  patch(changes: Partial<ChestEditorFormValue>): void {
    this.value.update(current => ({ ...current, ...changes }));
  }

  next(): void {
    if (this.step() === 0) {
      this.dataStepTouched.set(true);
      if (!isChestDataStepValid(this.value())) {
        this.focusStep();
        return;
      }
    }
    if (this.step() < CHEST_EDITOR_STEPS.length - 1) {
      this.step.update(s => s + 1);
      this.focusStep();
    }
  }

  back(): void {
    if (this.step() === 0) {
      this.cancelled.emit();
    } else {
      this.step.update(s => s - 1);
      this.focusStep();
    }
  }

  goTo(targetIndex: number): void {
    if (targetIndex === this.step()) return;

    // Moving forward requires earlier steps to be valid
    if (targetIndex > this.step()) {
      if (this.step() === 0 || targetIndex > 0) {
        this.dataStepTouched.set(true);
        if (!isChestDataStepValid(this.value())) {
          this.step.set(0);
          this.focusStep();
          return;
        }
      }
    }

    this.step.set(targetIndex);
    this.focusStep();
  }

  private focusStep(): void {
    afterNextRender(
      () => {
        const pane = this.host.nativeElement.querySelector<HTMLElement>('.pane');
        const target = pane?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? pane;
        target?.focus();
      },
      { injector: this.injector },
    );
  }
}
