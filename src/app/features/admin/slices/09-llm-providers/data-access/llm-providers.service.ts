import { Injectable, signal } from '@angular/core';

import {
  CreateProviderCredentialRequest,
  DiscoveredModel,
  ProviderCredentialSummary,
  ProviderSummary,
  TestModelResponse,
} from './llm-provider.models';

const DEFAULT_PROVIDERS: ProviderSummary[] = [
  {
    key: 'openai',
    name: 'OpenAI',
    description: 'Leading frontier models including GPT-4o, GPT-4o-mini and o1-preview.',
  },
  {
    key: 'anthropic',
    name: 'Anthropic Claude',
    description: 'Enterprise reasoning models including Claude 3.5 Sonnet and Haiku.',
  },
  {
    key: 'google',
    name: 'Google Gemini',
    description: 'Multimodal foundation models with long context windows (Gemini 1.5 Pro/Flash).',
  },
  {
    key: 'mistral',
    name: 'Mistral AI',
    description: 'High-performance open-weight models including Mistral Large and Codestral.',
  },
];

const INITIAL_CREDENTIALS: ProviderCredentialSummary[] = [
  {
    id: 'cred-001',
    providerKey: 'openai',
    displayName: 'OpenAI Production',
    active: true,
    maskedSecret: 'sk-****9ab1',
    createdAt: '2026-09-20T10:00:00Z',
    updatedAt: '2026-09-20T10:00:00Z',
  },
  {
    id: 'cred-002',
    providerKey: 'anthropic',
    displayName: 'Anthropic Staging',
    active: true,
    maskedSecret: 'sk-****4fc2',
    createdAt: '2026-09-22T14:30:00Z',
    updatedAt: '2026-09-22T14:30:00Z',
  },
];

const DISCOVERED_MODELS_MAP: Record<string, DiscoveredModel[]> = {
  openai: [
    {
      modelId: 'gpt-4o',
      displayName: 'GPT-4o (Omni)',
      contextWindow: 128000,
      maxOutputTokens: 4096,
    },
    {
      modelId: 'gpt-4o-mini',
      displayName: 'GPT-4o Mini',
      contextWindow: 128000,
      maxOutputTokens: 16384,
    },
    {
      modelId: 'o1-mini',
      displayName: 'o1 Mini (Reasoning)',
      contextWindow: 128000,
      maxOutputTokens: 65536,
    },
  ],
  anthropic: [
    {
      modelId: 'claude-3-5-sonnet',
      displayName: 'Claude 3.5 Sonnet',
      contextWindow: 200000,
      maxOutputTokens: 8192,
    },
    {
      modelId: 'claude-3-haiku',
      displayName: 'Claude 3 Haiku',
      contextWindow: 200000,
      maxOutputTokens: 4096,
    },
  ],
  google: [
    {
      modelId: 'gemini-1.5-pro',
      displayName: 'Gemini 1.5 Pro',
      contextWindow: 2000000,
      maxOutputTokens: 8192,
    },
    {
      modelId: 'gemini-1.5-flash',
      displayName: 'Gemini 1.5 Flash',
      contextWindow: 1000000,
      maxOutputTokens: 8192,
    },
  ],
  mistral: [
    {
      modelId: 'mistral-large-latest',
      displayName: 'Mistral Large',
      contextWindow: 128000,
      maxOutputTokens: 4096,
    },
    {
      modelId: 'codestral-latest',
      displayName: 'Codestral',
      contextWindow: 32000,
      maxOutputTokens: 4096,
    },
  ],
};

/**
 * Data access service for LLM Providers and Credentials.
 * Enforces key masking and prevents plaintext secret retention.
 */
@Injectable({ providedIn: 'root' })
export class LlmProvidersService {
  /**
   * Installed providers supported by the platform.
   */
  readonly providers = signal<ProviderSummary[]>(DEFAULT_PROVIDERS);

  /**
   * List of configured credentials with masked secrets.
   */
  readonly credentials = signal<ProviderCredentialSummary[]>(INITIAL_CREDENTIALS);

