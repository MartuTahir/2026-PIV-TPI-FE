import { describe, expect, it } from 'vitest';

import { CALIBRATION, CATEGORIES, VERSION_1 } from './moderation.fixture';
import {
  buildPolicyDraft,
  categoryMapProblems,
  DEFAULT_CATEGORY_MAP,
  derivedProviderSeverities,
  initialCategoryMap,
  initialThresholds,
  targetOptions,
  thresholdProblems,
} from './policy-draft';

describe('policy draft', () => {
  it('initialCategoryMap_startsFromTheLatestVersion_elseFromTheShippedMap', () => {
    const fromDefaults = initialCategoryMap(CATEGORIES, null);
    expect(fromDefaults).toEqual(DEFAULT_CATEGORY_MAP);
    expect(categoryMapProblems(fromDefaults, CATEGORIES)).toEqual([]);

    const fromLatest = initialCategoryMap(CATEGORIES, VERSION_1);
    expect(fromLatest['insult']).toBe('INSULT');
    expect(fromLatest['colloquial']).toBe('none');
    // Not named by the latest version: falls back to the shipped map.
    expect(fromLatest['hate']).toBe('HATE');
  });

  it('categoryMapProblems_appliesTheServiceRules', () => {
    const map = {
      ...DEFAULT_CATEGORY_MAP,
      // A MEDIUM category cannot be "not a violation".
      insult: 'none',
      // HIGH category pointing where MEDIUM ones already point.
      threat: 'INSULT',
      // Nothing picked.
      hate: '',
    };

    // The first category pointing to a target sets its severity: `threat` (HIGH) claims INSULT,
    // so the MEDIUM insults that follow are the ones reported.
    expect(categoryMapProblems(map, CATEGORIES)).toEqual([
      { kind: 'missing', category: 'hate' },
      { kind: 'noneMustBeLow', category: 'insult' },
      { kind: 'notUnanimous', category: 'insult_context', target: 'INSULT', other: 'threat' },
      { kind: 'notUnanimous', category: 'obfuscated_insult', target: 'INSULT', other: 'threat' },
    ]);
  });

  it('categoryMapProblems_comparesTargetsWithoutCase', () => {
    const map = { ...DEFAULT_CATEGORY_MAP, insult_context: 'insult' };
    expect(categoryMapProblems(map, CATEGORIES)).toEqual([]);
  });

  it('derivedProviderSeverities_takesTheSeverityFromTheCorpus', () => {
    expect(derivedProviderSeverities(DEFAULT_CATEGORY_MAP, CATEGORIES)).toEqual({
      COERCION: 'HIGH',
      HATE: 'HIGH',
      THREAT: 'HIGH',
      INSULT: 'MEDIUM',
    });
  });

  it('thresholdProblems_flagsOutOfRangeAndInvertedValues', () => {
    expect(
      thresholdProblems({
        ok: { media: 0.5, alta: 0.85 },
        range: { media: -0.1, alta: 0.9 },
        order: { media: 0.9, alta: 0.5 },
        empty: { media: Number.NaN, alta: 0.5 },
      }),
    ).toEqual([
      { kind: 'range', provider: 'range' },
      { kind: 'order', provider: 'order' },
      { kind: 'range', provider: 'empty' },
    ]);
  });

  it('initialThresholds_prefersTheCalibrationAndCoversEveryRoutedProvider', () => {
    expect(initialThresholds(['llama-guard', 'omni-moderation'], VERSION_1, CALIBRATION)).toEqual({
      default: { media: 0.5, alta: 0.85 },
      'llama-guard': { media: 0.5, alta: 0.85 },
      'omni-moderation': { media: 0.86, alta: 0.9 },
    });
    expect(initialThresholds(['omni-moderation'], null, null)).toEqual({
      'omni-moderation': { media: 0.5, alta: 0.85 },
    });
  });

  it('buildPolicyDraft_neverLetsTheProviderMapContradictTheCorpus', () => {
    const draft = buildPolicyDraft(
      { ...DEFAULT_CATEGORY_MAP, insult_context: 'insult' },
      { 'omni-moderation': { media: 0.86, alta: 0.9 } },
      CATEGORIES,
      VERSION_1,
      CALIBRATION,
      'motivo',
    );

    // Targets are normalized to the provider's spelling; "none" stays as is.
    expect(draft.categoryMap['insult_context']).toBe('INSULT');
    expect(draft.categoryMap['colloquial']).toBe('none');
    // Only providers deciding by category get a map: the calibrated one, with the corpus severities
    // forced over what it recommended and the categories the corpus does not map kept.
    expect(Object.keys(draft.providerCategories)).toEqual(['llama-guard']);
    expect(draft.providerCategories['llama-guard']).toEqual({
      THREAT: 'HIGH',
      INSULT: 'MEDIUM',
      HARASSMENT: 'LOW',
      COERCION: 'HIGH',
      HATE: 'HIGH',
    });
    expect(draft.reason).toBe('motivo');
  });

  it('targetOptions_offersKnownCategoriesAndTheOnesAlreadyInUse', () => {
    const options = targetOptions(VERSION_1, CALIBRATION);
    expect(options).toContain('INSULT');
    expect(options).toContain('HARASSMENT');
    expect(options).toEqual([...options].sort());
    expect(new Set(options).size).toBe(options.length);
  });
});
