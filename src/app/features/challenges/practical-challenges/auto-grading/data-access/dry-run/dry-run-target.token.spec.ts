import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { DRY_RUN_TARGET, NO_DRY_RUN_TARGET } from './dry-run-target.token';

describe('DRY_RUN_TARGET', () => {
  it('answers null for any challenge by default', () => {
    const resolve = TestBed.inject(DRY_RUN_TARGET);

    expect(resolve('challenge-1')).toBeNull();
    expect(resolve('other')).toBeNull();
  });

  it('defaults to the resolver that knows no challenge', () => {
    expect(TestBed.inject(DRY_RUN_TARGET)).toBe(NO_DRY_RUN_TARGET);
  });
});
