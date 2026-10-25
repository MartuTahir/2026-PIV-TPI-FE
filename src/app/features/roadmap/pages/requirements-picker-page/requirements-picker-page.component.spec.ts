import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { Activity, Section } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { RequirementPick } from '../../ui/requirements-canvas/requirements-canvas.component';
import { RequirementsPickerPageComponent } from './requirements-picker-page.component';

function mount(): {
  page: RequirementsPickerPageComponent;
  params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  saveRules: ReturnType<typeof vi.fn>;
} {
  const nodes: Activity[] = ['a', 'b', 'c'].map(id => ({
    id,
    name: id,
    type: 'theory',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
  }));
  const other: Activity[] = [
    { id: 'd', name: 'd', type: 'theory', isMandatory: false, positionX: 0, positionY: 0 },
    { id: 'e', name: 'e', type: 'theory', isMandatory: true, positionX: 0, positionY: 0 },
  ];
  const sections: Section[] = [
    { id: 'unit', name: 'Unit', order: 0, xpThreshold: 0, activities: nodes },
    { id: 'other', name: 'Other', order: 1, xpThreshold: 0, activities: other },
  ];
  const params = new BehaviorSubject(convertToParamMap({ id: 'course-1' }));
  const query = new BehaviorSubject(convertToParamMap({ owner: 'node', id: 'b' }));
  const saveRules = vi.fn();
  TestBed.configureTestingModule({
    imports: [RequirementsPickerPageComponent],
    providers: [
      provideRouter([]),
      provideFakeI18n(),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          queryParamMap: query,
          snapshot: { paramMap: params.value, queryParamMap: query.value },
        },
      },
      {
        provide: RoadmapStore,
        useValue: {
          sections: signal(sections),
          connections: signal([
            { id: 'ab', nodeOriginId: 'a', nodeDestinationId: 'b' },
            { id: 'bc', nodeOriginId: 'b', nodeDestinationId: 'c' },
            { id: 'dc', nodeOriginId: 'd', nodeDestinationId: 'c' },
          ]),
          ensureOpen: vi.fn(),
          saveRules,
          saveUnitRules: vi.fn(),
        },
      },
    ],
  });
  const page = TestBed.createComponent(RequirementsPickerPageComponent).componentInstance;
  return { page, params, query, saveRules };
}

describe('RequirementsPickerPageComponent route reuse', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('loads the new node rules instead of saving the previous node draft', () => {
    const { page, query, saveRules } = mount();
    expect(page.leafIds()).toEqual(['a']);
    page.setXp(0, '123');
    page.group('OR');
    page.markedGroups.set([1]);
    page.saveError.set('Previous failure');

    query.next(convertToParamMap({ owner: 'node', id: 'c' }));

    expect(page.leafIds()).toEqual(['b', 'd']);
    page.removeLeaf('d');
    expect(page.draft().minXpText).toBe('');
    expect(page.markedGroups()).toEqual([]);
    expect(page.saveError()).toBe('');
    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'c',
      { mode: 'AND', prerequisiteIds: ['b'] },
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('clears edits when the course changes even if its node has the same id', () => {
    const { page, params } = mount();
    page.setXp(0, '123');

    params.next(convertToParamMap({ id: 'course-2' }));

    expect(page.draft().minXpText).toBe('');
  });

  it('does not save a missing or removed owner', () => {
    const { page, query, saveRules } = mount();
    query.next(convertToParamMap({ owner: 'node', id: 'removed' }));

    page.save();

    expect(saveRules).not.toHaveBeenCalled();
    expect(page.saving()).toBe(false);
  });
});

describe('RequirementsPickerPageComponent candidate batch', () => {
  afterEach(() => TestBed.resetTestingModule());

  const pick = (id: string): RequirementPick => ({ id, name: id, selected: true });

  it('applies a batch from another unit to the active group without touching the rest', () => {
    const { page, saveRules } = mount();
    page.onToggled(pick('e'));
    page.onToggled(pick('a'));

    expect(page.leafIds()).toEqual(['a']);
    page.applyBatch('or');

    expect(page.batch()).toEqual([]);
    expect(page.leafIds()).toEqual(['a', 'e']);
    expect(page.draft().operands[1]).toMatchObject({ kind: 'group', op: 'OR' });
    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'b',
      expect.objectContaining({ prerequisiteIds: ['a', 'e'] }),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('rejects the whole batch when one candidate closes a cycle, with no partial edit', () => {
    const { page } = mount();
    page.onToggled(pick('e'));
    page.onToggled(pick('c'));

    page.applyBatch('active');

    expect(page.leafIds()).toEqual(['a']);
    expect(page.batch()).toEqual(['e', 'c']);
    expect(page.rejectedRows().map(row => row.id)).toEqual(['c']);
  });

  it('keeps an invalid saved prerequisite visible and saves only after it is removed', () => {
    const { page, query, saveRules } = mount();
    query.next(convertToParamMap({ owner: 'node', id: 'c' }));

    expect(page.invalidLeafIds()).toEqual(['d']);
    expect(page.pickedRows().find(row => row.id === 'd')?.invalidNote).not.toBe('');
    page.save();
    expect(saveRules).not.toHaveBeenCalled();
    expect(page.saveError()).not.toBe('');

    page.removeLeaf('d');
    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'c',
      { mode: 'AND', prerequisiteIds: ['b'] },
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('moves the batch target with the active group and falls back to the root when it goes', () => {
    const { page } = mount();
    page.onToggled(pick('e'));
    page.applyBatch('and');
    expect(page.activeGroup()).toBe(0);

    page.setActiveGroup(1);
    page.onToggled(pick('a'));
    page.applyBatch('active');
    expect(page.activeGroup()).toBe(1);

    page.removeGroup(1);
    expect(page.activeGroup()).toBe(0);
  });
});
