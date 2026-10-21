import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { environment as developmentEnvironment } from '../../../../../../../environments/environment';
import { environment as previewEnvironment } from '../../../../../../../environments/environment.preview';
import { environment as productionEnvironment } from '../../../../../../../environments/environment.production';
import { DRY_RUN_TARGET, PREVIEW_DRY_RUN_TARGET, dryRunTargetFor } from './dry-run-target.token';

const SHA_PATTERN = /^[0-9a-f]{40}$/;

describe('DRY_RUN_TARGET', () => {
  it('answers null for any challenge by default', () => {
    const resolve = TestBed.inject(DRY_RUN_TARGET);

    expect(resolve('challenge-1')).toBeNull();
    expect(resolve('other')).toBeNull();
  });

  it('answers the fictional fixture for any challenge when the preview fixture is on', () => {
    const resolve = dryRunTargetFor(true);

    expect(resolve('challenge-1')).toEqual(PREVIEW_DRY_RUN_TARGET);
    expect(resolve('other')).toEqual(PREVIEW_DRY_RUN_TARGET);
  });

  it('answers null when the preview fixture is off', () => {
    expect(dryRunTargetFor(false)('challenge-1')).toBeNull();
  });

  it('gives the fixture 40-hex shas as the backend requires', () => {
    expect(PREVIEW_DRY_RUN_TARGET.source.sha).toMatch(SHA_PATTERN);
    expect(PREVIEW_DRY_RUN_TARGET.tests.sha).toMatch(SHA_PATTERN);
  });
});

describe('dryRunFixture flag', () => {
  it('is off in development and production and on only in preview', () => {
    expect(developmentEnvironment.dryRunFixture).toBe(false);
    expect(productionEnvironment.dryRunFixture).toBe(false);
    expect(previewEnvironment.dryRunFixture).toBe(true);
  });
});
