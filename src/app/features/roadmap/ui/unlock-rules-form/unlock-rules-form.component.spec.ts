import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { Activity, Connection, Section } from '../../data-access/roadmap/roadmap.models';
import { UnlockRulesFormComponent, type UnlockRulesChange } from './unlock-rules-form.component';

function node(id: string, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    name: `Nodo ${id}`,
    type: 'theory',
    isMandatory: true,
    allowedRetries: 0,
    positionX: 0,
    positionY: 0,
    ...extra,
  };
}

function section(id: string, activities: Activity[]): Section {
  return { id, name: `Unidad ${id}`, xpThreshold: 0, order: 1, activities };
}

function edge(from: string, to: string): Connection {
  return { id: `${from}->${to}`, nodeOriginId: from, nodeDestinationId: to };
}

// u1: n1 → n2 (already a prerequisite) · u2: n3, n4 · n2 → n3 makes n3 unusable for n2 (cycle).
const SECTIONS = [section('u1', [node('n1'), node('n2')]), section('u2', [node('n3'), node('n4')])];
const CONNECTIONS = [edge('n1', 'n2'), edge('n2', 'n3')];

describe('UnlockRulesFormComponent (HU-13, T-13.4)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n()] }));

  function create(
    nodeId: string,
    extra: Partial<Activity> = {},
  ): { fixture: ComponentFixture<UnlockRulesFormComponent>; emitted: UnlockRulesChange[] } {
    const fixture = TestBed.createComponent(UnlockRulesFormComponent);
    const emitted: UnlockRulesChange[] = [];
    fixture.componentInstance.saved.subscribe(change => emitted.push(change));
    fixture.componentRef.setInput('node', node(nodeId, extra));
    fixture.componentRef.setInput('sections', SECTIONS);
    fixture.componentRef.setInput('connections', CONNECTIONS);
    fixture.detectChanges();
    return { fixture, emitted };
  }

  function root(fixture: ComponentFixture<UnlockRulesFormComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function checkbox(
    fixture: ComponentFixture<UnlockRulesFormComponent>,
    name: string,
  ): HTMLInputElement {
    const label = [...root(fixture).querySelectorAll('label')].find(l =>
      l.textContent?.includes(name),
    );
    return label!.querySelector('input')!;
  }

  function tick(fixture: ComponentFixture<UnlockRulesFormComponent>, name: string): void {
    const input = checkbox(fixture, name);
    input.checked = !input.checked;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('starts from the saved rule: AND by default and the current prerequisites ticked', () => {
    const { fixture } = create('n2');
    const radios = root(fixture).querySelectorAll<HTMLInputElement>('input[type=radio]');

    expect(radios[0].checked).toBe(true); // Todas (AND)
    expect(checkbox(fixture, 'Nodo n1').checked).toBe(true);
    expect(checkbox(fixture, 'Nodo n4').checked).toBe(false);
  });

  it('lists the other nodes of the course, never the node itself', () => {
    const { fixture } = create('n2');
    const text = root(fixture).textContent ?? '';

    expect(text).toContain('Unidad u1');
    expect(text).toContain('Nodo n4');
    const labels = [...root(fixture).querySelectorAll('label')].map(l => l.textContent ?? '');
    expect(labels.some(l => l.includes('Nodo n2'))).toBe(false);
  });

  it('warns in text and disables a prerequisite that would close a cycle', () => {
    const { fixture } = create('n2');
    const n3 = checkbox(fixture, 'Nodo n3');

    expect(n3.disabled).toBe(true);
    expect(n3.closest('label')?.textContent).toContain('cerraría un ciclo');
  });

  it('emits OR over two prerequisites, in screen order', () => {
    const { fixture, emitted } = create('n4');
    root(fixture).querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    tick(fixture, 'Nodo n3');
    tick(fixture, 'Nodo n1');

    fixture.componentInstance.save();

    expect(emitted).toEqual([{ mode: 'OR', prerequisiteNodeIds: ['n1', 'n3'] }]);
  });

  it('does not save when nothing changed', () => {
    const { fixture, emitted } = create('n2');

    fixture.componentInstance.save();

    expect(fixture.componentInstance.canSave()).toBe(false);
    expect(emitted).toEqual([]);
  });

  it('warns when the first node of the roadmap gets a prerequisite', () => {
    const { fixture } = create('n1');
    tick(fixture, 'Nodo n4');

    expect(root(fixture).textContent).toContain('Es el primer nodo del roadmap');
  });

  it('explains that OR with a single prerequisite works like AND', () => {
    const { fixture } = create('n2');
    root(fixture).querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    fixture.detectChanges();

    expect(root(fixture).textContent).toContain('funcionan igual');
  });

  it('says the node is open to everyone when it has no prerequisites', () => {
    const { fixture } = create('n4');

    expect(root(fixture).textContent).toContain('Sin prerrequisitos');
  });

  it('shows the server error as an alert', () => {
    const { fixture } = create('n2');
    fixture.componentRef.setInput('error', 'Cerraría un ciclo en el grafo.');
    fixture.detectChanges();

    const alert = root(fixture).querySelector('[role=alert]');
    expect(alert?.textContent).toContain('Cerraría un ciclo en el grafo.');
  });

  it('discards the draft, and resets it when another node is selected', () => {
    const { fixture } = create('n2');
    tick(fixture, 'Nodo n4');
    fixture.componentInstance.discard();
    expect(fixture.componentInstance.selectedIds()).toEqual(['n1']);

    tick(fixture, 'Nodo n4');
    fixture.componentRef.setInput('node', node('n4', { prerequisiteMode: 'OR' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedIds()).toEqual([]);
    expect(fixture.componentInstance.mode()).toBe('OR');
  });
});
