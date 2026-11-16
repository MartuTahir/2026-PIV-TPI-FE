import { describe, expect, it } from 'vitest';

import { environment as gradingPlanPreview } from './grading-plan.preview';
import { environment as helpManualPreview } from './help-manual.preview';
import { environment } from './environment';
import { environment as production } from './environment.production';

/**
 * The teacher review of an attempt has no feature flag: the "Revisión" column and its drawer are
 * always offered. This keeps the environment files from growing the retired switch back.
 */
describe('environment', () => {
  const environments = {
    development: environment,
    production,
    gradingPlanPreview,
    helpManualPreview,
  };

  it('declares no attempt-review-package flag in any environment', () => {
    for (const [name, values] of Object.entries(environments)) {
      expect(Object.keys(values), name).not.toContain('attemptReviewPackageEnabled');
    }
  });
});
