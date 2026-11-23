import { describe, expect, it } from 'vitest';

import type { Activity } from '../../data-access/roadmap/roadmap.models';
import {
  availabilityOfWindow,
  draftOfTarget,
  previousNodeIn,
  requirementOfIds,
  sameAvailability,
  sameRequirement,
  type ResourceEditTarget,
} from './resource-wizard.edit';

function activity(id: string, overrides: Partial<Activity> = {}): Activity {
  return { id, name: `Nodo ${id}`, type: 'theory', isMandatory: true, ...overrides } as Activity;
}

const LINK_TARGET: ResourceEditTarget = {
  rowKey: 'row-1',
  contentId: 'content-1',
  kind: 'link',
  title: 'Guía de SQL',
  description: 'Para repasar',
  url: 'https://example.com/sql',
  textFormat: 'markdown',
  node: null,
  availability: { kind: 'always', from: '', to: '' },
  requirement: { kind: 'order', picked: [] },
};

describe('resource wizard edit helpers', () => {
  it('starts the draft from what the resource is in Courses: the address of a link', () => {
    expect(draftOfTarget(LINK_TARGET)).toEqual(
      expect.objectContaining({
        kind: 'link',
        title: 'Guía de SQL',
        description: 'Para repasar',
        linkUrl: 'https://example.com/sql',
        videoUrl: '',
        file: null,
      }),
    );
  });

  it('puts the loaded text in the format the text resource has', () => {
    const html = draftOfTarget({ ...LINK_TARGET, kind: 'text', textFormat: 'html' }, '<p>Hola</p>');
    expect(html).toEqual(
      expect.objectContaining({ kind: 'text', html: '<p>Hola</p>', markdown: '' }),
    );
  });

  it('reads the window of a node in local days: from, or from to, or always', () => {
    const from = new Date(2026, 10, 20, 0, 0, 0).toISOString();
    const until = new Date(2026, 10, 30, 23, 59, 59).toISOString();

    expect(availabilityOfWindow(undefined, undefined)).toEqual({
      kind: 'always',
      from: '',
      to: '',
    });
    expect(availabilityOfWindow(from, undefined)).toEqual({
      kind: 'from',
      from: '2026-11-20',
      to: '',
    });
    expect(availabilityOfWindow(from, until)).toEqual({
      kind: 'range',
      from: '2026-11-20',
      to: '2026-11-30',
    });
  });

  it('shows «seguir el orden» when the node requires exactly the resource before it', () => {
    expect(requirementOfIds(['a'], 'a')).toEqual({ kind: 'order', picked: ['a'] });
    expect(requirementOfIds([], 'a')).toEqual({ kind: 'none', picked: [] });
    expect(requirementOfIds(['c', 'a'], 'a')).toEqual({ kind: 'pick', picked: ['c', 'a'] });
  });

  it('counts a window as the same only for the dates its kind uses', () => {
    const range = { kind: 'range' as const, from: '2026-11-20', to: '2026-11-30' };
    expect(sameAvailability(range, { ...range })).toBe(true);
    expect(sameAvailability(range, { ...range, to: '2026-12-01' })).toBe(false);
    expect(
      sameAvailability(
        { kind: 'always', from: '2026-11-20', to: '' },
        { kind: 'always', from: '', to: '' },
      ),
    ).toBe(true);
    expect(
      sameAvailability(
        { kind: 'from', from: '2026-11-20', to: '' },
        { kind: 'always', from: '', to: '' },
      ),
    ).toBe(false);
  });

  it('counts a requirement as the same regardless of the order of the picked ones', () => {
    const picked = { kind: 'pick' as const, picked: ['a', 'b'] };
    expect(sameRequirement(picked, { kind: 'pick', picked: ['b', 'a'] })).toBe(true);
    expect(sameRequirement(picked, { kind: 'pick', picked: ['a'] })).toBe(false);
    expect(sameRequirement({ kind: 'order', picked: [] }, { kind: 'order', picked: ['x'] })).toBe(
      true,
    );
    expect(sameRequirement({ kind: 'none', picked: [] }, { kind: 'order', picked: [] })).toBe(
      false,
    );
  });

  it('finds the resource right before a node in its unit, among those that can be a prerequisite', () => {
    const activities = [activity('a'), activity('b', { isMandatory: false }), activity('c')];
    const canPrecede = (node: Activity): boolean => node.isMandatory;

    expect(previousNodeIn(activities, 'c', canPrecede)?.id).toBe('a');
    expect(previousNodeIn(activities, 'a', canPrecede)).toBeUndefined();
  });
});
