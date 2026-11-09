import { describe, expect, it } from 'vitest';

import {
  attendancePercent,
  groupBackpack,
  nextWidgetSize,
  parseWidgetLayout,
} from './home-widgets';

describe('parseWidgetLayout', () => {
  it('reads a saved layout', () => {
    expect(
      parseWidgetLayout('[{"id":"grades","size":"medium"},{"id":"surveys","size":"mini"}]'),
    ).toEqual([
      { id: 'grades', size: 'medium' },
      { id: 'surveys', size: 'mini' },
    ]);
  });

  it('starts empty when nothing was saved or the value is broken', () => {
    expect(parseWidgetLayout(null)).toEqual([]);
    expect(parseWidgetLayout('{not json')).toEqual([]);
    expect(parseWidgetLayout('{"id":"grades"}')).toEqual([]);
  });

  it('drops unknown kinds, bad sizes and repeated kinds', () => {
    expect(
      parseWidgetLayout(
        '[{"id":"grades","size":"huge"},{"id":"calendar","size":"mini"},{"id":"surveys","size":"large"},{"id":"surveys","size":"mini"}]',
      ),
    ).toEqual([{ id: 'surveys', size: 'large' }]);
  });
});

describe('nextWidgetSize', () => {
  it('cycles mini → medium → large → mini', () => {
    expect(nextWidgetSize('mini')).toBe('medium');
    expect(nextWidgetSize('medium')).toBe('large');
    expect(nextWidgetSize('large')).toBe('mini');
  });
});

describe('attendancePercent', () => {
  it('uses the percent the backend sends', () => {
    expect(attendancePercent({ attendancePercent: 75, classesGiven: 10, absences: 5 })).toBe(75);
  });

  it('works it out from the classes when the backend sends none', () => {
    expect(attendancePercent({ attendancePercent: null, classesGiven: 6, absences: 3 })).toBe(50);
  });

  it('is null when no class was given yet', () => {
    expect(attendancePercent({ classesGiven: 0, absences: 0 })).toBeNull();
  });
});

describe('groupBackpack', () => {
  it('counts the instances of each item and skips spent ones', () => {
    expect(
      groupBackpack([
        { itemName: 'Escudo', catalogItemId: 'shield', status: 'AVAILABLE' },
        { itemName: 'Escudo', catalogItemId: 'shield', status: 'EQUIPPED' },
        { itemName: 'Poción', status: 'AVAILABLE' },
        { itemName: 'Poción', status: 'CONSUMED' },
      ]),
    ).toEqual([
      { id: 'shield', label: 'Escudo', quantity: 2 },
      { id: 'Poción', label: 'Poción', quantity: 1 },
    ]);
  });
});
