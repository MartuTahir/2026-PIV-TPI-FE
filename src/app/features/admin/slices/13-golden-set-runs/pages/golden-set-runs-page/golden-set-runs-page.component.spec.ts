import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { LlmModel } from '../../../10-llm-models/data-access/llm-model.models';
import { LlmModelsService } from '../../../10-llm-models/data-access/llm-models.service';
import { CalibrationRun, GoldenSetCase } from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import { GoldenSetRunsPageComponent } from './golden-set-runs-page.component';

interface ResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: ResourceState<T>): FakeResource<T> {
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

const RUNS: CalibrationRun[] = [
  {
    id: 'run-1',
    modelId: 'm-1',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    maeFinal: 2.1,
    maxIndividualError: 4.3,
    toleranceUsed: 5,
    verdict: 'APPROVED',
    createdAt: '2026-10-04T12:00:00Z',
    results: [],
  },
  {
    id: 'run-2',
    modelId: 'm-2',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    maeFinal: 5.8,
    maxIndividualError: 9.2,
    toleranceUsed: 5,
    verdict: 'DISAPPROVE',
    createdAt: '2026-10-04T13:30:00Z',
    results: [],
  },
];

const CASES: GoldenSetCase[] = [
  { id: 'case-1', input: 'Caso 1', referenceScore: 5 },
  { id: 'case-2', input: 'Caso 2', referenceScore: 8 },
];

const MODELS: LlmModel[] = [
  {
    id: 'm-1',
    provider: 'openai',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'ACTIVE',
  },
];

interface SetupResult {
  fixture: ComponentFixture<GoldenSetRunsPageComponent>;
  component: GoldenSetRunsPageComponent;
  createMock: ReturnType<typeof vi.fn>;
  createSubject: Subject<CalibrationRun>;
  getRunMock: ReturnType<typeof vi.fn>;
  runsResource: FakeResource<CalibrationRun[]>;
}

function setup(overrides?: {
  runs?: ResourceState<CalibrationRun[]>;
  cases?: ResourceState<GoldenSetCase[]>;
  models?: ResourceState<LlmModel[]>;
}): SetupResult {
  const createSubject = new Subject<CalibrationRun>();
  const createMock = vi.fn(() => createSubject.asObservable());
  const getRunMock = vi.fn(() => new Subject<CalibrationRun>().asObservable());
  const runsResource = stubResource<CalibrationRun[]>(overrides?.runs ?? { value: RUNS });
  const casesResource = stubResource<GoldenSetCase[]>(overrides?.cases ?? { value: CASES });
  const modelsResource = stubResource<LlmModel[]>(overrides?.models ?? { value: MODELS });

  TestBed.configureTestingModule({
    imports: [GoldenSetRunsPageComponent],
    providers: [
      {
        provide: CalibrationRunsService,
        useValue: {
          runsResource: () => runsResource as unknown as HttpResourceRef<CalibrationRun[]>,
          goldenSetCasesResource: () =>
            casesResource as unknown as HttpResourceRef<GoldenSetCase[]>,
          create: createMock,
          getRun: getRunMock,
        },
      },
      {
        provide: LlmModelsService,
        useValue: {
          modelsResource: () => modelsResource as unknown as HttpResourceRef<LlmModel[]>,
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(GoldenSetRunsPageComponent);
  const component = fixture.componentInstance;
  fixture.detectChanges();

  return { fixture, component, createMock, createSubject, getRunMock, runsResource };
}

function inputEvent(value: string): Event {
  return { target: { value } } as unknown as Event;
}

function host(fixture: ComponentFixture<GoldenSetRunsPageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

describe('GoldenSetRunsPageComponent', () => {
  it('renders the calibration runs with their verdict badges', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelectorAll('.run-card').length).toBe(RUNS.length);
    expect(host(fixture).textContent).toContain('Aprobado');
    expect(host(fixture).textContent).toContain('Desaprobado');
  });

  it('shows the empty state when no run exists', () => {
    const { fixture } = setup({ runs: { value: [] } });

    expect(host(fixture).textContent).toContain('Sin corridas');
    expect(host(fixture).querySelectorAll('.run-card').length).toBe(0);
  });

  it('shows an error callout when the runs fail to load', () => {
    const { fixture } = setup({ runs: { error: new Error('down') } });

    expect(host(fixture).textContent).toContain('No se pudieron cargar las corridas');
  });

  it('shows an error callout when the golden set cases fail to load', () => {
    const { fixture } = setup({ cases: { error: new Error('down') } });

    expect(host(fixture).textContent).toContain('No se pudieron cargar los casos del golden set');
  });

  it('shows an error callout when the model catalog fails to load', () => {
    const { fixture } = setup({ models: { error: new Error('down') } });

    expect(host(fixture).textContent).toContain('No se pudo cargar el catálogo de modelos');
  });

  it('renders one score input per golden set case in the form', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelectorAll('.score-row').length).toBe(CASES.length);
  });

  it('creates the run when the form is submitted through its submit button', () => {
    const { fixture, component, createMock } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('4'));
    component.setScore('case-2', inputEvent('8.5'));
    fixture.detectChanges();

    const form = host(fixture).querySelector('form.create-form')!;
    form.dispatchEvent(new Event('submit'));

    expect(createMock).toHaveBeenCalledWith({
      modelId: 'm-1',
      scores: [
        { goldenSetCaseId: 'case-1', modelScore: 4 },
        { goldenSetCaseId: 'case-2', modelScore: 8.5 },
      ],
    });
  });

  it('creates a run with the model and every case score, then reloads', () => {
    const { fixture, component, createMock, createSubject, runsResource } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('4'));
    component.setScore('case-2', inputEvent('8.5'));
    fixture.detectChanges();

    component.create();

    expect(createMock).toHaveBeenCalledWith({
      modelId: 'm-1',
      scores: [
        { goldenSetCaseId: 'case-1', modelScore: 4 },
        { goldenSetCaseId: 'case-2', modelScore: 8.5 },
      ],
    });
    createSubject.next(RUNS[0]);
    fixture.detectChanges();

    expect(runsResource.reloadCalls).toBe(1);
    expect(component.successMessage()).toContain('Corrida');
    expect(component.selectedModelId()).toBe('');
    expect(component.scoreEntries()).toEqual({});
  });

  it('rejects creating without a selected model', () => {
    const { fixture, component, createMock } = setup();

    component.create();
    fixture.detectChanges();

    expect(createMock).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('modelo');
    expect(host(fixture).textContent).toContain('Seleccioná un modelo');
  });

  it('rejects creating while any case score is missing', () => {
    const { component, createMock } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('4'));

    component.create();

    expect(createMock).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('todos los casos');
  });

  it('rejects creating with a score outside the allowed range', () => {
    const { component, createMock } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('150'));
    component.setScore('case-2', inputEvent('8'));

    component.create();

    expect(createMock).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('entre 0 y 100');
  });

