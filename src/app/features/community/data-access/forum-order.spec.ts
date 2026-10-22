import { describe, expect, it } from 'vitest';

import { Forum } from './community.models';
import { compareForums, previewForumOrder } from './forum-order';

function forum(overrides: Partial<Forum> & Pick<Forum, 'id'>): Forum {
  return {
    cohortId: 'cohort-1',
    title: overrides.id,
    description: null,
    displayOrder: 0,
    isOfficial: true,
    isArchived: false,
    createdByUserId: 'user-1',
    createdAt: '2026-10-17T15:00:00Z',
    ...overrides,
  };
}

describe('compareForums', () => {
  it('orders by displayOrder ascending first', () => {
    const a = { id: 'a', title: 'Zeta', displayOrder: 1 };
    const b = { id: 'b', title: 'Alfa', displayOrder: 2 };
    expect(compareForums(a, b)).toBeLessThan(0);
    expect(compareForums(b, a)).toBeGreaterThan(0);
  });

  it('breaks displayOrder ties by title with locale-aware comparison', () => {
    const a = { id: 'a', title: 'árbol', displayOrder: 1 };
    const b = { id: 'b', title: 'Zeta', displayOrder: 1 };
    expect(compareForums(a, b)).toBeLessThan(0);
  });

  it('breaks full ties by id and treats a null id as the smallest', () => {
    const a = { id: 'a', title: 'Same', displayOrder: 1 };
    const b = { id: 'b', title: 'Same', displayOrder: 1 };
    const draft = { id: null, title: 'Same', displayOrder: 1 };
    expect(compareForums(a, b)).toBeLessThan(0);
    expect(compareForums(draft, a)).toBeLessThan(0);
    expect(compareForums(a, a)).toBe(0);
  });
});

describe('previewForumOrder', () => {
  const forums = [
    forum({ id: 'f1', title: 'General', displayOrder: 1 }),
    forum({ id: 'f2', title: 'Exámenes', displayOrder: 3 }),
    forum({ id: 'f3', title: 'Archivo', displayOrder: 2, isArchived: true }),
  ];

  it('inserts the new draft at the position its displayOrder gives', () => {
    const preview = previewForumOrder(forums, { id: null, title: 'Nuevo', displayOrder: 2.5 });
    expect(preview.map(entry => entry.title)).toEqual(['General', 'Archivo', 'Nuevo', 'Exámenes']);
    const draft = preview.find(entry => entry.isDraft);
    expect(draft?.position).toBe(3);
    expect(preview.map(entry => entry.position)).toEqual([1, 2, 3, 4]);
  });

  it('marks only the draft and flags archived forums', () => {
    const preview = previewForumOrder(forums, { id: null, title: 'Nuevo', displayOrder: 0 });
    expect(preview.filter(entry => entry.isDraft)).toHaveLength(1);
    expect(preview[0]).toMatchObject({ id: null, isDraft: true, isArchived: false, position: 1 });
    expect(preview.find(entry => entry.id === 'f3')?.isArchived).toBe(true);
  });

  it('replaces the forum being edited instead of duplicating it', () => {
    const preview = previewForumOrder(forums, { id: 'f2', title: 'Exámenes v2', displayOrder: 0 });
    expect(preview).toHaveLength(3);
    expect(preview.map(entry => entry.title)).toEqual(['Exámenes v2', 'General', 'Archivo']);
    expect(preview[0]).toMatchObject({ id: 'f2', isDraft: true, position: 1 });
  });

  it('keeps the archived flag of the forum being edited', () => {
    const preview = previewForumOrder(forums, { id: 'f3', title: 'Archivo', displayOrder: 9 });
    const draft = preview.find(entry => entry.isDraft);
    expect(draft).toMatchObject({ id: 'f3', isArchived: true, position: 3 });
  });

  it('works with no existing forums and does not mutate the input', () => {
    const copy = [...forums];
    expect(previewForumOrder([], { id: null, title: '', displayOrder: 0 })).toEqual([
      { id: null, title: '', displayOrder: 0, isDraft: true, isArchived: false, position: 1 },
    ]);
    previewForumOrder(forums, { id: null, title: 'x', displayOrder: 0 });
    expect(forums).toEqual(copy);
  });
});
