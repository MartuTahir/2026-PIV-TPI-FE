import { TestBed } from '@angular/core/testing';

import { DESKTOP_MEDIA_QUERY, matchesMediaQuery, ViewportService } from './viewport.service';

describe('ViewportService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('evaluates a media query as a boolean', () => {
    expect(typeof matchesMediaQuery(DESKTOP_MEDIA_QUERY)).toBe('boolean');
  });

  it('exposes a desktop signal', () => {
    const service = TestBed.inject(ViewportService);
    expect(typeof service.isDesktop()).toBe('boolean');
  });
});
