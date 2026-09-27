import { describe, expect, it } from 'vitest';
import { editedNodeFromEditor, newNodeFromEditor } from './editor-mappers';
import type { Activity } from '../../data-access/roadmap/roadmap.models';
import type { EditorResult } from './entity-editor-dialog.component';

function result(overrides: Partial<EditorResult> = {}): EditorResult {
  return { title: 'Título', description: '', ...overrides };
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'n-1',
    name: 'Nodo',
    type: 'theory',
    isMandatory: true,
    allowedRetries: 0,
    positionX: 0,
    positionY: 0,
    ...overrides,
  };
}

describe('newNodeFromEditor', () => {
  it('reads isMandatory from the dialog for a content node', () => {
    const dto = newNodeFromEditor(result({ nodeType: 'theory', isMandatory: false }));
    expect(dto.isMandatory).toBe(false);
  });

  it('defaults a content node to mandatory when the dialog does not say (checkbox starts checked)', () => {
    const dto = newNodeFromEditor(result({ nodeType: 'theory', isMandatory: undefined }));
    expect(dto.isMandatory).toBe(true);
  });

  it('ignores the dialog value for non-content nodes: always mandatory (HU-11 does not apply)', () => {
    const dto = newNodeFromEditor(result({ nodeType: 'practical-challenge', isMandatory: false }));
    expect(dto.isMandatory).toBe(true);
  });
});

describe('editedNodeFromEditor', () => {
  it('updates isMandatory from the dialog for a content node', () => {
    const current = activity({ type: 'theory', isMandatory: true });
    const dto = editedNodeFromEditor(result({ nodeType: 'theory', isMandatory: false }), current);
    expect(dto.isMandatory).toBe(false);
  });

  it('keeps the current value for a content node when the dialog does not say', () => {
    const current = activity({ type: 'theory', isMandatory: false });
    const dto = editedNodeFromEditor(
      result({ nodeType: 'theory', isMandatory: undefined }),
      current,
    );
    expect(dto.isMandatory).toBe(false);
  });

  it('keeps the current value for a non-content node regardless of the dialog', () => {
    const current = activity({ type: 'boss', isMandatory: true });
    const dto = editedNodeFromEditor(result({ nodeType: 'boss', isMandatory: false }), current);
    expect(dto.isMandatory).toBe(true);
  });
});