  it('shows the backend problem detail when the create request fails', () => {
    const { component, createSubject } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('4'));
    component.setScore('case-2', inputEvent('8'));

    component.create();
    createSubject.error(
      new HttpErrorResponse({ status: 422, error: { message: 'Falta el puntaje del caso 2' } }),
    );

    expect(component.errorMessage()).toBe('Falta el puntaje del caso 2');
    expect(component.isSubmitting()).toBe(false);
  });

  it('falls back to the status when the create error has no body', () => {
    const { component, createSubject } = setup();

    component.selectedModelId.set('m-1');
    component.setScore('case-1', inputEvent('4'));
    component.setScore('case-2', inputEvent('8'));

    component.create();
    createSubject.error(new HttpErrorResponse({ status: 503, error: null }));

    expect(component.errorMessage()).toBe('La solicitud falló (503).');
  });

  it('loads and renders the per-case detail of a run', () => {
    const { fixture, component, getRunMock } = setup();
    const detailSubject = new Subject<CalibrationRun>();

    getRunMock.mockReturnValueOnce(detailSubject.asObservable());

    component.showDetail(RUNS[0]);
    expect(getRunMock).toHaveBeenCalledWith('run-1');

    detailSubject.next({
      ...RUNS[0],
      results: [
        {
          goldenSetCaseId: 'case-1',
          caseInput: 'Caso 1',
          referenceScore: 5,
          modelScore: 4,
          absoluteError: 1,
        },
      ],
    });
    fixture.detectChanges();

    expect(host(fixture).querySelector('.run-detail')).not.toBeNull();
    expect(host(fixture).querySelectorAll('.detail-table tbody tr').length).toBe(1);
  });

  it('applies a JSON import of scores over the form', () => {
    const { component } = setup();

    component.jsonImport.set('{"case-1": 3, "case-2": 9}');
    component.applyJsonImport();

    expect(component.scoreEntries()).toEqual({ 'case-1': 3, 'case-2': 9 });
    expect(component.errorMessage()).toBeNull();
  });

  it('ignores and reports JSON scores for cases outside the golden set', () => {
    const { component } = setup();

    component.jsonImport.set('{"case-1": 3, "unknown": 5}');
    component.applyJsonImport();

    expect(component.scoreEntries()).toEqual({ 'case-1': 3 });
    expect(component.errorMessage()).toContain('1');
  });

  it('rejects an invalid JSON import', () => {
    const { component } = setup();

    component.jsonImport.set('not json');
    component.applyJsonImport();

    expect(component.scoreEntries()).toEqual({});
    expect(component.errorMessage()).toContain('JSON');
  });
});
