import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';
import type { RuleCandidate } from '../../domain/unlock-rules';
import {
  describeRule,
  type RulesChoice,
  type RulesKind,
  RulesWizardComponent,
} from './rules-wizard.component';

function candidate(id: string, extra: Partial<RuleCandidate> = {}): RuleCandidate {
  return { id, name: `Nodo ${id}`, detail: 'Unidad 1', blocked: false, ...extra };
}

const CANDIDATES = [candidate('a'), candidate('b'), candidate('c')];

describe('RulesWizardComponent (rules of a node or a unit)', () => {
  let fixture: ComponentFixture<RulesWizardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  function open(
    candidates: RuleCandidate[] = CANDIDATES,
    options: {
      kind?: RulesKind;
      subject?: string;
      selected?: string[];
      mode?: PrerequisiteMode;
    } = {},
  ): RulesWizardComponent {
    fixture = TestBed.createComponent(RulesWizardComponent);
    fixture.componentRef.setInput('kind', options.kind ?? 'node');
    fixture.componentRef.setInput('subject', options.subject ?? 'Nodo d');
    fixture.componentRef.setInput('candidates', candidates);
    fixture.componentRef.setInput('selected', options.selected ?? []);
    fixture.componentRef.setInput('mode', options.mode ?? 'AND');
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return root().textContent ?? '';
  }

  function emitted(component: RulesWizardComponent): RulesChoice[] {
    const results: RulesChoice[] = [];
    component.completed.subscribe(result => results.push(result));
    return results;
  }

  it('opens straight on the node, without asking which one, and lists the candidates', () => {
    open();
    const labels = Array.from(root().querySelectorAll('generic-checkbox')).map(
      box => box.textContent ?? '',
    );

    expect(text()).toContain('Reglas de «Nodo d»');
    expect(text()).toContain('¿Qué nodos de la unidad tiene que completar antes?');
    expect(root().querySelector('generic-select')).toBeNull();
    expect(labels.length).toBe(3);
  });

  it('says there is nothing before the first node of a unit, without steps', () => {
    open([]);

    expect(text()).toContain('Es el primer nodo de la unidad');
    expect(root().querySelector('generic-stepper')).toBeNull();
    expect(root().querySelector('generic-checkbox')).toBeNull();
  });

  it('speaks of units for a unit rule', () => {
    open([candidate('u1', { name: 'Unidad 1' })], { kind: 'unit', subject: 'Unidad 2' });

    expect(text()).toContain('Reglas de la unidad «Unidad 2»');
    expect(text()).toContain('¿Qué unidades tiene que completar antes?');
    expect(text()).toContain('Unidad abierta desde el inicio');
  });

  it('says the first unit is open from the start', () => {
    open([], { kind: 'unit', subject: 'Unidad 1' });

    expect(text()).toContain('Es la primera unidad');
  });

  it('starts from the saved rule', () => {
    const component = open(CANDIDATES, { selected: ['a', 'c'], mode: 'OR' });

    expect(component.selectedIds()).toEqual(['a', 'c']);
    expect(component.chosenMode()).toBe('OR');
  });

  it('keeps a candidate that would close a cycle disabled', () => {
    open([candidate('a', { blocked: true }), candidate('b')]);
    const boxes = Array.from(root().querySelectorAll<HTMLInputElement>('generic-checkbox input'));

    expect(boxes[0]?.disabled).toBe(true);
    expect(boxes[1]?.disabled).toBe(false);
  });

  it('goes through prerequisites, mode and review when two or more are ticked', () => {
    const component = open();
    const radio = (): Element | null => root().querySelector('generic-radio-group');

    expect(component.activeStep()).toBe('prerequisites');
    expect(text()).toContain('1. Prerrequisitos');
    expect(radio()).toBeNull();

    component.toggle('a', true);
    component.toggle('c', true);
    component.next();
    fixture.detectChanges();
    expect(component.activeStep()).toBe('mode');
    expect(radio()).not.toBeNull();
    expect(text()).toContain('Todos los marcados');
    expect(text()).toContain('Cualquiera de los marcados');

    component.next();
    fixture.detectChanges();
    expect(component.activeStep()).toBe('review');
    expect(text()).toContain('Revisá antes de guardar');
    expect(text()).toContain('Requiere: Nodo a, Nodo c (todos)');
  });

  it('skips the mode step with fewer than two prerequisites, both ways', () => {
    const component = open();

    component.toggle('a', true);
    fixture.detectChanges();
    expect(text()).toContain('2. Modo (no aplica)');

    component.next();
    expect(component.activeStep()).toBe('review');
    component.onStepClick(1);
    expect(component.activeStep()).toBe('review');
    component.back();
    expect(component.activeStep()).toBe('prerequisites');
  });

  it('saves the prerequisites in the order of the candidates with the chosen mode', () => {
    const component = open();
    const results = emitted(component);

    component.toggle('c', true);
    component.toggle('a', true);
    component.modeValue = 'OR';
    component.save();

    expect(results).toEqual([{ mode: 'OR', prerequisiteIds: ['a', 'c'] }]);
  });

  it('saves «todos» when there is a single prerequisite, whatever was chosen before', () => {
    const component = open();
    const results = emitted(component);

    component.toggle('a', true);
    component.toggle('c', true);
    component.modeValue = 'OR';
    component.toggle('c', false);
    component.save();

    expect(results[0]).toEqual({ mode: 'AND', prerequisiteIds: ['a'] });
  });

  it('summarizes the rule in words as it is being chosen', () => {
    const component = open();

    expect(text()).toContain('Abierto al entrar a la unidad');
    component.toggle('a', true);
    fixture.detectChanges();
    expect(text()).toContain('Requiere: Nodo a');
  });
});

describe('describeRule', () => {
  it('reads a node rule: open, one requirement, all of several or any of several', () => {
    expect(describeRule([], 'AND').key).toBe('rulesWizard.node.open');
    expect(describeRule(['A'], 'OR')).toEqual({
      key: 'rulesWizard.node.requiresOne',
      params: { name: 'A' },
    });
    expect(describeRule(['A', 'B'], 'AND')).toEqual({
      key: 'rulesWizard.node.requiresAll',
      params: { names: 'A, B' },
    });
    expect(describeRule(['A', 'B'], 'OR').key).toBe('rulesWizard.node.requiresAny');
  });

  it('reads a unit rule with its own texts', () => {
    expect(describeRule([], 'AND', 'unit').key).toBe('rulesWizard.unit.open');
    expect(describeRule(['Unidad 1'], 'AND', 'unit').key).toBe('rulesWizard.unit.requiresOne');
  });
});
