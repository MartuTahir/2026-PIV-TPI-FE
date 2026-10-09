import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericDrawer } from '@2026-p4-fe/ui';

import { LlmModel } from '../../data-access/llm-model.models';
import { LlmModelSwitchModalComponent } from './llm-model-switch-modal.component';

describe('LlmModelSwitchModalComponent', () => {
  let fixture: ComponentFixture<LlmModelSwitchModalComponent>;
  let component: LlmModelSwitchModalComponent;

  const targetModel: LlmModel = {
    id: 'model-new',
    provider: 'anthropic',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'APPROVED',
  };

  const currentModel: LlmModel = {
    id: 'model-active',
    provider: 'openai',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'ACTIVE',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmModelSwitchModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmModelSwitchModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('targetModel', targetModel);
    fixture.componentRef.setInput('currentModel', currentModel);
    fixture.detectChanges();
  });

  it('renders the current and the new model names', () => {
    const text = host().textContent ?? '';
    expect(text).toContain('gpt-4o-mini');
    expect(text).toContain('claude-sonnet');
  });

  it('shows a placeholder when there is no current model', () => {
    fixture.componentRef.setInput('currentModel', null);
    fixture.detectChanges();

    expect(host().textContent).toContain('Sin modelo activo');
  });

  it('renders the request error when provided', () => {
    fixture.componentRef.setInput('requestError', 'No se pudo conmutar el modelo.');
    fixture.detectChanges();

    expect(host().textContent).toContain('No se pudo conmutar el modelo.');
  });

  it('emits confirmed when the explicit confirm action is clicked', () => {
    let confirmed = false;
    component.confirmed.subscribe(() => (confirmed = true));

    const confirmButton = buttons().find(button =>
      (button.textContent ?? '').includes('Activar y conmutar'),
    );
    expect(confirmButton).toBeDefined();
    confirmButton!.click();

    expect(confirmed).toBe(true);
  });

  it('emits cancelled when the cancel action is clicked', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    const cancelButton = buttons().find(button => (button.textContent ?? '').includes('Cancelar'));
    expect(cancelButton).toBeDefined();
    cancelButton!.click();

    expect(cancelled).toBe(true);
  });

  it('disables both actions and shows progress while the switch is submitting', () => {
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    const actions = buttons().filter(button =>
      ['Cancelar', 'Activando...'].some(label => (button.textContent ?? '').includes(label)),
    );
    expect(actions.length).toBe(2);
    expect(actions.every(button => button.disabled)).toBe(true);
    expect(host().textContent).not.toContain('Activar y conmutar');
  });

  it('lets the modal be dismissed only while nothing is submitting', () => {
    expect(modal().dismissable()).toBe(true);

    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    expect(modal().dismissable()).toBe(false);
  });

  it('emits cancelled when the modal itself is closed', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    modal().closed.emit();

    expect(cancelled).toBe(true);
  });

  it('shows the provider and version of both models', () => {
    const text = host().textContent ?? '';

    expect(text).toContain('openai · gpt-4o-mini 2024-07-18');
    expect(text).toContain('anthropic · claude-sonnet');
    expect(text).toContain('2026-06');
  });

  function modal(): GenericDrawer {
    return fixture.debugElement.query(By.directive(GenericDrawer))
      .componentInstance as GenericDrawer;
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function buttons(): HTMLButtonElement[] {
    return Array.from(host().querySelectorAll('button'));
  }
});
