import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LlmModelsService } from '../../data-access/llm-models.service';
import { LlmModelsPageComponent } from './llm-models-page.component';

describe('LlmModelsPageComponent', () => {
  let fixture: ComponentFixture<LlmModelsPageComponent>;
  let component: LlmModelsPageComponent;
  let service: LlmModelsService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmModelsPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmModelsPageComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(LlmModelsService);
    fixture.detectChanges();
  });

  it('renders the model catalog', () => {
    expect(component.filteredModels().length).toBeGreaterThan(0);
  });

  it('filters models by function', () => {
    component.onFilterChange({ target: { value: 'TUTOR' } } as unknown as Event);
    fixture.detectChanges();

    expect(component.filteredModels().length).toBeGreaterThan(0);
    expect(component.filteredModels().every(model => model.function === 'TUTOR')).toBe(true);
  });

  it('registers a model in PENDING_REVIEW', () => {
    component.form.setValue({
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    });

    component.submit();

    const created = service.models().find(model => model.modelName === 'model-x');
    expect(created?.status).toBe('PENDING_REVIEW');
  });

  it('activates an APPROVED model and keeps a single ACTIVE per function', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    fixture.detectChanges();

    expect(service.models().find(model => model.id === approved!.id)?.status).toBe('ACTIVE');
    const actives = service
      .models()
      .filter(model => model.function === approved!.function && model.status === 'ACTIVE');
    expect(actives.length).toBe(1);
  });

  it('shows the error banner when activating a PENDING_REVIEW model', () => {
    const pending = service.models().find(model => model.status === 'PENDING_REVIEW');
    expect(pending).toBeDefined();

    component.activate(pending!);
    fixture.detectChanges();

    expect(component.errorMessage()).not.toBeNull();
  });

  it('shows the error banner when retiring an ACTIVE model', () => {
    const active = service.models().find(model => model.status === 'ACTIVE');
    expect(active).toBeDefined();

    component.retire(active!);
    fixture.detectChanges();

    expect(component.errorMessage()).not.toBeNull();
  });

  it('retires a non-active model', () => {
    const reserve = service.models().find(model => model.status === 'RESERVE');
    expect(reserve).toBeDefined();

    component.retire(reserve!);
    fixture.detectChanges();

    expect(service.models().find(model => model.id === reserve!.id)?.status).toBe('RETIRED');
  });
});
