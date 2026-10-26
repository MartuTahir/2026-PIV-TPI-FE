import { describe, expect, it } from 'vitest';

import type { BreakdownRow } from './attempt-feedback.rules';
import { breakdownRowName, humanizeCriterionId } from './breakdown-row-name';

const row = (patch: Partial<BreakdownRow>): BreakdownRow =>
  ({ id: 'x', label: null, ...patch }) as BreakdownRow;

const dimensionName = (dimension: string): string => `dim:${dimension}`;

describe('breakdownRowName', () => {
  it('keeps a name somebody gave the row', () => {
    expect(breakdownRowName(row({ id: 'quality', label: 'Calidad' }), dimensionName)).toBe(
      'Calidad',
    );
  });

  it('names an engine dimension row through the dictionary', () => {
    expect(breakdownRowName(row({ id: 'STYLE', dimension: 'STYLE' }), dimensionName)).toBe(
      'dim:STYLE',
    );
  });

  it('names a plan item that is an engine dimension through the dictionary', () => {
    expect(breakdownRowName(row({ id: 'correctness', label: 'correctness' }), dimensionName)).toBe(
      'dim:CORRECTNESS',
    );
  });

  it('says any other bare id in words', () => {
    expect(
      breakdownRowName(
        row({ id: 'inheritance_polymorphism', label: 'inheritance_polymorphism' }),
        dimensionName,
      ),
    ).toBe('Inheritance polymorphism');
  });
});

describe('humanizeCriterionId', () => {
  it('turns separators into spaces and capitalizes the first word', () => {
    expect(humanizeCriterionId('short_functions')).toBe('Short functions');
    expect(humanizeCriterionId('quiero-queque')).toBe('Quiero queque');
    expect(humanizeCriterionId('')).toBe('');
  });
});
