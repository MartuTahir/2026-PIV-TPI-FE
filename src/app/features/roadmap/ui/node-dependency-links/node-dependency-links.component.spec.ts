import { describe, expect, it } from 'vitest';

import { dependencyLayout, dependencyPath } from './node-dependency-links.component';

describe('dependencyPath (link from a node to one of its prerequisite rows)', () => {
  const row = (top: number): { top: number; left: number; height: number } => ({
    top,
    left: 10,
    height: 40,
  });

  it('joins the dependent and prerequisite rows with horizontal ends and a separate vertical lane', () => {
    expect(dependencyPath(row(0), row(100))).toBe(
      'M 6 20 H -20 Q -26 20 -26 26 V 114 Q -26 120 -20 120 H 6',
    );
  });

  it('keeps the vertical lane in the gutter, however far the rows are', () => {
    expect(dependencyPath(row(0), row(5000))).toContain('H -20 Q -26 20 -26 26 V 5014');
  });

  it('shares one source and trunk between several prerequisite branches', () => {
    const layout = dependencyLayout(row(300), [
      { id: 'a', box: row(0), mode: 'AND' },
      { id: 'b', box: row(100), mode: 'OR' },
      { id: 'c', box: row(200), mode: 'AND' },
    ]);
    expect(layout.source).toBe('M 6 320 H -20 Q -26 320 -26 314');
    expect(layout.trunk).toBe('M -26 26 V 314');
    expect(layout.links.map(link => link.d)).toEqual([
      'M -26 26 Q -26 20 -20 20 H 6',
      'M -26 120 H 6',
      'M -26 220 H 6',
    ]);
  });
});
