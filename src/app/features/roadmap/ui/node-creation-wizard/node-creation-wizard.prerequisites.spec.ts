import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { Section } from '../../data-access/roadmap/roadmap.models';
import { EntityEditorDialogComponent } from '../entity-editor-dialog/entity-editor-dialog.component';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
} from './node-creation-wizard.component';

const SECTIONS: Section[] = [
  {
    id: 'u1',
    name: 'First unit',
    xpThreshold: 0,
    order: 1,
    activities: [
      {
        id: 'n1',
        name: 'First node',
        type: 'theory',
        isMandatory: true,
        positionX: 0,
        positionY: 0,
      },
    ],
  },
  { id: 'u2', name: 'Second unit', xpThreshold: 0, order: 2, activities: [] },
];

async function create(prerequisiteId = '', prerequisiteKind: 'node' | 'section' = 'node') {
  await TestBed.configureTestingModule({
    imports: [NodeCreationWizardComponent],
    providers: [provideFakeI18n()],
  }).compileComponents();
  const fixture = TestBed.createComponent(NodeCreationWizardComponent);
  fixture.componentRef.setInput('sections', SECTIONS);
  fixture.componentRef.setInput('initialSectionId', 'u2');
  fixture.componentRef.setInput('initialKind', 'theory');
  fixture.componentRef.setInput('presentation', 'editor');
  fixture.componentRef.setInput('initialPrerequisiteId', prerequisiteId);
  fixture.componentRef.setInput('initialPrerequisiteKind', prerequisiteKind);
  fixture.detectChanges();
  return fixture;
}

function editor(fixture: Awaited<ReturnType<typeof create>>): EntityEditorDialogComponent {
  return fixture.debugElement.query(By.directive(EntityEditorDialogComponent))
    .componentInstance as EntityEditorDialogComponent;
}

describe('Node creation prerequisite preload', () => {
  it('passes a contextual node prerequisite to the shared editor', async () => {
    const fixture = await create('n1');
    expect(editor(fixture).initialRuleIds()).toEqual(['n1']);
    expect(editor(fixture).initialRule()?.operands).toContainEqual({ elementId: 'n1' });
  });

  it('passes a typed section prerequisite and preserves it when the editor returns no rule', async () => {
    const fixture = await create('u1', 'section');
    let completed: NodeWizardResult | undefined;
    fixture.componentInstance.completed.subscribe(result => (completed = result));
    expect(editor(fixture).initialRule()?.operands).toContainEqual({
      elementId: 'u1',
      elementType: 'SECTION',
    });
    editor(fixture).saveResult.emit({ title: 'Reading', description: '', nodeType: 'theory' });
    expect(completed?.rule?.operands).toContainEqual({
      elementId: 'u1',
      elementType: 'SECTION',
    });
  });

  it('preloads the previous node at the insertion point, or an empty rule at the start', async () => {
    const fixture = await create();
    fixture.componentInstance.sectionId.set('u1');
    fixture.detectChanges();
    expect(editor(fixture).initialRuleIds()).toEqual(['n1']);
    fixture.componentInstance.position.set('__start');
    fixture.detectChanges();
    expect(editor(fixture).initialRuleIds()).toEqual([]);
  });
});
