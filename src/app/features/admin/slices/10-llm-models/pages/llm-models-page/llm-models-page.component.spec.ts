import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { LlmModel } from '../../data-access/llm-model.models';
import { LlmModelsService } from '../../data-access/llm-models.service';
import { LlmModelsPageComponent } from './llm-models-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}): FakeResource<T> {
  const fake: FakeResource<T> = {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const CATALOG: LlmModel[] = [
  {
    id: 'm-1',
    provider: 'openai',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    function: 'TUTOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'ACTIVE',
  },
  {
    id: 'm-2',
    provider: 'anthropic',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    function: 'TUTOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'APPROVED',
  },
  {
    id: 'm-3',
    provider: 'google',
    modelName: 'gemini-pro',
    modelVersion: '1.5',
    function: 'TUTOR',
    temperature: 0.6,
    maxTokens: 2000,
    status: 'RESERVE',
  },
];

describe('LlmModelsPageComponent', () => {
  let fixture: ComponentFixture<LlmModelsPageComponent>;
  let component: LlmModelsPageComponent;
  let resource: FakeResource<LlmModel[]>;
  let createSubject: Subject<LlmModel>;
  let activateSubject: Subject<LlmModel>;
  let retireSubject: Subject<void>;
  let createMock: ReturnType<typeof vi.fn>;
  let activateMock: ReturnType<typeof vi.fn>;
  let retireMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    resource = stubResource<LlmModel[]>({ value: CATALOG });
    createSubject = new Subject<LlmModel>();
    activateSubject = new Subject<LlmModel>();
    retireSubject = new Subject<void>();
    createMock = vi.fn(() => createSubject.asObservable());
    activateMock = vi.fn(() => activateSubject.asObservable());
    retireMock = vi.fn(() => retireSubject.asObservable());

    await TestBed.configureTestingModule({
      imports: [LlmModelsPageComponent],
      providers: [
        {
          provide: LlmModelsService,
          useValue: {
            modelsResource: () => resource as unknown as HttpResourceRef<LlmModel[] | undefined>,
            create: createMock,
            activate: activateMock,
            retire: retireMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmModelsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the model catalog', () => {
    expect(component.filteredModels().length).toBe(CATALOG.length);
  });

  it('filters models by function', () => {
    component.onFilterChange({ target: { value: 'TUTOR' } } as unknown as Event);
    fixture.detectChanges();

    expect(component.filteredModels().length).toBeGreaterThan(0);
    expect(component.filteredModels().every(model => model.function === 'TUTOR')).toBe(true);
  });

  it('registers a model and reloads the catalog on success', () => {
    component.form.setValue({
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    });

    component.submit();
    expect(createMock).toHaveBeenCalled();
    createSubject.next({
      ...CATALOG[1],
      id: 'm-4',
      modelName: 'model-x',
      status: 'PENDING_REVIEW',
    });
    fixture.detectChanges();

    expect(resource.reloadCalls).toBe(1);
  });

  it('shows the error banner when the create fails', () => {
    component.form.setValue({
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    });

    component.submit();
    createSubject.error(
      new HttpErrorResponse({ status: 409, error: { message: 'Transition rejected' } }),
    );
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Transition rejected');
  });

  it('activates an APPROVED model after confirmation and reloads on success', () => {
    const approved = component.filteredModels().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    expect(component.activationTarget()).not.toBeNull();
    expect(activateMock).not.toHaveBeenCalled();

    component.confirmActivation();
    expect(activateMock).toHaveBeenCalledWith(approved!.id);
    activateSubject.next({ ...approved!, status: 'ACTIVE' });
    fixture.detectChanges();

    expect(component.activationTarget()).toBeNull();
    expect(resource.reloadCalls).toBe(1);
  });

  it('does not switch until the confirmation is explicit', () => {
    const approved = component.filteredModels().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    fixture.detectChanges();

    expect(component.filteredModels().find(model => model.id === approved!.id)?.status).toBe(
      'APPROVED',
    );
    expect(component.activationTarget()).not.toBeNull();
    expect(activateMock).not.toHaveBeenCalled();
  });

  it('shows the error in the modal when the activation fails', () => {
    const approved = component.filteredModels().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    component.confirmActivation();
    activateSubject.error(
      new HttpErrorResponse({ status: 409, error: { message: 'Transition rejected' } }),
    );
    fixture.detectChanges();

    expect(component.activationError()).not.toBe('');
    expect(component.activationTarget()).not.toBeNull();
  });

  it('exposes the current ACTIVE model of the same function', () => {
    const reserve = component.filteredModels().find(model => model.status === 'RESERVE');
    expect(reserve).toBeDefined();

    const current = component.currentActiveModel(reserve!);
    expect(current?.status).toBe('ACTIVE');
    expect(current?.function).toBe(reserve!.function);
  });

  it('clears the modal without switching on cancel', () => {
    const approved = component.filteredModels().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    component.cancelActivation();

    expect(component.activationTarget()).toBeNull();
    expect(activateMock).not.toHaveBeenCalled();
  });

  it('retires a non-active model and reloads on success', () => {
    const reserve = component.filteredModels().find(model => model.status === 'RESERVE');
    expect(reserve).toBeDefined();

    component.retire(reserve!);
    expect(retireMock).toHaveBeenCalledWith(reserve!.id);
    retireSubject.next();
    fixture.detectChanges();

    expect(resource.reloadCalls).toBe(1);
  });

  it('shows the error banner when retiring an ACTIVE model is rejected', () => {
    const active = component.filteredModels().find(model => model.status === 'ACTIVE');
    expect(active).toBeDefined();

    component.retire(active!);
    retireSubject.error(
      new HttpErrorResponse({
        status: 409,
        error: { message: 'An active model cannot be retired.' },
      }),
    );
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('An active model cannot be retired.');
  });
});
