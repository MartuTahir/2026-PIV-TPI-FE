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

  it('opens the switch modal on activate and switches on confirm', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    expect(component.activationTarget()).toBe(approved!);

    component.confirmActivation();
    fixture.detectChanges();

    expect(service.models().find(model => model.id === approved!.id)?.status).toBe('ACTIVE');
    expect(component.activationTarget()).toBeNull();
    const actives = service
      .models()
      .filter(model => model.function === approved!.function && model.status === 'ACTIVE');
    expect(actives.length).toBe(1);
  });

  it('does not switch until the confirmation is explicit', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    fixture.detectChanges();

    expect(service.models().find(model => model.id === approved!.id)?.status).toBe('APPROVED');
    expect(component.activationTarget()).not.toBeNull();
  });

  it('shows the error in the modal when confirming a PENDING_REVIEW model', () => {
    const pending = service.models().find(model => model.status === 'PENDING_REVIEW');
    expect(pending).toBeDefined();

    component.activate(pending!);
    component.confirmActivation();
    fixture.detectChanges();

    expect(component.activationTarget()).not.toBeNull();
    expect(component.activationError()).not.toBe('');
  });

  it('exposes the current ACTIVE model of the same function', () => {
    const reserve = service.models().find(model => model.status === 'RESERVE');
    expect(reserve).toBeDefined();

    const current = component.currentActiveModel(reserve!);
    expect(current?.status).toBe('ACTIVE');
    expect(current?.function).toBe(reserve!.function);
  });

  it('reports no current model when the function has no ACTIVE model', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    expect(component.currentActiveModel(approved!)).toBeNull();
  });

  it('clears the modal without switching on cancel', () => {
    const approved = service.models().find(model => model.status === 'APPROVED');
    expect(approved).toBeDefined();

    component.activate(approved!);
    component.cancelActivation();

    expect(component.activationTarget()).toBeNull();
    expect(service.models().find(model => model.id === approved!.id)?.status).toBe('APPROVED');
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