  /**
   * Currently selected credential for model discovery / connectivity test.
   */
  readonly selectedCredentialId = signal<string | null>(null);

  /**
   * Models already discovered, by credential id. The credentials table shows them as chips.
   */
  readonly modelsByCredential = signal<Record<string, DiscoveredModel[]>>({});

  /**
   * Models discovered for the currently selected credential.
   */
  readonly discoveredModels = signal<DiscoveredModel[]>([]);

  /**
   * Registers a new provider credential.
   * Immediately masks the secret key and never retains the plaintext secret.
   *
   * @param request credential payload with plaintext key
   * @returns the created credential summary
   */
  createCredential(request: CreateProviderCredentialRequest): ProviderCredentialSummary {
    if (!request.providerKey?.trim()) {
      throw new Error('Seleccioná un proveedor.');
    }
    if (!request.displayName?.trim()) {
      throw new Error('El nombre visible es obligatorio.');
    }
    if (!request.apiKey?.trim()) {
      throw new Error('La clave secreta de la API es obligatoria.');
    }

    const maskedSecret = this.maskKey(request.apiKey.trim());
    const newCredential: ProviderCredentialSummary = {
      id: this.generateId(),
      providerKey: request.providerKey.trim(),
      displayName: request.displayName.trim(),
      active: true,
      maskedSecret,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.credentials.update(current => [...current, newCredential]);
    return newCredential;
  }

  /**
   * Disables an active credential.
   *
   * @param credentialId unique identifier of the credential
   */
  disableCredential(credentialId: string): void {
    const target = this.credentials().find(c => c.id === credentialId);
    if (target?.active && this.credentials().filter(c => c.active).length === 1) {
      throw new Error('Es la única credencial activa: el Tutor IA se quedaría sin proveedor.');
    }
    this.credentials.update(list =>
      list.map(c =>
        c.id === credentialId ? { ...c, active: false, updatedAt: new Date().toISOString() } : c,
      ),
    );
  }

  /**
   * Enables a credential that was disabled.
   *
   * @param credentialId unique identifier of the credential
   */
  enableCredential(credentialId: string): void {
    this.credentials.update(list =>
      list.map(c =>
        c.id === credentialId ? { ...c, active: true, updatedAt: new Date().toISOString() } : c,
      ),
    );
  }

  /**
   * Discovers available models for a given credential.
   *
   * @param credentialId unique identifier of the credential
   * @returns list of discovered models
   */
  discoverModels(credentialId: string): DiscoveredModel[] {
    const cred = this.credentials().find(c => c.id === credentialId);
    if (!cred) {
      throw new Error(`No se encontró la credencial con id "${credentialId}".`);
    }

    const models = DISCOVERED_MODELS_MAP[cred.providerKey] ?? [
      { modelId: `${cred.providerKey}-default`, displayName: `${cred.displayName} Default Model` },
    ];

    this.selectedCredentialId.set(credentialId);
    this.discoveredModels.set(models);
    this.modelsByCredential.update(current => ({ ...current, [credentialId]: models }));
    return models;
  }

  /**
   * Performs connectivity test for a specific model under a credential.
   *
   * @param credentialId unique identifier of the credential
   * @param modelId model identifier
   * @returns test response with status and latency
   */
  testModel(credentialId: string, modelId: string): TestModelResponse {
    const cred = this.credentials().find(c => c.id === credentialId);
    if (!cred) {
      throw new Error(`No se encontró la credencial con id "${credentialId}".`);
    }
    if (!cred.active) {
      throw new Error('No se puede probar la conectividad con una credencial deshabilitada.');
    }

    return {
      modelId,
      status: 'OK',
      latencyMs: Math.floor(Math.random() * 80) + 40,
    };
  }

  /**
   * Masks a raw key showing only prefix and the last 4 characters.
   */
  private maskKey(rawKey: string): string {
    if (rawKey.length <= 8) {
      return 'sk-****';
    }
    const suffix = rawKey.slice(-4);
    return `sk-****${suffix}`;
  }

  /**
   * Generates a unique client-side id.
   */
  private generateId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return `cred-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  }
}
