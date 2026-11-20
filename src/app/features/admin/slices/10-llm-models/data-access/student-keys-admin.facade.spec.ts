import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  StudentKeysAdminModel,
  StudentKeysProviderEntry,
  StudentKeysSettings,
} from './student-keys-admin.models';
import { StudentKeysAdminService } from './student-keys-admin.service';
import { StudentKeysAdminFacade } from './student-keys-admin.facade';

const settings: StudentKeysSettings = {
  enabled: true,
  locked: false,
  lockedReason: null,
  disabledReason: null,
  updatedAt: '2026-11-19T10:00:00Z',
  updatedBy: 'Ana Admin',
};

function provider(
  id: string,
  enabled: boolean,
  modelsTotal = 2,
  modelsEnabled = 1,
): StudentKeysProviderEntry {
  return {
    provider: id,
    providerLabel: id === 'chatgpt-codex' ? 'ChatGPT Codex' : id,
    enabled,
    modelsTotal,
    modelsEnabled,
  };
}

function model(overrides: Partial<StudentKeysAdminModel> = {}): StudentKeysAdminModel {
  return {
    deploymentId: 'dep-1',
    provider: 'openai',
    modelId: 'gpt-x',
    displayName: 'GPT X',
    tutorEnabled: false,
    codeAgentEnabled: true,
    providerLabel: 'OpenAI',
    host: 'api.openai.com',
    retentionClass: 'FORCED_NO_STORE',
    acceptedForAssistedLevels: true,
    acceptedBy: null,
    acceptedAt: null,
    probeMode: 'MODELS',
    ...overrides,
  };
}

function apiError(status: number, code: string, message: string): ApiError {
  return new ApiError(
    {
      type: 'about:blank',
      title: 'Error',
      status,
      detail: 'server text',
      instance: '',
      requestId: 'req-1',
      code,
    },
    null,
    message,
  );
}

