import { UrlSegment } from '@angular/router';

import { describe, expect, it } from 'vitest';

import { accountingViewMatcher, courseInventoryMatcher } from './accounting.routes';

const segments = (...paths: string[]): UrlSegment[] => paths.map(path => new UrlSegment(path, {}));

describe('accountingViewMatcher', () => {
  it('matches the wallet with no view', () => {
    expect(accountingViewMatcher([])).toEqual({ consumed: [] });
  });

  it.each(['movements', 'inventory'])('matches /%s and hands it over as the view', path => {
    const url = segments(path);

    expect(accountingViewMatcher(url)?.posParams?.['view'].path).toBe(path);
    expect(accountingViewMatcher(url)?.consumed).toEqual(url);
  });

  it('leaves any other path to the rest of the router', () => {
    expect(accountingViewMatcher(segments('wallet'))).toBeNull();
    expect(accountingViewMatcher(segments('inventory', 'extra'))).toBeNull();
  });
});

describe('courseInventoryMatcher', () => {
  it('matches the wallet with no view', () => {
    expect(courseInventoryMatcher([])).toEqual({ consumed: [] });
  });

  it('hands the equipment over as the inventory view', () => {
    const url = segments('equipment');

    expect(courseInventoryMatcher(url)?.posParams?.['view'].path).toBe('inventory');
    expect(courseInventoryMatcher(url)?.consumed).toEqual(url);
  });

  it('hands the movements over as they are', () => {
    expect(courseInventoryMatcher(segments('movements'))?.posParams?.['view'].path).toBe(
      'movements',
    );
  });

  it('leaves any other path to the rest of the router', () => {
    expect(courseInventoryMatcher(segments('inventory'))).toBeNull();
    expect(courseInventoryMatcher(segments('equipment', 'extra'))).toBeNull();
  });
});
