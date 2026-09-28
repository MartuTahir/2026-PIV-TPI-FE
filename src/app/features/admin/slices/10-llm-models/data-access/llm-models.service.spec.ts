import { CreateLlmModelRequest } from './llm-model.models';
import { LlmModelsService } from './llm-models.service';

describe('LlmModelsService', () => {
  let service: LlmModelsService;

  beforeEach(() => {
    service = new LlmModelsService();
  });

  it('exposes the mock catalog', () => {
    expect(service.models().length).toBeGreaterThan(0);
  });

  it('creates a model in PENDING_REVIEW', () => {
    const request: CreateLlmModelRequest = {
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    };

    service.create(request);

    const created = service.models().find(model => model.modelName === 'model-x');
    expect(created?.status).toBe('PENDING_REVIEW');
    // LlmModel.providerId is optional post-T07-facade-alignment: the facade resolves it
    // from the credential server-side, so the mock leaves it unset at creation time.
    expect(created?.providerId).toBeUndefined();
    expect(created?.credentialId).toBe('credential-x');
  });

  it('activates an APPROVED model and demotes the previous ACTIVE of the function', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    service.activate(approved!.id);

    expect(service.models().find(model => model.id === approved!.id)?.status).toBe('ACTIVE');
    const actives = service
      .models()
      .filter(model => model.function === approved!.function && model.status === 'ACTIVE');
    expect(actives.length).toBe(1);
  });

  it('throws when activating from PENDING_REVIEW', () => {
    const pending = service.models().find(model => model.status === 'PENDING_REVIEW');
    expect(pending).toBeDefined();

    expect(() => service.activate(pending!.id)).toThrow();
  });

  it('throws when retiring an ACTIVE model', () => {
    const active = service.models().find(model => model.status === 'ACTIVE');
    expect(active).toBeDefined();

    expect(() => service.retire(active!.id)).toThrow();
  });

  it('retires a non-active model', () => {
    const reserve = service.models().find(model => model.status === 'RESERVE');
    expect(reserve).toBeDefined();

    service.retire(reserve!.id);

    expect(service.models().find(model => model.id === reserve!.id)?.status).toBe('RETIRED');
  });
});
