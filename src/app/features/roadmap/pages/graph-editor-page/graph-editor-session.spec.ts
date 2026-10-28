import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { EditorNode } from '../../domain/graph-editor-projection';
import { emptyRequirementDraft } from '../../domain/requirement-picker';
import { GraphEditorSession } from './graph-editor-session';

describe('GraphEditorSession', () => {
  it('keeps drafts on failure and clears them only after confirmation', () => {
    let succeed: () => void = vi.fn();
    let fail: () => void = vi.fn();
    const store = {
      saveRules: vi.fn((_id: string, _choice: unknown, onOk: () => void, onError: () => void) => {
        succeed = onOk;
        fail = onError;
      }),
    };
    TestBed.configureTestingModule({
      providers: [GraphEditorSession, { provide: RoadmapStore, useValue: store }],
    });
    const session = TestBed.inject(GraphEditorSession);
    const draft = { ...emptyRequirementDraft(), minXpText: '10' };
    session.commit('a', draft, emptyRequirementDraft());
    session.saveRules('a', { op: 'AND', operands: [], minXp: 10 }, vi.fn(), () =>
      session.setSaveState('a', 'error', 'failed'),
    );
    expect(session.savingOwner()).toBe('a');
    fail();
    expect(session.drafts().get('a')).toEqual(draft);
    expect(session.saveStates().get('a')?.state).toBe('error');
    session.saveRules('a', { op: 'AND', operands: [], minXp: 10 }, vi.fn(), vi.fn());
    succeed();
    expect(session.savingOwner()).toBeNull();
    expect(session.drafts().has('a')).toBe(false);
    expect(session.saveStates().get('a')?.state).toBe('saved');
  });

  it('drops equivalent drafts and keeps the data fields tied to saved owner values', () => {
    TestBed.configureTestingModule({
      providers: [GraphEditorSession, { provide: RoadmapStore, useValue: {} }],
    });
    const session = TestBed.inject(GraphEditorSession);
    const saved = emptyRequirementDraft();
    session.commit('a', saved, saved);
    expect(session.drafts().size).toBe(0);
    const owner = signal<EditorNode | null>({
      id: 'a',
      name: 'A',
      unitId: 'u',
      unitName: 'U',
      mandatory: true,
      x: 0,
      y: 0,
    });
    const selected = signal<string | null>('a');
    const fields = session.dataFields(owner, selected);
    fields.name.set('Edited');
    owner.set({ ...owner()!, id: 'b', name: 'B', mandatory: false });
    selected.set('b');
    expect(fields.name()).toBe('B');
    expect(fields.mandatory()).toBe(false);
  });
});
