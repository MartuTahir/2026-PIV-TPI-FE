import { TestCard } from '../cards/test-card.model';

import { DryRunResult } from './dry-run.models';
import { joinSuites } from './join-suites';

function card(id: string, name: string): TestCard {
  return {
    uid: `uid-${id}`,
    typeId: 'class',
    name,
    id,
    idEdited: false,
    points: 10,
    scoring: 'proportional',
    visibility: 'tests',
    className: 'com.acme.Foo',
    methods: [],
    collapsed: false,
  };
}

const COMPLETED: DryRunResult = {
  dryRunId: 'run-1',
  status: 'COMPLETED',
  configSha256: 'abc',
  createdAt: '2026-10-20T10:00:00Z',
  completedAt: '2026-10-20T10:00:09Z',
  score: { earned: 70, max: 100 },
  compilation: { status: 'OK' },
  suites: [
    {
      id: 'basicas',
      status: 'COMPLETED',
      score: { earned: 30, max: 40 },
      passedTests: 3,
      totalTests: 4,
    },
    { id: 'borrada', status: 'ERROR' },
  ],
  tests: [
    {
      suite: 'basicas',
      className: 'com.acme.FooTest',
      methodName: 'a',
      tags: [],
      status: 'PASSED',
    },
    {
      suite: 'basicas',
      className: 'com.acme.FooTest',
      methodName: 'b',
      tags: [],
      status: 'FAILED',
    },
    { suite: 'borrada', className: 'com.acme.BarTest', methodName: 'c', tags: [], status: 'ERROR' },
  ],
};

describe('joinSuites', () => {
  it('mapsPointsAndTestsPerSuite', () => {
    const [first] = joinSuites(COMPLETED, [card('basicas', 'Casos básicos')]);

    expect(first).toEqual({
      id: 'basicas',
      name: 'Casos básicos',
      status: 'COMPLETED',
      earned: 30,
      max: 40,
      passedTests: 3,
      totalTests: 4,
      tests: [
        { name: 'com.acme.FooTest#a', status: 'PASSED' },
        { name: 'com.acme.FooTest#b', status: 'FAILED' },
      ],
    });
  });

  it('keepsSuitesMissingFromTheForm', () => {
    const suites = joinSuites(COMPLETED, [card('basicas', 'Casos básicos')]);

    expect(suites[1]).toEqual({
      id: 'borrada',
      // The suite id is never used as its name (UUID-009): the screen labels it.
      name: null,
      status: 'ERROR',
      earned: null,
      max: null,
      passedTests: null,
      totalTests: null,
      tests: [{ name: 'com.acme.BarTest#c', status: 'ERROR' }],
    });
  });

  it('returnsNoSuitesWhenTheResultHasNone', () => {
    expect(joinSuites({ ...COMPLETED, suites: undefined, tests: undefined }, [])).toEqual([]);
  });

  it('neverUsesTheSuiteIdAsItsName', () => {
    const suites = joinSuites(COMPLETED, []);

    expect(suites.map(suite => suite.name)).toEqual([null, null]);
    expect(suites.map(suite => suite.id)).toEqual(['basicas', 'borrada']);
  });

  it('treatsABlankCardNameAsMissing', () => {
    const [first] = joinSuites(COMPLETED, [card('basicas', '   ')]);

    expect(first.name).toBeNull();
  });

  it('trimsTheCardName', () => {
    const [first] = joinSuites(COMPLETED, [card('basicas', '  Casos básicos  ')]);

    expect(first.name).toBe('Casos básicos');
  });

  it('namesEachSuiteByItsOwnCard', () => {
    const suites = joinSuites(COMPLETED, [
      card('borrada', 'Casos borde'),
      card('basicas', 'Casos básicos'),
    ]);

    expect(suites.map(suite => suite.name)).toEqual(['Casos básicos', 'Casos borde']);
  });
});
