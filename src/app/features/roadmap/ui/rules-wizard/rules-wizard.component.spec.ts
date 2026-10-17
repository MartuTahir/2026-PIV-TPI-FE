import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { PrerequisiteMode, RuleGroup } from '../../data-access/roadmap/roadmap.models';
import type { RuleCandidate } from '../../domain/unlock-rules';
import {
  describeRule,
  describeRuleTree,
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
      rule?: RuleGroup;
    } = {},
  ): RulesWizardComponent {
    fixture = TestBed.createComponent(RulesWizardComponent);
    fixture.componentRef.setInput('kind', options.kind ?? 'node');
    fixture.componentRef.setInput('subject', options.subject ?? 'Nodo d');
    fixture.componentRef.setInput('candidates', candidates);
    fixture.componentRef.setInput('selected', options.selected ?? []);
    fixture.componentRef.setInput('mode', options.mode ?? 'AND');
    fixture.componentRef.setInput('rule', options.rule);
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

  describe('groups of the rule (HU-59, A y (B o C))', () => {
    /** Native button of the wizard by its visible text. */
    function button(label: string): HTMLButtonElement {
      const found = Array.from(root().querySelectorAll<HTMLButtonElement>('button')).find(item =>
        (item.textContent ?? '').includes(label),
      );
      if (!found) throw new Error(`No button "${label}"`);
      return found;
    }

    function click(label: string): void {
      button(label).click();
      fixture.detectChanges();
    }

    /** Builds A y (B o C) the way the teacher does: tick A, add a group, tick B and C in it. */
    function buildCombined(component: RulesWizardComponent): void {
      component.toggle('a', true);
      component.addGroup();
      component.toggleInGroup(1, 'b', true);
      component.toggleInGroup(1, 'c', true);
      component.setGroupMode(1, 'OR');
      fixture.detectChanges();
    }

    it('builds A y (B o C) without typing anything and saves it as a tree', () => {
      const component = open();
      const results = emitted(component);

      buildCombined(component);
      expect(text()).toContain('Requiere: Nodo a y (Nodo b o Nodo c)');
      component.next();
      fixture.detectChanges();
      expect(component.activeStep()).toBe('mode');
      component.next();
      fixture.detectChanges();
      expect(component.activeStep()).toBe('review');
      expect(text()).toContain('Requiere: Nodo a y (Nodo b o Nodo c)');
      component.save();

      expect(results).toEqual([
        {
          mode: 'AND',
          prerequisiteIds: ['a', 'b', 'c'],
          rule: {
            op: 'AND',
            operands: [
              { elementId: 'a' },
              { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }] },
            ],
          },
        },
      ]);
    });

    it('works with the buttons and checkboxes of the page, one tab stop each', () => {
      const component = open();

      click('Agregar grupo');
      const group = root().querySelector('section.group');
      const title = group?.querySelector('h4');
      const boxes = group?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');

      expect(component.groupDrafts().length).toBe(1);
      // Named by its title, with its own labelled set of checkboxes.
      expect(group?.getAttribute('aria-labelledby')).toBe(title?.id);
      expect(title?.textContent).toContain('Grupo 1');
      expect(group?.querySelector('legend')?.textContent).toContain('Nodos del grupo 1');
      expect(boxes?.length).toBe(3);
      // Nothing is a div with a click handler: the two group actions are native buttons.
      expect(button('Agregar grupo').tagName).toBe('BUTTON');
      expect(button('Quitar grupo 1').tagName).toBe('BUTTON');
      // The title is only a focus target, never a tab stop.
      expect(title?.getAttribute('tabindex')).toBe('-1');
      boxes?.[1].click();
      fixture.detectChanges();
      expect(component.groupDrafts()[0].ids).toEqual(['b']);
    });

    it('moves the focus to the new group and announces it', async () => {
      const component = open();

      click('Agregar grupo');
      await fixture.whenStable();

      expect(document.activeElement?.id).toBe('rule-group-title-1');
      expect(text()).toContain('Grupo 1 agregado. Marcá sus nodos.');
      expect(component.groupDrafts().length).toBe(1);
    });

    it('removes a group, announces it and gives the focus back to «Agregar grupo»', async () => {
      const component = open();
      buildCombined(component);

      click('Quitar grupo 1');
      await fixture.whenStable();

      expect(component.groupDrafts()).toEqual([]);
      expect(root().querySelector('section.group')).toBeNull();
      expect(text()).toContain('Grupo 1 quitado.');
      expect(text()).toContain('Requiere: Nodo a');
      expect(document.activeElement).toBe(button('Agregar grupo'));
    });

    it('numbers the groups again after removing the first one', () => {
      const component = open();
      component.addGroup();
      component.addGroup();
      fixture.detectChanges();

      component.removeGroup(1);
      fixture.detectChanges();

      expect(component.groupDrafts().map(group => group.id)).toEqual([2]);
      expect(root().querySelector('section.group h4')?.textContent).toContain('Grupo 1');
    });

    it('asks «todos / cualquiera» for the rule and for each group with two or more nodes', () => {
      const component = open();
      buildCombined(component);
      component.next();
      fixture.detectChanges();

      const radios = Array.from(root().querySelectorAll('generic-radio-group'));

      expect(radios.length).toBe(2);
      expect(text()).toContain('¿Cómo se combinan los nodos marcados y los grupos?');
      expect(text()).toContain('¿Cómo se combinan los nodos del grupo 1?');
      component.setGroupMode(1, 'AND');
      component.modeValue = 'OR';
      fixture.detectChanges();
      expect(text()).toContain('Requiere: Nodo a o (Nodo b y Nodo c)');
    });

    it('does not ask «todos / cualquiera» of a group with a single node', () => {
      const component = open();
      component.toggle('a', true);
      component.addGroup();
      component.toggleInGroup(1, 'b', true);
      component.next();
      fixture.detectChanges();

      expect(component.activeStep()).toBe('mode');
      expect(root().querySelectorAll('generic-radio-group').length).toBe(1);
    });

    it('does not go on with an empty group: says which one and focuses it', async () => {
      const component = open();
      const results = emitted(component);
      component.toggle('a', true);
      component.addGroup();
      component.addGroup();
      component.toggleInGroup(2, 'b', true);
      fixture.detectChanges();

      click('Siguiente');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.activeStep()).toBe('prerequisites');
      expect(text()).toContain('El grupo 1 está vacío: marcá al menos un nodo o quitalo.');
      expect(text()).not.toContain('El grupo 2 está vacío');
      expect(document.activeElement?.id).toBe('rule-group-title-1');
      component.onStepClick(2);
      component.save();
      expect(component.activeStep()).toBe('prerequisites');
      expect(results).toEqual([]);
    });

    it('lets the teacher fix it by ticking a node or removing the group', () => {
      const component = open();
      const results = emitted(component);
      component.toggle('a', true);
      component.addGroup();
      component.next();
      fixture.detectChanges();
      expect(text()).toContain('El grupo 1 está vacío');

      component.removeGroup(1);
      fixture.detectChanges();
      expect(text()).not.toContain('El grupo 1 está vacío');
      component.save();

      expect(results).toEqual([{ mode: 'AND', prerequisiteIds: ['a'] }]);
    });

    it('saves a rule without groups in the flat shape, as always', () => {
      const component = open();
      const results = emitted(component);

      component.toggle('a', true);
      component.toggle('b', true);
      component.modeValue = 'OR';
      component.save();

      expect(results).toEqual([{ mode: 'OR', prerequisiteIds: ['a', 'b'] }]);
    });

    it('starts from a saved rule with groups', () => {
      const rule: RuleGroup = {
        op: 'AND',
        operands: [
          { elementId: 'a' },
          { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }] },
        ],
      };
      const component = open(CANDIDATES, { rule, selected: ['a', 'b', 'c'], mode: 'AND' });

      expect(component.selectedIds()).toEqual(['a']);
      expect(component.groupDrafts()).toEqual([{ id: 1, op: 'OR', ids: ['b', 'c'] }]);
      expect(text()).toContain('Grupo 1');
      expect(text()).toContain('Requiere: Nodo a y (Nodo b o Nodo c)');
      const results = emitted(component);
      component.save();
      expect(results[0].rule).toEqual(rule);
    });

    it('shows a saved rule with more levels but never rewrites it', () => {
      const deep: RuleGroup = {
        op: 'AND',
        operands: [
          {
            op: 'OR',
            operands: [{ elementId: 'a' }, { op: 'AND', operands: [{ elementId: 'b' }] }],
          },
        ],
      };
      const component = open(CANDIDATES, { rule: deep });
      const results = emitted(component);

      expect(text()).toContain('Esta regla tiene más niveles de grupos');
      expect(root().querySelector('generic-stepper')).toBeNull();
      expect(root().querySelector('generic-checkbox')).toBeNull();
      component.save();
      expect(results).toEqual([]);
    });

    it('keeps the course order inside the root and inside the groups', () => {
      const component = open();
      const results = emitted(component);

      component.toggle('c', true);
      component.toggle('a', true);
      component.addGroup();
      component.toggleInGroup(1, 'c', true);
      component.toggleInGroup(1, 'b', true);
      component.save();

      expect(results[0].rule?.operands).toEqual([
        { elementId: 'a' },
        { elementId: 'c' },
        { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }] },
      ]);
    });

    it('offers no groups for a unit rule, nor with fewer than two candidates', () => {
      open(CANDIDATES, { kind: 'unit', subject: 'Unidad 3' });
      expect(text()).not.toContain('Agregar grupo');

      open([candidate('a')]);
      expect(text()).not.toContain('Agregar grupo');
    });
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

describe('describeRuleTree', () => {
  it('reads a rule with groups with the translated joiners', () => {
    const translate = (key: string, params?: Record<string, string | number>): string =>
      key === 'rulesWizard.node.requiresTree'
        ? `Requires: ${params?.['rule']}`
        : key.endsWith('and')
          ? 'and'
          : 'or';
    const rule: RuleGroup = {
      op: 'AND',
      operands: [
        { elementId: 'a' },
        { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }] },
      ],
    };

    expect(describeRuleTree(rule, id => id.toUpperCase(), translate)).toBe(
      'Requires: A and (B or C)',
    );
  });
});
