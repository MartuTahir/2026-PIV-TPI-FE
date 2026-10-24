import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { Activity, Section } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RequirementsPickerPageComponent } from './requirements-picker-page.component';

function mount(): {
  page: RequirementsPickerPageComponent;
  params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  saveRules: ReturnType<typeof vi.fn>;
} {
  const nodes: Activity[] = ['a', 'b', 'c', 'd'].map(id => ({
    id,
    name: id,
    type: 'theory',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
  }));
  const sections: Section[] = [
    { id: 'unit', name: 'Unit', order: 0, xpThreshold: 0, activities: nodes },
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

    expect(page.leafIds()).toEqual(['b']);
    expect(page.draft().minXpText).toBe('');
    expect(page.markedGroups()).toEqual([]);
    expect(page.saveError()).toBe('');
    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'c',
      {
        mode: 'AND',
        prerequisiteIds: ['b'],
        rule: { op: 'AND', operands: [{ elementId: 'b', elementType: 'NODE' }] },
      },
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

  it('announces an unknown picked element as unnamed, never with its id (K-05)', () => {
    const { page } = mount();
    const uuid = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

    page.removeLeaf(uuid);

    expect(page.announcement()).not.toContain(uuid);
  });

  it('keeps the owner out of the rule when a pick still arrives', () => {
    const { page } = mount();

    page.onToggled({ id: 'b', name: 'b', selected: true });

    expect(page.leafIds()).toEqual(['a']);
    expect(page.announcement()).toBe('requirementsPicker.canvas.blocked');
  });

  it('accepts a later node as a prerequisite', () => {
    const { page } = mount();

    page.onToggled({ id: 'd', name: 'd', selected: true });

    expect(page.leafIds()).toEqual(['a', 'd']);
  });

  it('adds with Ctrl+click and never removes an element in that gesture', () => {
    const { page } = mount();

    page.onToggled({ id: 'd', name: 'd', selected: true, additive: true });

    expect(page.leafIds()).toEqual(['a', 'd']);

    // The canvas says it stays picked: an additive click is not a removal.
    page.onToggled({ id: 'a', name: 'a', selected: false, additive: true });

    expect(page.leafIds()).toEqual(['a', 'd']);
  });
});

describe('RequirementsPickerPageComponent filters', () => {
  afterEach(() => TestBed.resetTestingModule());

  function mountTree(): RequirementsPickerPageComponent {
    const activitiesOf = (ids: string[]): Activity[] =>
      ids.map(id => ({
        id,
        name: id,
        type: 'theory',
        isMandatory: true,
        positionX: 0,
        positionY: 0,
      }));
    const sections: Section[] = [
      {
        id: 'p',
        name: 'Unit P',
        order: 0,
        xpThreshold: 0,
        activities: activitiesOf(['p1']),
        subsections: [
          {
            id: 'z1',
            name: 'Zone 1',
            order: 0,
            xpThreshold: 0,
            parentSectionId: 'p',
            activities: activitiesOf(['a']),
            subsections: [
              {
                id: 'z2',
                name: 'Zone 2',
                order: 0,
                xpThreshold: 0,
                parentSectionId: 'z1',
                activities: activitiesOf(['b']),
              },
            ],
          },
        ],
      },
      {
        id: 'other',
        name: 'Unit Other',
        order: 1,
        xpThreshold: 0,
        activities: activitiesOf(['c']),
      },
    ];
    TestBed.configureTestingModule({
      imports: [RequirementsPickerPageComponent],
      providers: [
        provideRouter([]),
        provideFakeI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: 'course-1' })),
            queryParamMap: new BehaviorSubject(convertToParamMap({ owner: 'node', id: 'b' })),
            snapshot: {
              paramMap: convertToParamMap({ id: 'course-1' }),
              queryParamMap: convertToParamMap({ owner: 'node', id: 'b' }),
            },
          },
        },
        {
          provide: RoadmapStore,
          useValue: {
            sections: signal(sections),
            connections: signal([]),
            ensureOpen: vi.fn(),
            saveRules: vi.fn(),
            saveUnitRules: vi.fn(),
          },
        },
      ],
    });
    return TestBed.createComponent(RequirementsPickerPageComponent).componentInstance;
  }

  it('offers the top-level sections and the zones of the chosen one', () => {
    const page = mountTree();

    expect(page.sectionOptions().map(option => option.value)).toEqual(['all', 'p', 'other']);
    expect(page.hasSubsectionFilter()).toBe(false);

    page.setSectionFilter('p');

    expect(page.hasSubsectionFilter()).toBe(true);
    expect(page.subsectionOptions().map(option => option.value)).toEqual(['all', 'z1']);
  });

  it('narrows the canvas to a section and then to one of its zones', () => {
    const page = mountTree();

    page.setSectionFilter('p');
    expect(page.visibleUnits().map(unit => unit.id)).toEqual(['p', 'z1', 'z2']);

    page.setSubsectionFilter('z1');
    expect(page.visibleUnits().map(unit => unit.id)).toEqual(['z1', 'z2']);
  });
});
