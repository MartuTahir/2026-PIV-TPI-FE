import { parse } from 'yaml';

import { rebalanceProposedWeights } from './grading-yaml.util';

interface Suite {
  id: string;
  points?: number;
}

const yamlOf = (suites: readonly Suite[]): string =>
  `schemaVersion: 1\nprofile: java21-junit\nsuites:\n${suites
    .map(
      s =>
        `  - id: ${s.id}\n${s.points === undefined ? '' : `    points: ${s.points}\n`}    scoring: tests\n`,
    )
    .join('')}`;

const weightsOf = (text: string): number[] =>
  (parse(text, { version: '1.1' }) as { suites: Suite[] }).suites.map(s => s.points ?? 0);

const sum = (values: readonly number[]): number =>
  Math.round(values.reduce((a, b) => a + b, 0) * 100000) / 100000;

describe('rebalanceProposedWeights', () => {
  it('shares 100 equally when the draft had no suites', () => {
    const proposed = yamlOf([{ id: 'web-starter', points: 1 }]);

    const result = rebalanceProposedWeights(null, proposed);

    expect(weightsOf(result)).toEqual([100]);
  });

  it('gives a suite of 100 and one starter a half each', () => {
    const current = yamlOf([{ id: 'a', points: 100 }]);
    const proposed = yamlOf([
      { id: 'a', points: 100 },
      { id: 'web-starter', points: 1 },
    ]);

    expect(weightsOf(rebalanceProposedWeights(current, proposed))).toEqual([50, 50]);
  });

  it('keeps the proportions of three different suites and gives the starter an equal share', () => {
    const before = [
      { id: 'a', points: 50 },
      { id: 'b', points: 30 },
      { id: 'c', points: 20 },
    ];
    const current = yamlOf(before);
    const proposed = yamlOf([...before, { id: 'web-starter', points: 1 }]);

    const weights = weightsOf(rebalanceProposedWeights(current, proposed));

    expect(weights).toEqual([37.5, 22.5, 15, 25]);
    expect(sum(weights)).toBe(100);
  });

  it('gives each of two new starters an equal share and rescales the existing suite', () => {
    const current = yamlOf([{ id: 'a', points: 100 }]);
    const proposed = yamlOf([
      { id: 'a', points: 100 },
      { id: 'x-starter', points: 1 },
      { id: 'y-starter', points: 1 },
    ]);

    const weights = weightsOf(rebalanceProposedWeights(current, proposed));

    expect(weights.slice(1)).toEqual([33.33333, 33.33333]);
    expect(sum(weights)).toBe(100);
  });

  it('shares equally when the previous weights added up to 0', () => {
    const before = [{ id: 'a', points: 0 }, { id: 'b' }];
    const proposed = yamlOf([...before, { id: 'web-starter', points: 1 }]);

    const weights = weightsOf(rebalanceProposedWeights(yamlOf(before), proposed));

    expect(weights.slice(0, 2)).toEqual([33.33333, 33.33333]);
    expect(sum(weights)).toBe(100);
  });

  it('applies the same rule when the previous weights did not add up to 100', () => {
    const before = [
      { id: 'a', points: 40 },
      { id: 'b', points: 20 },
    ];
    const proposed = yamlOf([...before, { id: 'web-starter', points: 1 }]);

    const weights = weightsOf(rebalanceProposedWeights(yamlOf(before), proposed));

    expect(weights).toEqual([44.44445, 22.22222, 33.33333]);
    expect(sum(weights)).toBe(100);
  });

  it('sums exactly 100 whatever the number of suites', () => {
    for (let existing = 1; existing <= 12; existing++) {
      const before = Array.from({ length: existing }, (_, i) => ({
        id: `s${i}`,
        points: i + 1.5,
      }));
      const proposed = yamlOf([...before, { id: 'new-starter', points: 1 }]);

      const weights = weightsOf(rebalanceProposedWeights(yamlOf(before), proposed));

      expect(sum(weights)).toBe(100);
    }
  });

  it('leaves the file as it is when the proposal adds no suite', () => {
    const current = yamlOf([{ id: 'a', points: 60 }]);

    expect(rebalanceProposedWeights(current, current)).toBe(current);
  });

  it('leaves the file as it is when it cannot be read', () => {
    expect(rebalanceProposedWeights('suites: []', 'suites: [unclosed')).toBe('suites: [unclosed');
  });

  it('keeps every other line of the file', () => {
    const proposed = `# header\nschemaVersion: 1\nprofile: java21-junit\nlimits:\n  timeoutSec: 20\n${yamlOf([{ id: 'web-starter', points: 1 }]).split('suites:')[1] ? 'suites:' + yamlOf([{ id: 'web-starter', points: 1 }]).split('suites:')[1] : ''}`;

    const result = rebalanceProposedWeights(null, proposed);

    expect(result).toContain('# header');
    expect(result).toContain('limits:\n  timeoutSec: 20');
    expect(result).toContain('points: 100');
  });
});
