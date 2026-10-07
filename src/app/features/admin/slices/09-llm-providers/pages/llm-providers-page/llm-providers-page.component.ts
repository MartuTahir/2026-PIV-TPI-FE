import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  CreateProviderCredentialRequest,
  DiscoveredModel,
  TestModelResponse,
} from '../../data-access/llm-provider.models';
import { LlmProvidersService } from '../../data-access/llm-providers.service';
import { LlmProviderCredentialsTableComponent } from '../../ui/llm-provider-credentials-table/llm-provider-credentials-table.component';

/**
 * Smart container page for managing LLM providers and credentials.
 * Handles credential registration, model discovery, and connectivity tests.
 */
@Component({
  selector: 'app-llm-providers-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericSelect,
    GenericTitle,
    LlmProviderCredentialsTableComponent,
  ],
  templateUrl: './llm-providers-page.component.html',
  styleUrl: './llm-providers-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProvidersPageComponent {
  private readonly service = inject(LlmProvidersService);
  private readonly formBuilder = inject(FormBuilder);

  /**
   * Installed providers available for credential registration.
   */
  readonly providers = this.service.providers;

  /** Options of the provider select. */
  readonly providerOptions = computed<GenericSelectOption[]>(() =>
    this.providers().map(provider => ({ value: provider.key, label: provider.name })),
  );

  /**
   * Configured credentials list.
   */
  readonly credentials = this.service.credentials;

  /**
   * Currently selected credential ID.
   */
  readonly selectedCredentialId = this.service.selectedCredentialId;

  /**
   * Models discovered so far, by credential id.
   */
  readonly modelsByCredential = this.service.modelsByCredential;

  /**
   * Discovered models for the selected credential.
   */
  readonly discoveredModels = this.service.discoveredModels;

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
   * Registration form with protected password input.
   */
  readonly form = this.formBuilder.group({
    providerKey: this.formBuilder.nonNullable.control('openai', Validators.required),
    displayName: this.formBuilder.nonNullable.control('', [
      Validators.required,
      Validators.minLength(3),
    ]),
    apiKey: this.formBuilder.nonNullable.control('', [
      Validators.required,
      Validators.minLength(8),
    ]),
  });

  /**
   * Handles credential form submission.
   */
  submit(): void {
    this.clearAlerts();
    if (this.form.invalid) {
      this.errorMessage.set(
        'Por favor complete todos los campos requeridos (la clave debe tener al menos 8 caracteres).',
      );
      return;
    }

    try {
      const request: CreateProviderCredentialRequest = {
        providerKey: this.form.value.providerKey ?? 'openai',
        displayName: this.form.value.displayName ?? '',
        apiKey: this.form.value.apiKey ?? '',
      };

      this.service.createCredential(request);
      this.successMessage.set(
        `Credencial "${request.displayName}" registrada exitosamente con clave enmascarada.`,
      );
      this.form.reset({ providerKey: 'openai', displayName: '', apiKey: '' });
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Error inesperado al registrar credencial.',
      );
    }
  }

  /**
   * Triggers model discovery for the given credential.
   */
  onDiscoverModels(credentialId: string): void {
    this.clearAlerts();
    try {
      const models = this.service.discoverModels(credentialId);
      this.successMessage.set(
        `Se descubrieron ${models.length} modelos para la credencial seleccionada.`,
      );
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Error al descubrir modelos.');
    }
  }

  /**
   * Disables an active credential.
   */
  onDisableCredential(credentialId: string): void {
    this.clearAlerts();
    try {
      this.service.disableCredential(credentialId);
      this.successMessage.set('Credencial desactivada exitosamente.');
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Error al deshabilitar la credencial.',
      );
    }
  }

  /**
   * Enables a disabled credential.
   */
  onEnableCredential(credentialId: string): void {
    this.clearAlerts();
    this.service.enableCredential(credentialId);
    this.successMessage.set('Credencial activada exitosamente.');
  }

  /**
   * Tests connectivity to a discovered model.
   */
  onTestModel(model: DiscoveredModel): void {
    const credId = this.selectedCredentialId();
    if (!credId) {
      this.errorMessage.set('No hay ninguna credencial seleccionada para probar.');
      return;
    }

    this.clearAlerts();
    try {
      const result = this.service.testModel(credId, model.modelId);
      this.testResult.set(result);
      this.successMessage.set(
        `Conexión exitosa con el modelo ${model.displayName} (${result.latencyMs}ms).`,
      );
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Fallo en la prueba de conectividad.',
      );
    }
  }

  /**
   * Resets alert banners.
   */
  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
    this.testResult.set(null);
  }
}
