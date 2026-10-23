import { describe, expect, it } from 'vitest';

import { BugFixBaseline } from './challenge-authoring.models';
import { bugFixTestMarks } from './bug-fix-test-marks';

const PATH = 'tests/src/test/java/ar/edu/utn/hidden/MainTest.java';
const LABELS = { failing: 'Detecta el bug', passing: 'Ya pasa' };

const SOURCE = [
  'package ar.edu.utn.hidden;', // 1
  '', // 2
  'class MainTest {', // 3
  '', // 4
  '    @Test', // 5
  '    void sumAddsEveryValue() {', // 6
  '        assertEquals(6, Main.sum(new int[] {1, 2, 3}));', // 7
  '    }', // 8
  '', // 9
  '    @Test', // 10
  '    @DisplayName("negatives")', // 11
  '    void maxOfNegativeValues() {', // 12
  '        if (true) {', // 13
  '            assertEquals(-2, Main.max(new int[] {-5, -2}));', // 14
  '        }', // 15
  '    }', // 16
  '}', // 17
].join('\n');

const run = (failing: string[], passing: string[]): BugFixBaseline => ({
  baselineId: 'run-1',
  status: 'READY',
  templateCommitSha: 'a'.repeat(40),
  testsCommitSha: 'b'.repeat(40),
  failingTests: failing,
  passingTests: passing,
  reason: null,
  requestedAt: '2026-10-20T12:00:00Z',
  completedAt: null,
});

describe('bugFixTestMarks', () => {
  it('groups repeated and parameterized outcomes on one span, preferring a failure', () => {
    const marks = bugFixTestMarks(
      PATH,
      SOURCE,
      run(
        ['ar.edu.utn.hidden.MainTest#sumAddsEveryValue(int)[2]'],
        [
          'ar.edu.utn.hidden.MainTest#sumAddsEveryValue(int)[1]',
          'ar.edu.utn.hidden.MainTest#sumAddsEveryValue(int)[3]',
          'ar.edu.utn.hidden.MainTest#maxOfNegativeValues()[1]',
          'ar.edu.utn.hidden.MainTest#maxOfNegativeValues()[2]',
        ],
      ),
      LABELS,
    );

    expect(marks).toEqual([
      { from: 5, to: 8, label: LABELS.failing, tone: 'danger' },
      { from: 10, to: 16, label: LABELS.passing, tone: 'success' },
    ]);
  });
  it('marks each test method of the file red or green, annotations and body included', () => {
    const marks = bugFixTestMarks(
      PATH,
      SOURCE,
      run(
        ['ar.edu.utn.hidden.MainTest#maxOfNegativeValues'],
        ['ar.edu.utn.hidden.MainTest#sumAddsEveryValue'],
      ),
      LABELS,
    );

    expect(marks).toEqual([
      { from: 5, to: 8, label: 'Ya pasa', tone: 'success' },
      { from: 10, to: 16, label: 'Detecta el bug', tone: 'danger' },
    ]);
  });

  it('reads the method names JUnit reports with parameters or indices', () => {
    const marks = bugFixTestMarks(
      PATH,
      SOURCE,
      run(
        [
          'ar.edu.utn.hidden.MainTest#maxOfNegativeValues()',
          'ar.edu.utn.hidden.MainTest#sumAddsEveryValue(int)[2]',
        ],
        [],
      ),
      LABELS,
    );

    expect(marks.map(mark => mark.from)).toEqual([5, 10]);
  });

  it('places a nested test class in the file of its outer class', () => {
    const marks = bugFixTestMarks(
      PATH,
      SOURCE,
      run(['ar.edu.utn.hidden.MainTest$Nested#sumAddsEveryValue'], []),
      LABELS,
    );

    expect(marks).toHaveLength(1);
  });

  it('skips the tests of other files and the methods it cannot find', () => {
    expect(
      bugFixTestMarks(
        PATH,
        SOURCE,
        run(
          ['ar.edu.utn.hidden.OtherTest#maxOfNegativeValues', 'ar.edu.utn.hidden.MainTest#gone'],
          [],
        ),
        LABELS,
      ),
    ).toEqual([]);
    expect(
      bugFixTestMarks(PATH, SOURCE, run(['no-method', 'ar.edu.utn.hidden.MainTest#'], []), LABELS),
    ).toEqual([]);
  });

  it('marks nothing without a run, a path or a Java file', () => {
    const baseline = run(['ar.edu.utn.hidden.MainTest#maxOfNegativeValues'], []);

    expect(bugFixTestMarks(PATH, SOURCE, null, LABELS)).toEqual([]);
    expect(bugFixTestMarks(null, SOURCE, baseline, LABELS)).toEqual([]);
    expect(bugFixTestMarks('README.md', SOURCE, baseline, LABELS)).toEqual([]);
  });

  it('marks only the declaration line of a method whose body is not closed yet', () => {
    const marks = bugFixTestMarks(
      PATH,
      'class MainTest {\n    void maxOfNegativeValues() {\n        assertEquals(1, 1);',
      run(['ar.edu.utn.hidden.MainTest#maxOfNegativeValues'], []),
      LABELS,
    );

    expect(marks).toEqual([{ from: 2, to: 2, label: 'Detecta el bug', tone: 'danger' }]);
  });

  it('marks the declaration of the test, not an earlier call with the same name', () => {
    const source = [
      'class CalcTest {', // 1
      '    private final Calc calc = new Calc();', // 2
      '    private int total() {', // 3
      '        return add(calc.add(1, 2));', // 4
      '    }', // 5
      '    @Test', // 6
      '    void add() {', // 7
      '        assertEquals(3, calc.add(1, 2));', // 8
      '    }', // 9
      '}', // 10
    ].join('\n');

    const marks = bugFixTestMarks(
      'tests/src/test/java/CalcTest.java',
      source,
      run(['CalcTest#add'], []),
      LABELS,
    );

    expect(marks).toEqual([{ from: 6, to: 9, label: 'Detecta el bug', tone: 'danger' }]);
  });

  it('prefers the method annotated as a test over a helper with the same name', () => {
    const source = [
      'class CalcTest {', // 1
      '    static int add(int a) {', // 2
      '        return a;', // 3
      '    }', // 4
      '    @Test', // 5
      '    void add() {', // 6
      '    }', // 7
      '}', // 8
    ].join('\n');

    const marks = bugFixTestMarks(
      'tests/src/test/java/CalcTest.java',
      source,
      run([], ['CalcTest#add']),
      LABELS,
    );

    expect(marks.map(mark => [mark.from, mark.to])).toEqual([[5, 7]]);
  });

  it('ignores braces inside strings, characters and comments', () => {
    const source = [
      'class CalcTest {', // 1
      '    @Test', // 2
      '    void braces() {', // 3
      '        String open = "{ \\" {";', // 4
      "        char close = '}';", // 5
      '        // }', // 6
      '        /* { */', // 7
      '        /*', // 8
      '          }', // 9
      '        */', // 10
      '    }', // 11
      '    void after() {', // 12
      '    }', // 13
      '}', // 14
    ].join('\n');

    const marks = bugFixTestMarks(
      'tests/src/test/java/CalcTest.java',
      source,
      run(['CalcTest#braces'], []),
      LABELS,
    );

    expect(marks.map(mark => [mark.from, mark.to])).toEqual([[2, 11]]);
  });
});
