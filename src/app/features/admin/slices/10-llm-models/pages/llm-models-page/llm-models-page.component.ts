import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { CreateLlmModelRequest, LlmFunction, LlmModel } from '../../data-access/llm-model.models';
import { LlmModelsService } from '../../data-access/llm-models.service';
import { LlmModelStatusBadgeComponent } from '../../ui/llm-model-status-badge/llm-model-status-badge.component';
import { LlmModelSwitchModalComponent } from '../../ui/llm-model-switch-modal/llm-model-switch-modal.component';

/**
 * Container page of the LLM models slice: registration form, catalog with status
 * badges, function filter and the activate/retire lifecycle actions.
 */
@Component({
  selector: 'app-llm-models-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    LlmModelStatusBadgeComponent,
    LlmModelSwitchModalComponent,
  ],
  templateUrl: './llm-models-page.component.html',
  styleUrl: './llm-models-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelsPageComponent {
  private readonly service = inject(LlmModelsService);
  private readonly formBuilder = inject(FormBuilder);

  /**
   * Full model catalog, loaded from the Backoffice facade.
   */
  readonly models = this.service.modelsResource();

  /**
   * Available LLM functions.
   */
  readonly functions: LlmFunction[] = ['TUTOR', 'EVALUATOR', 'GENERATOR', 'MODERATOR'];

  /**
   * Function used to filter the catalog.
   */
  readonly filterFunction = signal<LlmFunction | ''>('');

  /**
   * Last operation error, shown as a callout.
   */
  readonly errorMessage = signal<string | null>(null);

  /**
   * Whether a register request is being sent, to disable the submit button.
   */
  readonly isSubmitting = signal(false);

  /**
   * Whether an activation is being confirmed, to disable the switch modal.
   */
  readonly isActivating = signal(false);

  /**
   * Model awaiting explicit activation confirmation, opens the switch modal.
   */
  readonly activationTarget = signal<LlmModel | null>(null);

  /**
   * Last activation error, shown inside the switch modal.
   */
  readonly activationError = signal('');

  /**
   * Registration form.
   */
  readonly form = this.formBuilder.group({
    credentialId: ['', Validators.required],
    modelName: ['', Validators.required],
    modelVersion: ['', Validators.required],
    function: ['EVALUATOR' as LlmFunction, Validators.required],
    temperature: [0.2, [Validators.required, Validators.min(0), Validators.max(2)]],
    maxTokens: [800, [Validators.required, Validators.min(1)]],
  });

  /**
   * Models filtered by the selected function.
   */
  readonly filteredModels = computed<LlmModel[]>(() => {
    const filter = this.filterFunction();
    const list = this.models.value() ?? [];
    if (!filter) {
      return list;
    }
    return list.filter(model => model.function === filter);
  });

  /**
   * Updates the function filter from the select.
   *
   * @param event the change event.
   */
  onFilterChange(event: Event): void {
    this.filterFunction.set((event.target as HTMLSelectElement).value as LlmFunction | '');
  }

  /**
   * Registers a new model.
   */
  submit(): void {
    this.errorMessage.set(null);
    if (this.isSubmitting()) {
      return;
    }
    if (this.form.invalid) {
      this.errorMessage.set(
        'Provider, model name, version, temperature and max tokens are required.',
      );
      return;
    }
    const request: CreateLlmModelRequest = {
      credentialId: this.form.value.credentialId ?? '',
      modelName: this.form.value.modelName ?? '',
      modelVersion: this.form.value.modelVersion ?? '',
      function: this.form.value.function ?? 'EVALUATOR',
      temperature: Number(this.form.value.temperature),
      maxTokens: Number(this.form.value.maxTokens),
    };
    this.isSubmitting.set(true);
    this.service.create(request).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.form.reset({ function: 'EVALUATOR', temperature: 0.2, maxTokens: 800 });
        this.models.reload();
      },
      error: error => {
        this.isSubmitting.set(false);
        this.errorMessage.set(this.messageOf(error));
      },
    });
  }

  /**
   * Opens the switch confirmation modal for a model.
   *
   * @param model the model to activate.
   */
  activate(model: LlmModel): void {
    this.errorMessage.set(null);
    this.activationError.set('');
    this.activationTarget.set(model);
  }

  /**
   * Executes the switch after the explicit confirmation, moving the previous
   * active model of the function to RESERVE.
   */
  confirmActivation(): void {
    const target = this.activationTarget();
    if (!target || this.isActivating()) {
      return;
    }
    this.isActivating.set(true);
    this.service.activate(target.id).subscribe({
      next: () => {
        this.isActivating.set(false);
        this.activationError.set('');
        this.activationTarget.set(null);
        this.models.reload();
      },
      error: error => {
        this.isActivating.set(false);
        this.activationError.set(this.messageOf(error));
      },
    });
  }

  /**
   * Closes the switch modal without changing anything.
   */
  cancelActivation(): void {
    this.activationTarget.set(null);
    this.activationError.set('');
  }

  /**
   * The model currently ACTIVE for the target's function, shown in the switch
   * modal as the model being replaced.
   *
   * @param model the model to activate.
   * @returns the active model or null when there is none.
   */
  currentActiveModel(model: LlmModel): LlmModel | null {
    return (
      (this.models.value() ?? []).find(
        candidate =>
          candidate.function === model.function &&
          candidate.status === 'ACTIVE' &&
          candidate.id !== model.id,
      ) ?? null
    );
  }

  /**
   * Retires a model.
   *
   * @param model the model to retire.
   */
  retire(model: LlmModel): void {
    this.errorMessage.set(null);
    this.service.retire(model.id).subscribe({
      next: () => this.models.reload(),
      error: error => this.errorMessage.set(this.messageOf(error)),
    });
  }

  /**
   * Whether a model can be activated.
   *
   * @param model the model.
   * @returns true when the status is APPROVED or RESERVE.
   */
  canActivate(model: LlmModel): boolean {
    return model.status === 'APPROVED' || model.status === 'RESERVE';
  }

  /**
   * Extracts a readable message from an unknown error.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: string } | null;
      return body?.message ?? `Request failed (${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Unexpected error.';
  }
}
