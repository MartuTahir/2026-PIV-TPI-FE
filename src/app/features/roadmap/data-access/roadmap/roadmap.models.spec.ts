import { describe, expect, it } from 'vitest';
import {
  isBoundaryNode,
  isCountableActivity,
  isCountableStudentActivity,
  isEditableActivity,
  prerequisiteModeOf,
  type Activity,
} from './roadmap.models';
import { roadmapSeed } from '../mocks/seed';

describe('prerequisiteModeOf', () => {
  it('treats a node without mode as AND (backend default)', () => {
    expect(prerequisiteModeOf({})).toBe('AND');
  });

  it('returns the saved mode', () => {
    expect(prerequisiteModeOf({ prerequisiteMode: 'OR' })).toBe('OR');
    expect(prerequisiteModeOf({ prerequisiteMode: 'AND' })).toBe('AND');
  });

  it('reads the nodes saved before the field existed (seed) as AND', () => {
    const nodes = roadmapSeed().sections.flatMap(s => s.activities);
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.every(n => prerequisiteModeOf(n) === 'AND')).toBe(true);
  });
});

describe('boundary nodes (HU-64)', () => {
  function activity(overrides: Partial<Activity> = {}): Activity {
    return {
      id: 'n-1',
      name: 'Nodo',
      isMandatory: true,
      allowedRetries: 0,
      positionX: 0,
      positionY: 0,
      ...overrides,
    };
  }

  it('recognizes a start or an end as a boundary', () => {
    expect(isBoundaryNode({ boundary: 'start' })).toBe(true);
    expect(isBoundaryNode({ boundary: 'end' })).toBe(true);
    expect(isBoundaryNode({})).toBe(false);
  });

  it('only treats a typed, non-boundary node as an editable activity', () => {
    expect(isEditableActivity(activity({ type: 'theory' }))).toBe(true);
    expect(isEditableActivity(activity({ type: 'boss' }))).toBe(true);
    expect(isEditableActivity(activity({ boundary: 'start' }))).toBe(false);
    expect(isEditableActivity(activity({ boundary: 'end', type: 'theory' }))).toBe(false);
    // An untyped node is not an activity the front can edit or index either.
    expect(isEditableActivity(activity())).toBe(false);
  });

  it('counts editable objectives but excludes recovery utilities', () => {
    expect(isCountableActivity(activity({ type: 'theory' }))).toBe(true);
    expect(
      isCountableActivity(activity({ type: 'practical-challenge', livesPolicy: 'RECOVERY' })),
    ).toBe(false);
    expect(isCountableActivity(activity({ boundary: 'end', type: 'theory' }))).toBe(false);
  });
});

describe('isCountableStudentActivity', () => {
  it('excludes a waiting recovery node and includes it only when reachable without lives', () => {
    const recovery = { livesPolicy: 'RECOVERY' as const };

    expect(isCountableStudentActivity(recovery, 'locked', 2)).toBe(false);
    expect(isCountableStudentActivity(recovery, 'enabled', 0)).toBe(true);
    expect(isCountableStudentActivity(recovery, 'enabled', 2)).toBe(false);
  });

  it('excludes boundaries and keeps ordinary activities countable', () => {
    expect(isCountableStudentActivity({ boundary: 'start' }, 'enabled', 3)).toBe(false);
    expect(isCountableStudentActivity({}, 'locked', 3)).toBe(true);
  });
});
