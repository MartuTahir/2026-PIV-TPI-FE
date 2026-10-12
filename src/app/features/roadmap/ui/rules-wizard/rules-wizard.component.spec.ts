import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { RulesWizardComponent, type RulesWizardResult } from './rules-wizard.component';
import type { Connection, Section } from '../../data-access/roadmap/roadmap.models';

function section(id: string, name: string, activities: string[]): Section {
  return {
    id,
    name,
    xpThreshold: 0,
    order: 1,
    activities: activities.map(a => ({
      id: a,
      name: `Nodo ${a}`,
      type: 'theory',
      isMandatory: true,
      allowedRetries: 1,
      positionX: 0,
      positionY: 0,
    })),
  };
}

const UNITS: Section[] = [
  section('u1', 'Unidad 1', ['n1', 'n2']),
  section('u2', 'Unidad 2', ['n3', 'n4']),
];

function edge(origin: string, destination: string): Connection {
  return { id: `${origin}-${destination}`, nodeOriginId: origin, nodeDestinationId: destination };
}

describe('RulesWizardComponent (unlock rules assistant in steps)', () => {
  async function create(
    connections: Connection[] = [],
    initialNodeId = '',
  ): Promise<ComponentFixture<RulesWizardComponent>> {
    await TestBed.configureTestingModule({
      imports: [RulesWizardComponent],
      providers: [provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(RulesWizardComponent);
    fixture.componentRef.setInput('sections', UNITS);
    fixture.componentRef.setInput('connections', connections);
    fixture.componentRef.setInput('initialNodeId', initialNodeId);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<RulesWizardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('starts on the node step with the four steps visible', async () => {
    const fixture = await create();

    expect(text(fixture)).toContain('1. Nodo');
    expect(text(fixture)).toContain('2. Modo');
    expect(text(fixture)).toContain('3. Prerrequisitos');
    expect(text(fixture)).toContain('4. Revisión');
  });

  it('does not advance without a node', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    component.goToStep('prerequisites');
    expect(component.activeStepId()).toBe('node');
  });

  it('preselects the node and its saved prerequisites', async () => {
    const fixture = await create([edge('n1', 'n2')], 'n2');
    const component = fixture.componentInstance;

    expect(component.nodeId()).toBe('n2');
    expect(component.selectedIds()).toEqual(['n1']);
  });

  it('disables the candidates that would close a cycle', async () => {
    const fixture = await create([edge('n2', 'n3')], 'n2');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Nodo n3');
    const component = fixture.componentInstance;
    component.goToStep('prerequisites');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Cierra un ciclo');
  });

  it('warns when the first unit would depend on another unit', async () => {
    const fixture = await create([], 'n2');
    const component = fixture.componentInstance;
    component.goToStep('prerequisites');
    component.toggle('n3', true);
    fixture.detectChanges();

    expect(text(fixture)).toContain('Depende de otra unidad');
  });

  it('emits the effective rule in screen order', async () => {
    const fixture = await create([edge('n1', 'n2')], 'n2');
    const component = fixture.componentInstance;
    let result: RulesWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.modeValue = 'OR';
    component.toggle('n3', true);
    component.toggle('n4', true);
    component.save();

    expect(result).toEqual({ nodeId: 'n2', mode: 'OR', prerequisiteNodeIds: ['n1', 'n3', 'n4'] });
  });

  it('keeps the saved OR mode when opening and saving untouched', async () => {
    const units: Section[] = [
      {
        id: 'u1',
        name: 'Unidad 1',
        xpThreshold: 0,
        order: 1,
        activities: [
          {
            id: 'n1',
            name: 'Nodo n1',
            type: 'theory',
            isMandatory: true,
            allowedRetries: 1,
            positionX: 0,
            positionY: 0,
          },
          {
            id: 'n2',
            name: 'Nodo n2',
            type: 'theory',
            isMandatory: true,
            allowedRetries: 1,
            positionX: 0,
            positionY: 0,
            prerequisiteMode: 'OR',
          },
        ],
      },
    ];
    await TestBed.configureTestingModule({
      imports: [RulesWizardComponent],
      providers: [provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(RulesWizardComponent);
    fixture.componentRef.setInput('sections', units);
    fixture.componentRef.setInput('connections', [edge('n1', 'n2')]);
    fixture.componentRef.setInput('initialNodeId', 'n2');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.mode()).toBe('OR');
    let result: RulesWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });
    component.save();

    expect(result).toEqual({ nodeId: 'n2', mode: 'OR', prerequisiteNodeIds: ['n1'] });
  });

  it('reloads mode and prerequisites when switching node, filtering itself on save', async () => {
    const fixture = await create([edge('n1', 'n2')], 'n2');
    const component = fixture.componentInstance;
    expect(component.selectedIds()).toEqual(['n1']);

    component.nodeIdValue = 'n1';
    expect(component.selectedIds()).toEqual([]);

    // Stale selection simulating a node that requires itself: save drops it.
    component.toggle('n1', true);
    let result: RulesWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });
    component.save();

    expect(result).toEqual({ nodeId: 'n1', mode: 'AND', prerequisiteNodeIds: [] });
  });
});
