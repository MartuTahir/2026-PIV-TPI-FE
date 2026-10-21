import { describe, expect, it } from 'vitest';

import { dependencyPath } from './node-dependency-links.component';

describe('dependencyPath (link from a prerequisite row to the row that needs it)', () => {
  const row = (top: number): { top: number; left: number; height: number } => ({
    top,
    left: 10,
    height: 40,
  });

  it('runs from the middle of one row to the middle of the other along the left edge', () => {
    expect(dependencyPath(row(0), row(100), 0, 1)).toBe('M 10 20 C 1.5 20, 1.5 120, 10 120');
  });

  it('never bulges more than the gutter, however far the rows are', () => {
    expect(dependencyPath(row(0), row(5000), 0, 1)).toContain('C -2 20, -2 5020');
  });

  it('spreads the ends of several links to the same row', () => {
    const ends = [0, 1].map(i => dependencyPath(row(0), row(100), i, 2).split(', ').at(-1));
    expect(ends).toEqual(['10 117.5', '10 122.5']);
  });
});
