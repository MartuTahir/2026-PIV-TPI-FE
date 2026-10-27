import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import type { Activity, Section } from '../../data-access/roadmap/roadmap.models';
import { PrerequisitesStepComponent } from '../prerequisites-step/prerequisites-step.component';
import {
  NEW_NODE_ID,
  NodeCreationWizardComponent,
  type NodeWizardResult,
} from './node-creation-wizard.component';

const CHALLENGE = '11111111-1111-1111-1111-111111111111';

const POOL: ChallengePoolCatalog = {
  PRACTICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: CHALLENGE,
        type: 'PRACTICAL',
        title: 'Práctica de punteros',
        difficulty: 'MEDIUM',
        authorId: 'author-1',
      },
    ],
  },
  THEORETICAL: { status: 'ready', challenges: [] },
};

function node(id: string, name: string, isMandatory = true): Activity {
  return { id, name, type: 'theory', isMandatory, positionX: 0, positionY: 0 };
}

/** Unit 1 has an optional node in the middle; unit 2 comes later in the course. */
const COURSE: Section[] = [
  {
    id: 'u1',
    name: 'Unidad 1',
    xpThreshold: 0,
    order: 1,
    activities: [node('n1', 'Intro'), node('n2', 'Lectura extra', false), node('n3', 'Punteros')],
  },
  { id: 'u2', name: 'Unidad 2', xpThreshold: 0, order: 2, activities: [node('m1', 'Memoria')] },
];

describe('NodeCreationWizardComponent («Prerrequisitos» step)', () => {
  async function onPrerequisites(): Promise<ComponentFixture<NodeCreationWizardComponent>> {
    await TestBed.configureTestingModule({
      imports: [NodeCreationWizardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NodeCreationWizardComponent);
    fixture.componentRef.setInput('sections', COURSE);
    fixture.componentRef.setInput('challengePool', POOL);
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');
    component.name.set('Desafío final');
    component.challengeId.set(CHALLENGE);
    component.goToStep('prerequisites');
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<NodeCreationWizardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function step(
    fixture: ComponentFixture<NodeCreationWizardComponent>,
  ): PrerequisitesStepComponent {
    return fixture.debugElement.query(By.directive(PrerequisitesStepComponent))
      .componentInstance as PrerequisitesStepComponent;
  }

  function emitted(
    fixture: ComponentFixture<NodeCreationWizardComponent>,
  ): NodeWizardResult | undefined {
    let result: NodeWizardResult | undefined;
    fixture.componentInstance.completed.subscribe(r => (result = r));
    fixture.componentInstance.create();
    return result;
  }

  it('sits right before the review and is where the detail step leads', async () => {
    const fixture = await onPrerequisites();

    expect(fixture.componentInstance.steps().map(s => s.id)).toEqual([
      'kind',
      'section',
      'type',
      'detail',
      'prerequisites',
      'review',
    ]);
    expect(fixture.componentInstance.activeStepId()).toBe('prerequisites');
    expect(text(fixture)).toContain('¿Qué hay que completar antes de «Desafío final»?');
  });

  it('offers nodes of every unit from the shared policy and says why one is refused', async () => {
    const fixture = await onPrerequisites();
    const body = text(fixture);

    // A later unit is a candidate: display order never limits eligibility.
    expect(body).toContain('Memoria');
    expect(body).toContain('No se puede: es opcional y el alumno puede saltearlo');
    // The new node is placed in its unit, never selectable.
    expect(body).toContain('Es este mismo: no puede ser prerrequisito');
    const self = fixture.componentInstance
      .prerequisiteCanvas()
      ?.units[0].items.find(item => item.id === NEW_NODE_ID);
    expect(self?.self).toBe(true);
  });

  it('starts from the previous node of the unit and shows it as «Se desbloquea con»', async () => {
    const fixture = await onPrerequisites();

    expect(text(fixture)).toContain('Se desbloquea con');
    expect(fixture.componentInstance.prerequisiteSummary()).toBe('Punteros');

    fixture.componentInstance.goToStep('review');
    fixture.detectChanges();
    expect(text(fixture)).toContain('Se desbloquea con');
    expect(text(fixture)).toContain('Punteros');
    expect(emitted(fixture)?.rule).toEqual({ op: 'AND', operands: [{ elementId: 'n3' }] });
  });

  it('starts empty for a node placed first, and an untouched empty rule asks for nothing', async () => {
    const fixture = await onPrerequisites();
    fixture.componentInstance.position.set('__start');
    fixture.detectChanges();

    expect(fixture.componentInstance.prerequisiteSummary()).toBe('');
    expect(text(fixture)).toContain('Sin prerrequisitos: se abre al entrar.');
    expect(emitted(fixture)?.rule).toEqual({ op: 'AND', operands: [] });
  });

  it('builds AND / OR groups with a minimum XP through the batch and emits them nested', async () => {
    const fixture = await onPrerequisites();
    const prerequisites = step(fixture);

    prerequisites.onToggled({ id: 'm1', name: 'Memoria', selected: true });
    prerequisites.onToggled({ id: 'n1', name: 'Intro', selected: true });
    prerequisites.applyBatch('or');
    fixture.detectChanges();
    prerequisites.setXp(1, '50');
    fixture.detectChanges();

    expect(fixture.componentInstance.prerequisiteSummary()).toBe(
      // The minimum belongs to the OR group, so it reads inside its parentheses (b3ee16e36).
      'Punteros y (Memoria o Intro · ≥ 50 XP)',
    );
    expect(text(fixture)).toContain('2 elementos agregados a «Subgrupo 1».');
    expect(emitted(fixture)?.rule).toEqual({
      op: 'AND',
      operands: [
        { elementId: 'n3' },
        { op: 'OR', operands: [{ elementId: 'n1' }, { elementId: 'm1' }], minXp: 50 },
      ],
    });
  });

  it('refuses a batch with a node the policy rejects, all or nothing, with its reason', async () => {
    const fixture = await onPrerequisites();
    const prerequisites = step(fixture);
    const before = fixture.componentInstance.prerequisiteDraft();

    prerequisites.onToggled({ id: 'm1', name: 'Memoria', selected: true });
    prerequisites.onToggled({ id: 'n2', name: 'Lectura extra', selected: true });
    prerequisites.applyBatch('active');
    fixture.detectChanges();

    expect(fixture.componentInstance.prerequisiteDraft()).toBe(before);
    expect(text(fixture)).toContain('«Lectura extra»: es opcional y el alumno puede saltearlo');
  });

  it('blocks the review and the save while a minimum XP is invalid, and says why', async () => {
    const fixture = await onPrerequisites();
    const component = fixture.componentInstance;

    step(fixture).setXp(0, '-3');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Falta corregir la regla');
    expect(text(fixture)).toContain('Escribí un número entero de 0 o más, sin signo ni decimales.');
    component.goToStep('review');
    expect(component.activeStepId()).toBe('prerequisites');
    expect(emitted(fixture)).toBeUndefined();

    step(fixture).setXp(0, '');
    fixture.detectChanges();
    component.goToStep('review');
    expect(component.activeStepId()).toBe('review');
  });

  it('keeps what the teacher built when going back to the detail and forth', async () => {
    const fixture = await onPrerequisites();
    const component = fixture.componentInstance;
    step(fixture).removeLeaf('n3');
    fixture.detectChanges();

    component.goToStep('detail');
    fixture.detectChanges();
    component.goToStep('prerequisites');
    fixture.detectChanges();

    expect(component.prerequisiteSummary()).toBe('');
  });
});
