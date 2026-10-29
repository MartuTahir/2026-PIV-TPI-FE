import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../data-access/roadmap/roadmap.models';
import { EntityEditorDialogComponent } from '../entity-editor-dialog/entity-editor-dialog.component';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
} from './node-creation-wizard.component';

const SECTIONS: Section[] = [
  {
    id: 'unit',
    name: 'Unit',
    xpThreshold: 0,
    order: 1,
    activities: [
      { id: 'first', name: 'First', type: 'theory', isMandatory: true, positionX: 0, positionY: 0 },
      {
        id: 'second',
        name: 'Second',
        type: 'theory',
        isMandatory: true,
        positionX: 0,
        positionY: 0,
      },
    ],
  },
];

async function create(kind = 'theory') {
  await TestBed.configureTestingModule({
    imports: [NodeCreationWizardComponent],
    providers: [provideFakeI18n()],
  }).compileComponents();
  const fixture = TestBed.createComponent(NodeCreationWizardComponent);
  fixture.componentRef.setInput('sections', SECTIONS);
  fixture.componentRef.setInput('initialSectionId', 'unit');
  fixture.componentRef.setInput('initialKind', kind);
  fixture.componentRef.setInput('presentation', 'editor');
  fixture.detectChanges();
  return fixture;
}

function editor(fixture: Awaited<ReturnType<typeof create>>): EntityEditorDialogComponent {
  return fixture.debugElement.query(By.directive(EntityEditorDialogComponent))
    .componentInstance as EntityEditorDialogComponent;
}

describe('NodeCreationWizardComponent shared editor', () => {
  it('opens the selected node type in the shared drawer with the destination preselected', async () => {
    const fixture = await create('practical-challenge');
    expect(fixture.componentInstance.sectionId()).toBe('unit');
    expect(editor(fixture).presentation()).toBe('drawer');
    expect(editor(fixture).initialNodeType()).toBe('practical-challenge');
    expect(editor(fixture).isNew()).toBe(true);
  });

  it('passes the selected section materials and challenge pool to the editor', async () => {
    const fixture = await create();
    const materials = {
      status: 'ready' as const,
      materials: [{ contentId: 'm1', title: 'Material' }],
    };
    const pool = {
      PRACTICAL: { status: 'empty' as const, challenges: [] },
      THEORETICAL: { status: 'empty' as const, challenges: [] },
    };
    fixture.componentRef.setInput('materialsOf', (id: string) =>
      id === 'unit' ? materials : { status: 'unmatched', materials: [] },
    );
    fixture.componentRef.setInput('challengePool', pool);
    fixture.detectChanges();
    expect(editor(fixture).materials()).toEqual(materials);
    expect(editor(fixture).challengePool()).toEqual(pool);
  });

  it('adapts the editor result and preserves the chosen insertion position', async () => {
    const fixture = await create('practical-challenge');
    let completed: NodeWizardResult | undefined;
    fixture.componentInstance.completed.subscribe(result => (completed = result));
    fixture.componentInstance.position.set('first');
    const rule = { op: 'OR' as const, operands: [{ elementId: 'first' }] };
    editor(fixture).saveResult.emit({
      title: '  Practice  ',
      description: 'Description',
      nodeType: 'practical-challenge',
      challengeId: 'challenge',
      difficulty: 'ADVANCED',
      rule,
    });
    expect(completed?.sectionId).toBe('unit');
    expect(completed?.position).toBe('first');
    expect(completed?.rule).toEqual(rule);
    expect(completed?.node).toMatchObject({
      name: 'Practice',
      type: 'practical-challenge',
      challengeId: 'challenge',
      difficulty: 'ADVANCED',
    });
  });

  it('does not emit a result on cancellation or while saving', async () => {
    const fixture = await create();
    const completed = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.completed.subscribe(completed);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    editor(fixture).cancelled.emit();
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    editor(fixture).saveResult.emit({ title: 'Reading', description: '', nodeType: 'theory' });
    expect(cancelled).toHaveBeenCalledOnce();
    expect(completed).not.toHaveBeenCalled();
  });

  it('creates a subsection through its dedicated output', async () => {
    const fixture = await create('subsection');
    const completed = vi.fn();
    const subsection = vi.fn();
    fixture.componentInstance.completed.subscribe(completed);
    fixture.componentInstance.subsectionCompleted.subscribe(subsection);
    fixture.componentInstance.newSectionName.set('  New zone  ');
    fixture.componentInstance.createSection();
    expect(subsection).toHaveBeenCalledWith({ parentId: 'unit', name: 'New zone' });
    expect(completed).not.toHaveBeenCalled();
  });

  it('shows challenge created notice when restored draft has challengeCreatedNotice flag', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeType.set('theoretical-challenge');
    fixture.componentRef.setInput('initialDraft', {
      sectionId: 'u1',
      nodeType: 'theoretical-challenge',
      position: '',
      name: 'Desafío Nuevo',
      description: '',
      contentId: '',
      challengeId: 'new-challenge',
      challengeCreatedNotice: true,
      difficulty: 'MEDIUM',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: false,
      available: false,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    } satisfies NodeWizardDraft);
    fixture.detectChanges();

    expect(component.challengeCreatedNotice()).toBe(true);
    expect(text(fixture)).toContain('Desafío creado correctamente');
    expect(component.poolNotice()).toContain('Desafío creado correctamente');

    component.onChallengeSelect('another-challenge');
    expect(component.challengeCreatedNotice()).toBe(false);
  });
});
