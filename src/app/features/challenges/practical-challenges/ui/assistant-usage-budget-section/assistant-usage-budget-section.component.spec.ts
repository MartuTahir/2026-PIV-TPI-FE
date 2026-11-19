import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AssistantUsageBudget,
  AssistantUsageBudgetRequest,
} from '../../data-access/assistant-usage-budget.models';

import { AssistantUsageBudgetSectionComponent } from './assistant-usage-budget-section.component';

interface SectionInternals {
  changeMode(key: string, mode: string): void;
  changeValue(key: string, value: string): void;
  messageFor(key: string): string;
  submit(event: Event): void;
}

const STORED: AssistantUsageBudget = {
  challengeId: 'c-1',
  maxTurns: 5,
  maxSteps: null,
  updatedAt: null,
};

describe('AssistantUsageBudgetSectionComponent', () => {
  function create(inputs: Record<string, unknown> = {}): {
    component: AssistantUsageBudgetSectionComponent;
    emitted: AssistantUsageBudgetRequest[];
    section: SectionInternals;
  } {
    TestBed.configureTestingModule({
      providers: [{ provide: I18nPort, useValue: { t: (key: string) => key, lang: () => 'es' } }],
    });
    const fixture = TestBed.createComponent(AssistantUsageBudgetSectionComponent);
    fixture.componentRef.setInput('budget', STORED);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    const emitted: AssistantUsageBudgetRequest[] = [];
    fixture.componentInstance.saveBudget.subscribe(value => emitted.push(value));
    return {
      component: fixture.componentInstance,
      emitted,
      section: fixture.componentInstance as unknown as SectionInternals,
    };
  }

  it('cannot save until something changes', () => {
    expect(create().component.canSave()).toBe(false);
  });

  it('reports an edit as dirty', () => {
    const { component, section } = create();
    expect(component.dirty()).toBe(false);
    section.changeValue('maxTurns', '8');
    expect(component.dirty()).toBe(true);
  });

  it('saves a custom number and null for unlimited', () => {
    const { component, emitted, section } = create();
    section.changeValue('maxTurns', '8');
    section.changeMode('maxSteps', 'custom');
    section.changeValue('maxSteps', '500');
    expect(component.canSave()).toBe(true);
    section.submit(new Event('submit'));
    expect(emitted).toEqual([{ maxTurns: 8, maxSteps: 500 }]);
  });

  it('saves unlimited as null', () => {
    const { component, emitted, section } = create();
    section.changeMode('maxTurns', 'unlimited');
    expect(component.canSave()).toBe(true);
    section.submit(new Event('submit'));
    expect(emitted).toEqual([{ maxTurns: null, maxSteps: null }]);
  });

  it('blocks the save and names the problem of an invalid value', () => {
    const { component, emitted, section } = create();
    section.changeValue('maxTurns', '0');
    expect(section.messageFor('maxTurns')).toBe('assistantUsageBudget.errors.tooSmall');
    section.changeValue('maxTurns', '201');
    expect(section.messageFor('maxTurns')).toBe('assistantUsageBudget.errors.tooLargeTurns');
    section.changeMode('maxSteps', 'custom');
    expect(section.messageFor('maxSteps')).toBe('assistantUsageBudget.errors.required');
    section.changeValue('maxSteps', '5001');
    expect(section.messageFor('maxSteps')).toBe('assistantUsageBudget.errors.tooLargeSteps');
    expect(component.canSave()).toBe(false);
    section.submit(new Event('submit'));
    expect(emitted).toEqual([]);
  });

  it('does not save or edit without write permission', () => {
    const { component, emitted, section } = create({ readOnly: true });
    section.changeMode('maxTurns', 'unlimited');
    section.changeValue('maxTurns', '9');
    expect(component.dirty()).toBe(false);
    expect(component.canSave()).toBe(false);
    section.submit(new Event('submit'));
    expect(emitted).toEqual([]);
  });
});

describe('AssistantUsageBudgetSectionComponent states', () => {
  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(AssistantUsageBudgetSectionComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders both dimensions with the explanation and the stored custom value', () => {
    const host = render({ budget: STORED });

    expect(host.querySelector('[data-testid="usage-budget-maxTurns"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="usage-budget-maxSteps"]')).not.toBeNull();
    expect(host.querySelectorAll('generic-segmented').length).toBe(2);
    expect(host.querySelectorAll('generic-input').length).toBe(1);
    expect(host.querySelector('.scope-note')?.textContent).toContain('Ask');
    expect(host.querySelector('button[type="submit"]')).not.toBeNull();
  });

  it('warns that unlimited turns is not unlimited cost', () => {
    const host = render({ budget: { ...STORED, maxTurns: null } });

    expect(host.querySelector('.cost-note')?.textContent).toContain('costo ilimitado');
  });

  it('hides the save button and says so when the viewer cannot write', () => {
    const host = render({ budget: STORED, readOnly: true });

    expect(host.querySelector('.read-only-note')).not.toBeNull();
    expect(host.querySelector('button[type="submit"]')).toBeNull();
  });

  it('explains a 403 without offering a retry', () => {
    const host = render({ loadFailed: true, loadStatus: 403 });

    expect(host.querySelector('.load-forbidden')?.textContent).toContain(
      'No tenés permiso para ver el presupuesto',
    );
    expect(host.querySelector('button')).toBeNull();
    expect(host.querySelector('form')).toBeNull();
  });

  it('explains a 404 without offering a retry', () => {
    const host = render({ loadFailed: true, loadStatus: 404 });

    expect(host.querySelector('.load-not-found')).not.toBeNull();
    expect(host.querySelector('button')).toBeNull();
  });

  it('offers a retry for any other failure', () => {
    const host = render({ loadFailed: true, loadStatus: 503 });

    expect(host.querySelector('.load-error button')?.textContent).toContain('Reintentar');
  });
});
