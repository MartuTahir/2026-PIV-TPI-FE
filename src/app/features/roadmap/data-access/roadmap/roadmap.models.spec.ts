import { describe, expect, it } from 'vitest';
import { prerequisiteModeOf } from './roadmap.models';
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
