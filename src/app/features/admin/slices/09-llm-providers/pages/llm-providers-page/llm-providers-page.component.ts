import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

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

import { ApiError } from '../../../../../../core/models/problem-details.model';
import {
  CreateProviderCredentialRequest,
  DiscoveredModel,
  ProviderCredentialSummary,
  TestModelResponse,
} from '../../data-access/llm-provider.models';
import { LlmProvidersService } from '../../data-access/llm-providers.service';
import { LlmDiscoveredModelsComponent } from '../../ui/llm-discovered-models/llm-discovered-models.component';
import { LlmProviderCredentialsTableComponent } from '../../ui/llm-provider-credentials-table/llm-provider-credentials-table.component';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/**
 * Smart container page for managing LLM providers and credentials.
 * Handles credential registration, model discovery, and connectivity tests.
 */
@Component({
  selector: 'app-llm-providers-page',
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
    LlmDiscoveredModelsComponent,
    LlmProviderCredentialsTableComponent,
  ],
  templateUrl: './llm-providers-page.component.html',
  styleUrl: './llm-providers-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProvidersPageComponent implements OnInit {
  private readonly service = inject(LlmProvidersService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  /**
   * Installed providers available for credential registration.
   */
  readonly providers = this.service.providers;

  /**
   * Providers as options of the provider select.
   */
  readonly providerOptions = computed<GenericSelectOption[]>(() =>
    this.providers().map(provider => ({ value: provider.key, label: provider.name })),
  );

  /**
   * Whether credentials can be registered: requires at least one installed provider.
   */
  readonly canRegisterCredential = computed(() => this.providers().length > 0);

  /**
   * Indicates whether no LLM providers are available after loading without error.
   */
  readonly hasNoProviders = computed(
    () => !this.isLoading() && !this.canRegisterCredential() && !this.hasLoadError(),
  );

  /**
   * Disables credential saving if currently submitting or if no providers are available.
   */
  readonly isSaveDisabled = computed(() => this.isSubmitting() || !this.canRegisterCredential());

  /**
   * Configured credentials list.
   */
  readonly credentials = this.service.credentials;

  /**
   * Currently selected credential ID.
   */
  readonly selectedCredentialId = this.service.selectedCredentialId;

  /**
   * Models already discovered, by credential id (chips of the credentials table).
   */
  readonly modelsByCredential = this.service.modelsByCredential;

  /**
   * Discovered models for the selected credential.
   */
  readonly discoveredModels = this.service.discoveredModels;

  /**
   * Loading state for providers and credentials fetching.
   */
  readonly isLoading = this.service.isLoading;

  /**
   * Pending status flags for user actions.
   */
  readonly isSubmitting = signal(false);
  readonly isDiscovering = signal(false);
  readonly testingModelId = signal<string | null>(null);
  readonly isDisabling = signal(false);

  /**
   * Flag indicating whether an initial load error occurred.
   */
  readonly hasLoadError = signal(false);

  /**
   * Credential pending confirmation for disabling.
   */
  readonly pendingDisableCredential = signal<ProviderCredentialSummary | null>(null);

  /**
   * Success notification message.
   */
  readonly successMessage = signal<string | null>(null);

  /**
   * Error notification message.
   */
  readonly errorMessage = signal<string | null>(null);

  /**
   * Result of the last connectivity test.
   */
  readonly testResult = signal<TestModelResponse | null>(null);

  /**
   * Friendly display name for the selected credential.
   */
  readonly selectedCredentialName = computed(() => {
    const id = this.selectedCredentialId();
    if (!id) {
      return '';
    }
    const cred = this.credentials().find(c => c.id === id);
    return cred?.displayName ?? id;
  });

  /**
   * Registration form with protected password input.
   */
  readonly form = this.formBuilder.nonNullable.group({
    providerKey: ['', Validators.required],
    displayName: ['', [Validators.required, Validators.minLength(3)]],
    apiKey: ['', [Validators.required, Validators.minLength(8)]],
  });

  /**
   * Validity of the form as a signal, so the field errors follow what the admin types.
   */
  private readonly formStatus = toSignal(this.form.statusChanges, {
    initialValue: this.form.status,
  });

  /**
   * Set once the admin tried to submit an invalid form, so the fields show their error text.
   */
  readonly submitAttempted = signal(false);

  /**
   * Error text of each field, shown next to it after a failed submit.
   */
  readonly providerError = computed(() => {
    if (this.hasNoProviders()) {
      return '';
    }
    return this.fieldError('providerKey', 'Elegí un proveedor.');
  });
  readonly displayNameError = computed(() =>
    this.fieldError('displayName', 'Ingresá un nombre de al menos 3 caracteres.'),
  );
  readonly apiKeyError = computed(() =>
    this.fieldError('apiKey', 'Ingresá la clave de API (mínimo 8 caracteres).'),
  );

  ngOnInit(): void {
    this.loadInitialData();
  }

  /**
   * Fetches installed providers and credentials from the backend.
   */
  loadInitialData(): void {
    this.clearAlerts();
    this.hasLoadError.set(false);

    this.service
      .loadProviders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: providers => {
          if (providers.length > 0 && !this.form.value.providerKey) {
            this.form.patchValue({ providerKey: providers[0].key });
          } else if (providers.length === 0) {
            this.form.patchValue({ providerKey: '' });
          }
        },
        error: err => {
          this.hasLoadError.set(true);
          this.errorMessage.set(this.formatError(err, 'Error al cargar los proveedores.'));
        },
      });

    this.service
      .loadCredentials()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: err => {
          this.hasLoadError.set(true);
          this.errorMessage.set(this.formatError(err, 'Error al cargar las credenciales.'));
        },
      });
  }

  /**
   * Handles credential form submission.
   */
  submit(): void {
    if (this.isSubmitting() || !this.canRegisterCredential()) {
      return;
    }
    this.clearAlerts();
    if (this.form.invalid) {
      this.submitAttempted.set(true);
      this.errorMessage.set(
        'Por favor complete todos los campos requeridos (la clave debe tener al menos 8 caracteres).',
      );
      return;
    }

    const request: CreateProviderCredentialRequest = {
      providerKey: this.form.value.providerKey ?? '',
      displayName: this.form.value.displayName ?? '',
      apiKey: this.form.value.apiKey ?? '',
    };

    this.isSubmitting.set(true);
    this.service
      .createCredential(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.isSubmitting.set(false);
          this.successMessage.set(
            `Credencial "${created.displayName}" registrada exitosamente con clave enmascarada.`,
          );
          const defaultProvider = this.providers()[0]?.key ?? '';
          this.submitAttempted.set(false);
          this.form.reset({ providerKey: defaultProvider, displayName: '', apiKey: '' });
        },
        error: err => {
          this.isSubmitting.set(false);
          this.form.patchValue({ apiKey: '' });
          this.errorMessage.set(this.formatError(err, 'Error inesperado al registrar credencial.'));
        },
      });
  }

  /**
   * Triggers model discovery for the given credential.
   */
  onDiscoverModels(credentialId: string): void {
    this.clearAlerts();
    this.isDiscovering.set(true);
    this.service
      .discoverModels(credentialId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: models => {
          this.isDiscovering.set(false);
          this.successMessage.set(
            `Se descubrieron ${models.length} modelos para la credencial seleccionada.`,
          );
        },
        error: err => {
          this.isDiscovering.set(false);
          this.errorMessage.set(this.formatError(err, 'Error al descubrir modelos.'));
        },
      });
  }

  /**
   * Opens the confirmation modal for disabling a credential.
   */
  onInitiateDisable(credentialId: string): void {
    const cred = this.credentials().find(c => c.id === credentialId);
    if (cred) {
      this.pendingDisableCredential.set(cred);
    }
  }

  /**
   * Cancels the credential disabling operation.
   */
  cancelDisable(): void {
    this.pendingDisableCredential.set(null);
  }

  /**
   * Confirms and executes disabling the selected credential.
   */
  confirmDisable(): void {
    const target = this.pendingDisableCredential();
    if (!target) {
      return;
    }

    this.clearAlerts();
    this.isDisabling.set(true);
    this.service
      .disableCredential(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isDisabling.set(false);
          this.pendingDisableCredential.set(null);
          this.testResult.set(null);
          this.successMessage.set(`Credencial "${target.displayName}" deshabilitada exitosamente.`);
        },
        error: err => {
          this.isDisabling.set(false);
          this.pendingDisableCredential.set(null);
          this.errorMessage.set(this.formatError(err, 'Error al deshabilitar la credencial.'));
        },
      });
  }

  /**
   * Tests connectivity to a discovered model.
   */
  onTestModel(model: DiscoveredModel): void {
    if (this.testingModelId() !== null) {
      return;
    }

    const credId = this.selectedCredentialId();
    if (!credId) {
      this.errorMessage.set('No hay ninguna credencial seleccionada para probar.');
      return;
    }

    this.clearAlerts();
    this.testingModelId.set(model.modelId);
    this.service
      .testModel(credId, model.modelId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.testingModelId.set(null);
          this.testResult.set(result);
          if (result.success) {
            this.successMessage.set(
              `Conexión exitosa con el modelo ${model.displayName} (${result.latencyMs}ms).`,
            );
          } else {
            this.errorMessage.set(
              result.message ??
                `Fallo en la prueba de conectividad con el modelo ${model.displayName}.`,
            );
          }
        },
        error: err => {
          this.testingModelId.set(null);
          this.errorMessage.set(this.formatError(err, 'Fallo en la prueba de conectividad.'));
        },
      });
  }

  /**
   * Opens the model creation screen with the credential and the model already
   * picked, so the admin lands on a prefilled form (FX-08 links to FX-09).
   */
  onRegisterModel(model: DiscoveredModel): void {
    const credentialId = this.selectedCredentialId();
    if (!credentialId) {
      return;
    }
    void this.router.navigate(['/admin/llm/models'], {
      queryParams: { credentialId, modelId: model.modelId },
    });
  }

  /**
   * Error text of a field once a submit failed; empty while the field is valid.
   */
  private fieldError(name: 'providerKey' | 'displayName' | 'apiKey', message: string): string {
    const invalid = this.formStatus() !== 'VALID' && this.form.controls[name].invalid;
    return this.submitAttempted() && invalid ? message : '';
  }

  /**
   * Resets alert banners.
   */
  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
    this.testResult.set(null);
  }

  /**
   * Extracts user-friendly error details from HTTP and application exceptions.
   */
  private formatError(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
      return err.problem?.detail || err.message || fallback;
    }
    if (err instanceof HttpErrorResponse) {
      if (typeof err.error === 'object' && err.error !== null) {
        const errorBody = err.error as Record<string, unknown>;
        const detail = errorBody['detail'] ?? errorBody['message'];
        if (typeof detail === 'string' && detail.trim()) {
          return detail;
        }
      }
      return err.message || fallback;
    }
    if (err instanceof Error) {
      return err.message;
    }
    return fallback;
  }
}
