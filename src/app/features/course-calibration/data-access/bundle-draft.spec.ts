import { describe, expect, it } from 'vitest';

import { Criterion } from './authoring-criteria';
import {
  addMessage,
  BundleDraft,
  bundleFromDraft,
  CaseDraft,
  caseProblemCount,
  draftFromBundle,
  draftProblems,
  parseScore,
  zoneOf,
} from './bundle-draft';
import { describeBundleError } from './bundle-errors';
import { RubricBundle } from './rubric-authoring.models';

const criteria: Criterion[] = [
  { name: 'Claridad', weight: 60, description: 'Explica con sus palabras qué hace.' },
  { name: 'Corrección técnica', weight: 40, description: 'Funciona en los casos borde.' },
];

const level = (score: number) => ({ behavior: 'Hace algo', example: 'Un ejemplo', score });

const caseOf = (overrides: Partial<CaseDraft> = {}): CaseDraft => ({
  hint: 'LOW',
  messages: [
    { role: 'STUDENT', text: 'No me anda.' },
    { role: 'TUTOR', text: '¿Qué probaste?' },
  ],
  scores: [20, 30],
  justifications: ['Bajo', 'Bajo'],
  ...overrides,
});

const draft = (): BundleDraft => ({
  dimensions: [
    { levels: [level(20), level(55), level(90)] },
    { levels: [level(25), level(60), level(85)] },
  ],
  cases: [caseOf(), caseOf({ hint: 'MEDIUM' }), caseOf({ hint: 'HIGH' })],
});

describe('score zones', () => {
  it('splits 0-100 into low, medium and high', () => {
    expect([0, 39, 40, 69, 70, 100].map(zoneOf)).toEqual([
      'low',
      'low',
      'medium',
      'medium',
      'high',
      'high',
    ]);
  });

  it('reads a typed score as a whole number between 0 and 100', () => {
    expect(parseScore('72')).toBe(72);
    expect(parseScore('72.6')).toBe(73);
    expect(parseScore('150')).toBe(100);
    expect(parseScore('-3')).toBe(0);
    expect(parseScore('')).toBeNull();
    expect(parseScore('abc')).toBeNull();
  });
});

describe('bundle and draft', () => {
  it('goes from draft to bundle and back without losing anything', () => {
    const bundle = bundleFromDraft(criteria, draft());
    expect(bundle.schema_version).toBe(1);
    expect(bundle.dimensions.map(item => item.key)).toEqual(['claridad', 'correccion_tecnica']);
    expect(bundle.dimensions[0].levels.medium).toEqual({
      behavior: 'Hace algo',
      example: 'Un ejemplo',
      reference_score: 55,
    });
    expect(bundle.golden_cases[1]).toEqual({
      level_hint: 'MEDIUM',
      transcript: [
        { role: 'STUDENT', content: 'No me anda.' },
        { role: 'TUTOR', content: '¿Qué probaste?' },
      ],
      reference_scores: { claridad: 20, correccion_tecnica: 30 },
      score_justifications: { claridad: 'Bajo', correccion_tecnica: 'Bajo' },
    });
    expect(draftFromBundle(bundle, criteria)).toEqual(draft());
  });

  it('leaves blanks for what the bundle does not bring', () => {
    const bundle: RubricBundle = {
      schema_version: 1,
      dimensions: [],
      golden_cases: [
        { transcript: [], reference_scores: { claridad: 50 }, score_justifications: {} },
      ],
    };
    const result = draftFromBundle(bundle, criteria);
    expect(result.dimensions[1].levels[2]).toEqual({ behavior: '', example: '', score: 0 });
    expect(result.cases[0]).toEqual({
      hint: 'LOW',
      messages: [],
      scores: [50, null],
      justifications: ['', ''],
    });
  });
});

