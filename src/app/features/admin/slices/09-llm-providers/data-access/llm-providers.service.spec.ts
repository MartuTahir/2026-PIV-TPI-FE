import { CreateProviderCredentialRequest } from './llm-provider.models';
import { LlmProvidersService } from './llm-providers.service';

describe('LlmProvidersService', () => {
  let service: LlmProvidersService;

  beforeEach(() => {
    service = new LlmProvidersService();
  });

  it('exposes installed providers list', () => {
    expect(service.providers().length).toBeGreaterThanOrEqual(4);
    expect(service.providers().some(p => p.key === 'openai')).toBe(true);
    expect(service.providers().some(p => p.key === 'anthropic')).toBe(true);
  });

  it('exposes configured credentials list', () => {
    expect(service.credentials().length).toBeGreaterThanOrEqual(2);
    expect(service.credentials().every(c => c.maskedSecret.startsWith('sk-****'))).toBe(true);
  });

  it('creates credential and masks the secret key without retaining plaintext', () => {
    const rawApiKey = 'sk-proj-abc123xyz987654321';
    const request: CreateProviderCredentialRequest = {
      providerKey: 'google',
      displayName: 'Google Cloud Gemini',
      apiKey: rawApiKey,
    };

    const created = service.createCredential(request);

    expect(created.id).toBeDefined();
    expect(created.providerKey).toBe('google');
    expect(created.displayName).toBe('Google Cloud Gemini');
    expect(created.active).toBe(true);
    expect(created.maskedSecret).toBe('sk-****4321');
    expect((created as unknown as Record<string, unknown>)['apiKey']).toBeUndefined();

    // Verify stored credential in signals
    const stored = service.credentials().find(c => c.id === created.id);
    expect(stored).toBeDefined();
    expect(stored?.maskedSecret).not.toContain(rawApiKey);
  });

  it('throws when creating credential with missing required fields', () => {
    expect(() =>
      service.createCredential({ providerKey: '', displayName: 'Test', apiKey: 'sk-123' }),
    ).toThrow('Seleccioná un proveedor.');

    expect(() =>
      service.createCredential({ providerKey: 'openai', displayName: '', apiKey: 'sk-123' }),
    ).toThrow('El nombre visible es obligatorio.');

    expect(() =>
      service.createCredential({ providerKey: 'openai', displayName: 'Test', apiKey: '' }),
    ).toThrow('La clave secreta de la API es obligatoria.');
  });

  it('disables an active credential', () => {
    const cred = service.credentials()[0];
    expect(cred.active).toBe(true);

    service.disableCredential(cred.id);

    const updated = service.credentials().find(c => c.id === cred.id);
    expect(updated?.active).toBe(false);
  });

  it('refuses to disable the only active credential', () => {
    const [first, second] = service.credentials();
    service.disableCredential(first.id);

    expect(() => service.disableCredential(second.id)).toThrow('única credencial activa');
    expect(service.credentials().find(c => c.id === second.id)?.active).toBe(true);
  });

  it('enables a disabled credential again', () => {
    const [first] = service.credentials();
    service.disableCredential(first.id);

    service.enableCredential(first.id);

    expect(service.credentials().find(c => c.id === first.id)?.active).toBe(true);
  });

  it('keeps the discovered models of each credential for the table', () => {
    const cred = service.credentials()[0];

    service.discoverModels(cred.id);

    expect(service.modelsByCredential()[cred.id].length).toBeGreaterThan(0);
  });

  it('discovers models for a valid credential and updates selected signals', () => {
    const cred = service.credentials().find(c => c.providerKey === 'openai');
    expect(cred).toBeDefined();

    const models = service.discoverModels(cred!.id);

    expect(models.length).toBeGreaterThan(0);
    expect(models.some(m => m.modelId === 'gpt-4o')).toBe(true);
    expect(service.selectedCredentialId()).toBe(cred!.id);
    expect(service.discoveredModels()).toEqual(models);
  });

  it('throws error when discovering models for non-existent credential', () => {
    expect(() => service.discoverModels('non-existent-id')).toThrow(
      'No se encontró la credencial con id "non-existent-id".',
    );
  });

  it('tests model connectivity successfully on an active credential', () => {
    const cred = service.credentials().find(c => c.active);
    expect(cred).toBeDefined();

    const response = service.testModel(cred!.id, 'gpt-4o');

    expect(response.modelId).toBe('gpt-4o');
    expect(response.status).toBe('OK');
    expect(response.latencyMs).toBeGreaterThan(0);
  });

  it('throws error when testing model connectivity on a disabled credential', () => {
    const cred = service.credentials()[0];
    service.disableCredential(cred.id);

    expect(() => service.testModel(cred.id, 'gpt-4o')).toThrow(
      'No se puede probar la conectividad con una credencial deshabilitada.',
    );
  });

  it('handles short keys properly in masking', () => {
    const shortRequest: CreateProviderCredentialRequest = {
      providerKey: 'mistral',
      displayName: 'Mistral Short Key',
      apiKey: 'short',
    };

    const created = service.createCredential(shortRequest);
    expect(created.maskedSecret).toBe('sk-****');
  });
});
