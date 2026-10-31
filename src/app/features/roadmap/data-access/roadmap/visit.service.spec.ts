import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VisitService } from './visit.service';

describe('VisitService', () => {
  let visits: VisitService;

  beforeEach(() => {
    localStorage.clear();
    visits = TestBed.inject(VisitService);
  });
  afterEach(() => localStorage.clear());

  it('pass() returns the passed towers, not the read chests', () => {
    visits.mark('course-1', 'chest-1');

    expect(visits.pass('course-1', 'tower-1')).toEqual(['tower-1']);
    expect(visits.passed('course-1')).toEqual(['tower-1']);
    expect(visits.list('course-1')).toEqual(['chest-1']);
  });

  it('openChallenge() records and checks opened challenge nodes', () => {
    expect(visits.isChallengeOpened('course-1', 'tower-1')).toBe(false);

    expect(visits.openChallenge('course-1', 'tower-1')).toEqual(['tower-1']);
    expect(visits.isChallengeOpened('course-1', 'tower-1')).toBe(true);
    expect(visits.isChallengeOpened('course-1', 'tower-2')).toBe(false);
  });
});
