import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { CreateLlmModelRequest, LlmFunction, LlmModel } from '../../data-access/llm-model.models';
import { LlmModelsService } from '../../data-access/llm-models.service';
import { LlmModelStatusBadgeComponent } from '../../ui/llm-model-status-badge/llm-model-status-badge.component';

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
    LlmModelStatusBadgeComponent,
  ],
  templateUrl: './llm-models-page.component.html',
  styleUrl: './llm-models-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelsPageComponent {
  private readonly service = inject(LlmModelsService);
  private readonly formBuilder = inject(FormBuilder);

  /**
   * Full model catalog.
   */
  readonly models = this.service.models;

  /**
   * Available LLM functions.
   */
  readonly functions: LlmFunction[] = ['TUTOR', 'EVALUATOR', 'GENERATOR', 'MODERATOR'];

  /**
   * Spanish display labels for each LLM function.
   */
  readonly functionLabels: Record<LlmFunction, string> = {
    TUTOR: 'Tutor',
    EVALUATOR: 'Evaluador',
    GENERATOR: 'Generador',
    MODERATOR: 'Moderador',
  };

  /**
   * Function used to filter the catalog.
   */
  readonly filterFunction = signal<LlmFunction | ''>('');

  /**
   * Last operation error, shown as a callout.
   */
  readonly errorMessage = signal<string | null>(null);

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
  readonly filteredModels = computed(() => {
    const filter = this.filterFunction();
    const list = this.models();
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
    if (this.form.invalid) {
      this.errorMessage.set(
        'Proveedor, nombre del modelo, versión, temperatura y máximo de tokens son obligatorios.',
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
    this.service.create(request);
    this.form.reset({ function: 'EVALUATOR', temperature: 0.2, maxTokens: 800 });
  }

  /**
   * Activates a model, moving the previous active model of its function to RESERVE.
   *
   * @param model the model to activate.
   */
  activate(model: LlmModel): void {
    this.errorMessage.set(null);
    try {
      this.service.activate(model.id);
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    }
  }

  /**
   * Retires a model.
   *
   * @param model the model to retire.
   */
  retire(model: LlmModel): void {
    this.errorMessage.set(null);
    try {
      this.service.retire(model.id);
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    }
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
    return error instanceof Error ? error.message : 'Error inesperado.';
  }
}