describe('StudentKeysAdminFacade', () => {
  let facade: StudentKeysAdminFacade;
  let service: {
    settings: ReturnType<typeof vi.fn>;
    saveSettings: ReturnType<typeof vi.fn>;
    providers: ReturnType<typeof vi.fn>;
    saveProvider: ReturnType<typeof vi.fn>;
    models: ReturnType<typeof vi.fn>;
    saveModels: ReturnType<typeof vi.fn>;
    addCatalogModel: ReturnType<typeof vi.fn>;
    removeCatalogModel: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const knownProviders = [provider('openai', false), provider('groq', true)];
  const knownModels = [
    model(),
    model({ deploymentId: 'dep-2', provider: 'groq', modelId: 'llama', retentionClass: 'UNKNOWN' }),
  ];

  function load(overrides: Partial<StudentKeysSettings> = {}): void {
    service.settings.mockReturnValue(of({ ...settings, ...overrides }));
    service.providers.mockReturnValue(of(knownProviders));
    service.models.mockReturnValue(of(knownModels));
    facade.load();
  }

  beforeEach(() => {
    service = {
      settings: vi.fn(),
      saveSettings: vi.fn(),
      providers: vi.fn(),
      saveProvider: vi.fn(),
      models: vi.fn(),
      saveModels: vi.fn(),
      addCatalogModel: vi.fn(),
      removeCatalogModel: vi.fn(),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        StudentKeysAdminFacade,
        { provide: StudentKeysAdminService, useValue: service },
        { provide: ToastService, useValue: toast },
        provideFakeI18n(),
      ],
    });
    facade = TestBed.inject(StudentKeysAdminFacade);
  });

  it('A1 builds the view with the first enabled provider selected', () => {
    load();

    const view = facade.view();
    expect(view?.role).toBe('admin');
    expect(view?.main).toBe('on');
    expect(view?.notice).toBeNull();
    expect(view?.fallback).toBeNull();
    expect(view?.selectedProvider).toBe('groq');
    expect(view?.providers).toEqual([
      {
        id: 'openai',
        label: 'openai',
        auth: 'apiKey',
        enabled: false,
        modelsTotal: 2,
        modelsEnabled: 1,
      },
      {
        id: 'groq',
        label: 'groq',
        auth: 'apiKey',
        enabled: true,
        modelsTotal: 2,
        modelsEnabled: 1,
      },
    ]);
    expect(view?.models).toEqual([
      {
        deploymentId: 'dep-2',
        modelId: 'llama',
        enabled: true,
        retentionClass: 'UNKNOWN',
        accepted: true,
        needsAcceptance: false,
        probeMode: 'MODELS',
        position: null,
        lastEnabled: false,
      },
    ]);
    expect(facade.loading()).toBe(false);
  });

  it('A2 a locked organization turns the switch into lockedByAgent and warns', () => {
    load({ locked: true });

    expect(facade.view()?.main).toBe('lockedByAgent');
    expect(facade.view()?.notice).toBe('agentOff');
  });

  it('A3 a disabled organization turns the view off', () => {
    load({ enabled: false });

    expect(facade.view()?.main).toBe('off');
    expect(facade.view()?.notice).toBe('off');
  });

  it('A4 toggles the main switch with a PUT and a toast', () => {
    load();
    service.saveSettings.mockReturnValue(of({ ...settings, enabled: false }));

    facade.mainToggled(false);

    expect(service.saveSettings).toHaveBeenCalledWith(false);
    expect(facade.view()?.main).toBe('off');
    expect(toast.success).toHaveBeenCalledWith('studentKeys.toast.mainOff');
    expect(facade.busy()).toBe(false);
  });

  it('A5 a locked 409 shows the error and reads the settings again', () => {
    load();
    const locked = apiError(409, 'STUDENT_KEYS_LOCKED_BY_CODE_AGENT', 'Turn the code agent on');
    service.saveSettings.mockReturnValue(throwError(() => locked));
    service.settings.mockReturnValue(of({ ...settings, locked: true }));

    facade.mainToggled(true);

    expect(facade.error()).toBe('Turn the code agent on');
    expect(service.settings).toHaveBeenCalledTimes(2);
    expect(facade.view()?.main).toBe('lockedByAgent');
    expect(facade.busy()).toBe(false);
  });

  it('A6 toggles one provider and keeps its returned state', () => {
    load();
    const updated = provider('openai', true, 2, 2);
    service.saveProvider.mockReturnValue(of(updated));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of([updated]));

    facade.providerToggled({ provider: 'openai', enabled: true });

    expect(service.saveProvider).toHaveBeenCalledWith('openai', true);
    expect(facade.view()?.providers[0]).toMatchObject({ id: 'openai', enabled: true });
    expect(toast.success).toHaveBeenCalledWith('studentKeys.toast.saved');
  });

  it('A7 sends every enabled mark of every provider with the toggle applied and the tutor off', () => {
    load();
    service.saveModels.mockReturnValue(of([]));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.modelToggled({ deploymentId: 'dep-2', enabled: false });

    expect(service.saveModels).toHaveBeenCalledWith([
      {
        deploymentId: 'dep-1',
        tutorEnabled: false,
        codeAgentEnabled: true,
        acceptedForAssistedLevels: true,
        probeMode: 'MODELS',
      },
      {
        deploymentId: 'dep-2',
        tutorEnabled: false,
        codeAgentEnabled: false,
        acceptedForAssistedLevels: true,
        probeMode: 'MODELS',
      },
    ]);
    expect(service.models).toHaveBeenCalledTimes(2);
  });

  it('A7b keeps the acceptance and the probe mode of a model that is off', () => {
    load();
    service.saveModels.mockReturnValue(of([]));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.modelToggled({ deploymentId: 'dep-1', enabled: false });

    const sent = service.saveModels.mock.calls[0][0] as { deploymentId: string }[];
    expect(sent.map(mark => mark.deploymentId)).toEqual(['dep-1', 'dep-2']);
  });

  it('A7c reloads the models and the counters after the main toggle', () => {
    load();
    service.saveSettings.mockReturnValue(of({ ...settings, enabled: false }));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));
    const before = service.models.mock.calls.length;

    facade.mainToggled(false);

    expect(service.models.mock.calls.length).toBe(before + 1);
  });

  it('A8 unchecking the acceptance also disables the model and still sends it', () => {
    load();
    service.saveModels.mockReturnValue(of([]));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.acceptanceChanged({ deploymentId: 'dep-1', accepted: false });

    expect(service.saveModels).toHaveBeenCalledWith([
      {
        deploymentId: 'dep-1',
        tutorEnabled: false,
        codeAgentEnabled: false,
        acceptedForAssistedLevels: false,
        probeMode: 'MODELS',
      },
      {
        deploymentId: 'dep-2',
        tutorEnabled: false,
        codeAgentEnabled: true,
        acceptedForAssistedLevels: true,
        probeMode: 'MODELS',
      },
    ]);
  });

  it('A9 sends the probe mode of the chosen model', () => {
    load();
    service.saveModels.mockReturnValue(of([]));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.probeChanged({ deploymentId: 'dep-1', probeMode: 'CHAT_1_TOKEN' });

    expect(service.saveModels.mock.calls[0][0]).toContainEqual({
      deploymentId: 'dep-1',
      tutorEnabled: false,
      codeAgentEnabled: true,
      acceptedForAssistedLevels: true,
      probeMode: 'CHAT_1_TOKEN',
    });
  });

  it('A13 acceptance of a disabled model reaches the backend, on and off', () => {
    const disabled = model({
      deploymentId: 'dep-new',
      provider: 'chatgpt-codex',
      modelId: 'gpt-5.6-luna',
      retentionClass: 'UNKNOWN',
      acceptedForAssistedLevels: false,
      codeAgentEnabled: false,
    });
    service.settings.mockReturnValue(of(settings));
    service.providers.mockReturnValue(of(knownProviders));
    service.models.mockReturnValue(of([model(), disabled]));
    facade.load();
    service.saveModels.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    service.models.mockReturnValue(of([model(), { ...disabled, acceptedForAssistedLevels: true }]));
    facade.acceptanceChanged({ deploymentId: 'dep-new', accepted: true });

    expect(service.saveModels.mock.calls[0][0]).toContainEqual({
      deploymentId: 'dep-new',
      tutorEnabled: false,
      codeAgentEnabled: false,
      acceptedForAssistedLevels: true,
      probeMode: 'MODELS',
    });

    facade.acceptanceChanged({ deploymentId: 'dep-new', accepted: false });

    expect(service.saveModels.mock.calls[1][0]).toContainEqual({
      deploymentId: 'dep-new',
      tutorEnabled: false,
      codeAgentEnabled: false,
      acceptedForAssistedLevels: false,
      probeMode: 'MODELS',
    });
  });

  it('A14 a probe change on a disabled, unaccepted model also reaches the backend', () => {
    const disabled = model({
      deploymentId: 'dep-new',
      provider: 'openai',
      modelId: 'gpt-new',
      retentionClass: 'UNKNOWN',
      acceptedForAssistedLevels: false,
      codeAgentEnabled: false,
    });
    service.settings.mockReturnValue(of(settings));
    service.providers.mockReturnValue(of(knownProviders));
    service.models.mockReturnValue(of([model(), disabled]));
    facade.load();
    service.saveModels.mockReturnValue(of([]));
    service.models.mockReturnValue(of([]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.probeChanged({ deploymentId: 'dep-new', probeMode: 'CHAT_1_TOKEN' });

    expect(service.saveModels.mock.calls[0][0]).toContainEqual({
      deploymentId: 'dep-new',
      tutorEnabled: false,
      codeAgentEnabled: false,
      acceptedForAssistedLevels: false,
      probeMode: 'CHAT_1_TOKEN',
    });
  });

  it('A10 a successful catalog add reloads the catalog and tells it', () => {
    load();
    const added = model({
      deploymentId: 'dep-codex',
      provider: 'chatgpt-codex',
      modelId: 'gpt-5.6-luna',
    });
    service.addCatalogModel.mockReturnValue(of(added));
    service.models.mockReturnValue(of([...knownModels, added]));
    service.providers.mockReturnValue(of(knownProviders));

    facade.catalogAdd('gpt-5.6-luna');

    expect(service.addCatalogModel).toHaveBeenCalledWith('gpt-5.6-luna');
    expect(service.models).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('studentKeys.toast.added');
    expect(facade.addError()).toBeNull();
  });

  it('A11 a locked catalog add reports the add error and reads the settings again', () => {
    load();
    service.addCatalogModel.mockReturnValue(
      throwError(() =>
        apiError(409, 'STUDENT_KEYS_LOCKED_BY_CODE_AGENT', 'Turn the code agent on'),
      ),
    );
    service.settings.mockReturnValue(of({ ...settings, locked: true }));

    facade.catalogAdd('gpt-5.6-luna');

    expect(facade.addError()).toBe('Turn the code agent on');
    expect(facade.error()).toBeNull();
    expect(service.settings).toHaveBeenCalledTimes(2);
  });

  it('A12 a catalog remove deletes the deployment and reloads the catalog', () => {
    load();
    service.removeCatalogModel.mockReturnValue(of(undefined));
    service.models.mockReturnValue(of(knownModels.slice(1)));
    service.providers.mockReturnValue(of(knownProviders));

    facade.catalogRemove('dep-1');

    expect(service.removeCatalogModel).toHaveBeenCalledWith('dep-1');
    expect(service.models).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('studentKeys.toast.removed');
  });
});
