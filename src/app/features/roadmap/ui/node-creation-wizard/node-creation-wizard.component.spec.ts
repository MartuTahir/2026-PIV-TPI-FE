import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../data-access/roadmap/roadmap.models';
import type { NodeWizardDraft } from '../../data-access/node-draft/node-draft.storage';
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

  it('hands the created-challenge notice of a restored draft to the shared editor', async () => {
    const fixture = await create('practical-challenge');
    fixture.componentRef.setInput('initialDraft', {
      sectionId: 'unit',
      nodeType: 'practical-challenge',
      position: '',
      name: 'Desafío Nuevo',
      description: '',
      contentId: '',
      challengeId: 'new-challenge',
      challengeCreatedNotice: true,
      difficulty: 'MEDIUM',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: null,
      available: false,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    } satisfies NodeWizardDraft);
    fixture.detectChanges();
    expect(editor(fixture).initialChallengeCreatedNotice()).toBe(true);
  });

  it('leaves a new node inheriting the challenge AI setting when the switch was not touched', async () => {
    const fixture = await create('practical-challenge');
    // `null`, never `false`: a false would be an own override that pins the node off for good.
    expect(fixture.componentInstance.usesAi()).toBeNull();
    expect(editor(fixture).initialUsesAi()).toBeNull();
    expect(editor(fixture).aiOrigin()).toBe('inherit');

    let completed: NodeWizardResult | undefined;
    fixture.componentInstance.completed.subscribe(result => (completed = result));
    editor(fixture).saveResult.emit({
      title: 'Practice',
      description: '',
      nodeType: 'practical-challenge',
      challengeId: 'challenge',
    });
    expect(completed?.node.usesAi).toBeNull();
  });

  it('keeps an explicit AI off when the teacher turned the switch off', async () => {
    const fixture = await create('practical-challenge');
    let completed: NodeWizardResult | undefined;
    fixture.componentInstance.completed.subscribe(result => (completed = result));
    editor(fixture).saveResult.emit({
      title: 'Practice',
      description: '',
      nodeType: 'practical-challenge',
      challengeId: 'challenge',
      usesAi: false,
    });
    expect(completed?.node.usesAi).toBe(false);
  });

  it('keeps the inheritance when the teacher leaves to author the challenge', async () => {
    const fixture = await create('practical-challenge');
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.detectChanges();
    const drafts: NodeWizardDraft[] = [];
    fixture.componentInstance.createChallenge.subscribe(draft => drafts.push(draft));

    editor(fixture).createChallenge.emit({
      title: 'Practice',
      description: '',
      nodeType: 'practical-challenge',
      challengeId: '',
    });
    expect(drafts[0]?.usesAi).toBeNull();

    editor(fixture).createChallenge.emit({
      title: 'Practice',
      description: '',
      nodeType: 'practical-challenge',
      challengeId: '',
      usesAi: false,
    });
    expect(drafts[1]?.usesAi).toBe(false);
  });
});

describe('NodeCreationWizardComponent discard confirmation (audit 2026-10-27, theme 05)', () => {
  async function createStepped(draft?: NodeWizardDraft) {
    await TestBed.configureTestingModule({
      imports: [NodeCreationWizardComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NodeCreationWizardComponent);
    fixture.componentRef.setInput('sections', SECTIONS);
    fixture.componentRef.setInput('initialSectionId', 'unit');
    if (draft) fixture.componentRef.setInput('initialDraft', draft);
    fixture.detectChanges();
    // The baseline waits for the first render, when the defaults have settled.
    await fixture.whenStable();
    return fixture;
  }

  it('closes at once when nothing was chosen or typed', async () => {
    const fixture = await createStepped();
    const component = fixture.componentInstance;
    const cancelled = vi.fn();
    component.cancelled.subscribe(cancelled);

    component.requestCancel();

    expect(component.discardConfirmationOpen()).toBe(false);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('asks before closing with something typed, and keeps it when the teacher stays', async () => {
    const fixture = await createStepped();
    const component = fixture.componentInstance;
    const cancelled = vi.fn();
    component.cancelled.subscribe(cancelled);
    component.name.set('Lectura de bucles');

    component.requestCancel();
    fixture.detectChanges();

    expect(component.discardConfirmationOpen()).toBe(true);
    expect(cancelled).not.toHaveBeenCalled();
    component.discardConfirmationOpen.set(false);
    expect(component.name()).toBe('Lectura de bucles');

    component.requestCancel();
    component.confirmDiscard();
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('asks before dropping a restored draft: it is work of the teacher', async () => {
    const fixture = await createStepped({
      sectionId: 'unit',
      nodeType: 'theory',
      position: '',
      name: 'Lectura guardada',
      description: '',
      contentId: '',
      challengeId: '',
      difficulty: 'MEDIUM',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: false,
      available: true,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    });
    const component = fixture.componentInstance;
    const cancelled = vi.fn();
    component.cancelled.subscribe(cancelled);

    component.requestCancel();

    expect(component.discardConfirmationOpen()).toBe(true);
    expect(cancelled).not.toHaveBeenCalled();
  });
});
