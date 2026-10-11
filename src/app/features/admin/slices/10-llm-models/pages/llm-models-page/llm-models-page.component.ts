import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { DiscoveredModel } from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { CreateLlmModelRequest, LlmFunction, LlmModel } from '../../data-access/llm-model.models';
import { LlmModelsService } from '../../data-access/llm-models.service';
import { LlmModelStatusBadgeComponent } from '../../ui/llm-model-status-badge/llm-model-status-badge.component';
import { LlmModelSwitchModalComponent } from '../../ui/llm-model-switch-modal/llm-model-switch-modal.component';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/**
 * Highest max tokens per call accepted by the backend (DeployModelRequestDto).
 */
export const MAX_TOKENS_PER_CALL = 100_000;

/**
 * Container page of the LLM models slice: registration form, catalog with status
 * badges, function filter and the activate/retire lifecycle actions.
 */
@Component({
  selector: 'app-llm-models-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    ReactiveFormsModule,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericSelect,
    GenericSpinner,
    GenericTitle,
    LlmModelStatusBadgeComponent,
    LlmModelSwitchModalComponent,
  ],
  templateUrl: './llm-models-page.component.html',
  styleUrl: './llm-models-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelsPageComponent {
  private readonly service = inject(LlmModelsService);
  private readonly providersService = inject(LlmProvidersService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  /** In-flight discovery, cancelled when another credential is picked. */
  private discoverySubscription?: Subscription;

  /**
   * Full model catalog, loaded from the Backoffice facade.
   */
  readonly models = this.service.modelsResource();

  /**
   * Active provider credentials a model can be registered with (screen 09).
   */
  readonly activeCredentials = computed(() =>
    this.providersService.credentials().filter(credential => credential.active),
  );

  /**
   * Whether the provider credentials could not be loaded.
   */
  readonly credentialsLoadFailed = signal(false);

  /**
   * Active credentials as options of the credential select.
   */
  readonly credentialOptions = computed<GenericSelectOption[]>(() =>
    this.activeCredentials().map(credential => ({
      value: credential.id,
      label: `${credential.displayName} (${credential.providerKey})`,
    })),
  );

  /**
   * Help text under the credential select when there is nothing to pick.
   */
  readonly credentialHint = computed(() => {
    if (this.credentialsLoadFailed()) {
      return 'No se pudieron cargar las credenciales.';
    }
    return this.activeCredentials().length === 0
      ? 'No hay credenciales activas: registrá una en Proveedores LLM.'
      : '';
  });

  /**
   * Models discovered through the chosen credential, offered in the model picker.
   */
  readonly discoveredModels = signal<DiscoveredModel[]>([]);

  /**
   * Whether the models of the chosen credential are being discovered.
   */
  readonly isDiscovering = signal(false);

  /**
   * Whether the discovery of the chosen credential's models failed.
   */
  readonly discoverFailed = signal(false);

  /**
   * Model picked from the discovery; drives the read-only name/version and the token cap.
   */
  readonly selectedModel = signal<DiscoveredModel | null>(null);

  /**
   * Discovered models as options of the model select.
   */
  readonly modelOptions = computed<GenericSelectOption[]>(() =>
    this.discoveredModels().map(model => ({
      value: model.modelId,
      label: model.description ? `${model.displayName} — ${model.description}` : model.displayName,
    })),
  );

  /**
   * Hint under the model select: what to do when there is nothing to pick yet.
   */
  readonly modelHint = computed(() => {
    if (this.isDiscovering()) {
      return 'Descubriendo los modelos de la credencial…';
    }
    if (this.discoverFailed()) {
      return 'No se pudieron descubrir los modelos de la credencial.';
    }
    if (this.form.controls.credentialId.value === '') {
      return 'Elegí primero una credencial para descubrir sus modelos.';
    }
    return this.discoveredModels().length === 0
      ? 'La credencial no devolvió modelos.'
      : 'Elegí un modelo para completar el nombre y la versión.';
  });

  /**
   * Highest max tokens the picked model accepts, never above the backend ceiling.
   */
  readonly maxTokensLimit = computed(() => {
    const reported = this.selectedModel()?.maxOutputTokens;
    return reported && reported > 0 ? Math.min(reported, MAX_TOKENS_PER_CALL) : MAX_TOKENS_PER_CALL;
  });

  /**
   * True once a model is picked: the name is its id and cannot be edited.
   */
  readonly modelNameLocked = computed(() => this.selectedModel() !== null);

  /**
   * Error text of the max-tokens field, with the ceiling the picked model imposes.
   */
  readonly maxTokensError = computed(() =>
    this.fieldError('maxTokens', `El máximo de tokens va de 1 a ${this.maxTokensLimit()}.`),
  );

  /**
   * Set once the admin tried to submit an invalid form, so the fields show their error text.
   */
  readonly submitAttempted = signal(false);

  /**
   * Available LLM functions.
   */
  readonly functions: LlmFunction[] = ['TUTOR', 'EVALUATOR', 'GENERATOR', 'MODERATOR'];

  /**
   * Highest max tokens per call, shown in the form.
   */
  readonly maxTokensPerCall = MAX_TOKENS_PER_CALL;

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
   * Functions as options of the function selects.
   */
  readonly functionOptions: GenericSelectOption[] = this.functions.map(fn => ({
    value: fn,
    label: this.functionLabels[fn],
  }));

  /**
   * Function used to filter the catalog.
   */
  readonly filterFunction = signal<LlmFunction | ''>('');

  /**
   * Last operation error, shown as a callout.
   */
  readonly errorMessage = signal<string | null>(null);

  /**
   * Last operation success, shown as a callout.
   */
  readonly successMessage = signal<string | null>(null);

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
   * Model awaiting explicit retire confirmation, opens the retire modal.
   */
  readonly retireTarget = signal<LlmModel | null>(null);

  /**
   * Id of the model whose retire request is in flight, to ignore a second click.
   */
  readonly retiringModelId = signal<string | null>(null);

  /**
   * Registration form.
   */
  readonly form = this.formBuilder.group({
    credentialId: ['', Validators.required],
    modelName: ['', Validators.required],
    modelVersion: ['', Validators.required],
    function: ['EVALUATOR' as LlmFunction, Validators.required],
    temperature: [0.2, [Validators.required, Validators.min(0), Validators.max(2)]],
    maxTokens: [800, [Validators.required, Validators.min(1), Validators.max(MAX_TOKENS_PER_CALL)]],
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
   * Indicates whether the model catalog is completely empty (no models registered yet).
   */
  readonly isCatalogEmpty = computed(() => {
    const list = this.models.value();
    return Array.isArray(list) && list.length === 0;
  });

  constructor() {
    this.providersService
      .loadCredentials()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.credentialsLoadFailed.set(true),
        next: () => this.applyPreselection(),
      });
  }

  /**
   * Applies the credential and model preselected by FX-08 (`?credentialId=&modelId=`).
   */
  private applyPreselection(): void {
    const params = this.route.snapshot.queryParamMap;
    const credentialId = params.get('credentialId');
    const known =
      credentialId !== null &&
      this.activeCredentials().some(credential => credential.id === credentialId);
    if (!known || credentialId === null) {
      return;
    }
    this.form.controls.credentialId.setValue(credentialId);
    this.discoverCredentialModels(credentialId, params.get('modelId'));
  }

  /**
   * Updates the function filter from the select.
   *
   * @param event the change event.
   */
  onFilterChange(value: string): void {
    const known = this.functions.find(fn => fn === value);
    this.filterFunction.set(known ?? '');
  }

  /**
   * Error text of a field once a submit failed; empty while the field is valid.
   *
   * @param name form control to check.
   * @param message text to show when it is invalid.
   * @returns the message, or an empty text.
   */
  fieldError(
    name: 'credentialId' | 'modelName' | 'modelVersion' | 'temperature' | 'maxTokens',
    message: string,
  ): string {
    return this.submitAttempted() && this.form.controls[name].invalid ? message : '';
  }

  /**
   * Text of a numeric control for its input; empty when it holds no number.
   *
   * @param value value of the control.
   * @returns the text to show.
   */
  numberText(value: number | null): string {
    return value === null || Number.isNaN(value) ? '' : String(value);
  }

  /**
   * Stores the function picked in the select.
   *
   * @param value value reported by the select.
   */
  onFunctionChange(value: string): void {
    const known = this.functions.find(fn => fn === value);
    if (known) {
      this.form.controls.function.setValue(known);
    }
  }

  /**
   * Stores what was typed in a numeric field; an empty field leaves the control without a value.
   *
   * @param name numeric control to update.
   * @param value text typed in the field.
   */
  onNumberChange(name: 'temperature' | 'maxTokens', value: string): void {
    this.form.controls[name].setValue(value.trim() === '' ? null : Number(value));
  }

  /**
   * Credential picked: discovers its models so the admin can choose one.
   *
   * @param credentialId id of the credential picked.
   */
  onCredentialChange(credentialId: string): void {
    this.form.controls.credentialId.setValue(credentialId);
    this.form.controls.modelName.setValue('');
    this.form.controls.modelVersion.setValue('');
    this.selectedModel.set(null);
    this.restoreMaxTokensValidator();
    this.discoveredModels.set([]);
    this.discoverFailed.set(false);
    if (credentialId !== '') {
      this.discoverCredentialModels(credentialId);
    }
  }

  /**
   * Model picked from the discovery: fills the read-only name and version and caps the tokens.
   *
   * @param modelId id of the model picked.
   */
  onModelChange(modelId: string): void {
    const model = this.discoveredModels().find(candidate => candidate.modelId === modelId);
    if (model) {
      this.applyModel(model);
    }
  }

  /**
   * Discovers the models of a credential, optionally picking one when it arrives.
   *
   * @param credentialId id of the credential.
   * @param preselectedModelId model to pick once discovered (from FX-08), or null.
   */
  private discoverCredentialModels(
    credentialId: string,
    preselectedModelId: string | null = null,
  ): void {
    // A slower answer from a previously picked credential must not win: cancel it.
    this.discoverySubscription?.unsubscribe();
    this.discoveredModels.set([]);
    this.selectedModel.set(null);
    this.discoverFailed.set(false);
    this.isDiscovering.set(true);
    this.discoverySubscription = this.providersService
      .discoverModels(credentialId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: models => {
          this.isDiscovering.set(false);
          this.discoveredModels.set(models);
          const preselected = preselectedModelId
            ? models.find(model => model.modelId === preselectedModelId)
            : undefined;
          if (preselected) {
            this.applyModel(preselected);
          }
        },
        error: () => {
          this.isDiscovering.set(false);
          this.discoverFailed.set(true);
        },
      });
  }

  /**
   * Picks a model: the name becomes read-only (its id is what T07 deploys) and
   * the token cap follows the model.
   *
   * @param model the model picked.
   */
  private applyModel(model: DiscoveredModel): void {
    this.selectedModel.set(model);
    // T07 deploys the model by id (contract v3 `{ model_id }`): the visible name is only a label.
    this.form.controls.modelName.setValue(model.modelId);
    const limit = this.maxTokensLimit();
    this.form.controls.maxTokens.setValidators([
      Validators.required,
      Validators.min(1),
      Validators.max(limit),
    ]);
    const current = this.form.controls.maxTokens.value;
    if (current === null || current > limit) {
      this.form.controls.maxTokens.setValue(Math.min(800, limit));
    }
    this.form.controls.maxTokens.updateValueAndValidity();
  }

  /**
   * Restores the default token ceiling for a form without a picked model.
   */
  private restoreMaxTokensValidator(): void {
    this.form.controls.maxTokens.setValidators([
      Validators.required,
      Validators.min(1),
      Validators.max(MAX_TOKENS_PER_CALL),
    ]);
    this.form.controls.maxTokens.updateValueAndValidity();
  }

  /**
   * Clears the model picker back to its initial state, so the form is ready for
   * another registration (a previous picked model left it locked and capped).
   */
  private resetModelPicker(): void {
    this.discoverySubscription?.unsubscribe();
    this.selectedModel.set(null);
    this.discoveredModels.set([]);
    this.discoverFailed.set(false);
    this.isDiscovering.set(false);
    this.restoreMaxTokensValidator();
  }

  /**
   * Loads the model catalog again after a failed load.
   */
  reloadModels(): void {
    this.models.reload();
  }

  /**
   * Registers a new model.
   */
  submit(): void {
    if (this.isSubmitting()) {
      return;
    }
    this.clearAlerts();
    if (this.form.invalid) {
      this.submitAttempted.set(true);
      this.errorMessage.set(
        `Completá la credencial, el nombre y la versión del modelo, la temperatura (0 a 2) y el máximo de tokens (1 a ${this.maxTokensLimit()}).`,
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
    this.service
      .create(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.isSubmitting.set(false);
          this.successMessage.set(
            `Modelo ${created.modelName} registrado: queda en revisión hasta que se apruebe.`,
          );
          this.form.reset({
            credentialId: '',
            modelName: '',
            modelVersion: '',
            function: 'EVALUATOR',
            temperature: 0.2,
            maxTokens: 800,
          });
          this.resetModelPicker();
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
    this.clearAlerts();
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
    this.service
      .activate(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isActivating.set(false);
          this.activationError.set('');
          this.activationTarget.set(null);
          this.successMessage.set(`Modelo ${target.modelName} activado.`);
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
   * Opens the retire confirmation modal for a model.
   *
   * @param model the model to retire.
   */
  retire(model: LlmModel): void {
    if (!this.canRetire(model) || this.retiringModelId() !== null) {
      return;
    }
    this.clearAlerts();
    this.retireTarget.set(model);
  }

  /**
   * Retires the model after the explicit confirmation; a second click while
   * the request is in flight is ignored.
   */
  confirmRetire(): void {
    const target = this.retireTarget();
    if (!target || this.retiringModelId() !== null) {
      return;
    }
    this.retiringModelId.set(target.id);
    this.service
      .retire(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.retiringModelId.set(null);
          this.retireTarget.set(null);
          this.successMessage.set(`Modelo ${target.modelName} retirado.`);
          this.models.reload();
        },
        error: error => {
          this.retiringModelId.set(null);
          this.retireTarget.set(null);
          this.errorMessage.set(this.messageOf(error));
        },
      });
  }

  /**
   * Closes the retire modal without changing anything, unless the request is
   * already in flight.
   */
  cancelRetire(): void {
    if (this.retiringModelId() !== null) {
      return;
    }
    this.retireTarget.set(null);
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
   * Whether a model can be retired: an ACTIVE one must be switched first and a
   * RETIRED one is already out.
   *
   * @param model the model.
   * @returns true when the model is neither ACTIVE nor RETIRED.
   */
  canRetire(model: LlmModel): boolean {
    return model.status !== 'ACTIVE' && model.status !== 'RETIRED';
  }

  /**
   * Clears the alert banners.
   */
  private clearAlerts(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  /**
   * Extracts a readable message from an unknown error.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: string; detail?: string } | null;
      return body?.detail ?? body?.message ?? `La solicitud falló (${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