describe('draft problems', () => {
  it('finds nothing in a complete draft', () => {
    expect(draftProblems(criteria, draft())).toEqual([]);
  });

  it('lists levels first and then cases, with where to go', () => {
    const value = draft();
    value.dimensions[1].levels[1] = { behavior: ' ', example: '', score: 95 };
    value.cases[2] = caseOf({ messages: [{ role: 'STUDENT', text: '' }], scores: [10, null] });
    const problems = draftProblems(criteria, value);
    expect(problems.map(item => [item.step, item.index, item.what.key])).toEqual([
      ['levels', 1, 'calibrationFlow.problems.missingBehavior'],
      ['levels', 1, 'calibrationFlow.problems.missingExample'],
      ['levels', 1, 'calibrationFlow.problems.levelsNotOrdered'],
      ['cases', 2, 'calibrationFlow.problems.fewMessages'],
      ['cases', 2, 'calibrationFlow.problems.emptyMessage'],
      ['cases', 2, 'calibrationFlow.problems.missingScore'],
    ]);
    expect(problems[0].where.params).toEqual({ criterion: 'Corrección técnica', level: 'medium' });
    expect(caseProblemCount(value.cases[2])).toBe(3);
  });

  it('asks for both roles in the conversation', () => {
    const item = caseOf({
      messages: [
        { role: 'TUTOR', text: 'Hola' },
        { role: 'TUTOR', text: '¿Qué hiciste?' },
      ],
    });
    expect(draftProblems(criteria, { ...draft(), cases: [item] })[0].what.key).toBe(
      'calibrationFlow.problems.rolesMissing',
    );
  });

  it('adds messages up to twelve', () => {
    let item = caseOf();
    for (let n = 0; n < 15; n++) item = addMessage(item, 'TUTOR');
    expect(item.messages).toHaveLength(12);
    expect(item.messages.at(-1)).toEqual({ role: 'TUTOR', text: '' });
  });
});

describe('server errors by path', () => {
  it('points a level field to its criterion and level', () => {
    const problem = describeBundleError(
      { path: 'dimensions[1].levels.medium.example', code: 'REQUIRED', message: 'x' },
      criteria,
    );
    expect(problem).toEqual({
      step: 'levels',
      index: 1,
      where: {
        key: 'calibrationFlow.problems.whereLevel',
        params: { criterion: 'Corrección técnica', level: 'medium' },
      },
      what: { key: 'calibrationFlow.problems.required.example' },
    });
  });

  it('points a case score to the case and the criterion of its key', () => {
    const problem = describeBundleError(
      {
        path: 'golden_cases[2].reference_scores.correccion_tecnica',
        code: 'OUT_OF_RANGE',
        message: 'x',
      },
      criteria,
    );
    expect(problem.step).toBe('cases');
    expect(problem.index).toBe(2);
    expect(problem.where).toEqual({
      key: 'calibrationFlow.problems.whereCaseCriterion',
      params: { n: 3, criterion: 'Corrección técnica' },
    });
    expect(problem.what.key).toBe('calibrationFlow.problems.code.OUT_OF_RANGE');
  });

  it('handles transcripts, whole lists and unknown codes', () => {
    expect(
      describeBundleError(
        { path: 'golden_cases[0].transcript[3].content', code: 'REQUIRED', message: '' },
        criteria,
      ).what.key,
    ).toBe('calibrationFlow.problems.required.message');
    expect(
      describeBundleError({ path: 'golden_cases', code: 'KEYS_MISMATCH', message: '' }, criteria)
        .where.key,
    ).toBe('calibrationFlow.problems.whereAllCases');
    const unknown = describeBundleError({ path: '', code: 'SOMETHING_NEW', message: '' }, criteria);
    expect(unknown.step).toBe('criteria');
    expect(unknown.what.key).toBe('calibrationFlow.problems.code.INVALID_VALUE');
    expect(
      describeBundleError(
        { path: 'dimensions[0]', code: 'LEVELS_NOT_ORDERED', message: '' },
        criteria,
      ).step,
    ).toBe('levels');
  });
});
