import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { cohortIdFromRoute } from './cohort-route';

describe('cohortIdFromRoute', () => {
  it('finds cohortId from root path hierarchy', () => {
    const route = {
      pathFromRoot: [
        { snapshot: { paramMap: convertToParamMap({}) } },
        { snapshot: { paramMap: convertToParamMap({ cohortId: 'cohort-42' }) } },
        { snapshot: { paramMap: convertToParamMap({}) } },
      ],
    } as unknown as ActivatedRoute;

    expect(cohortIdFromRoute(route)).toBe('cohort-42');
  });

  it('returns null when cohortId is not present in route ancestors', () => {
    const route = {
      pathFromRoot: [
        { snapshot: { paramMap: convertToParamMap({}) } },
        { snapshot: { paramMap: convertToParamMap({ other: 'val' }) } },
      ],
    } as unknown as ActivatedRoute;

    expect(cohortIdFromRoute(route)).toBeNull();
  });
});
