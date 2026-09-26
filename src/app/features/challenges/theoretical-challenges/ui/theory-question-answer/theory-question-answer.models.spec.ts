import {
  currentOrder,
  isAnswerable,
  matchedRight,
  move,
  withGap,
  withPair,
} from './theory-question-answer.models';

describe('theory-question-answer models', () => {
  it('answers every bank type but not CLOZE yet', () => {
    expect(isAnswerable('MULTIPLE_CHOICE')).toBe(true);
    expect(isAnswerable('RANDOM_MATCHING')).toBe(true);
    expect(isAnswerable('CLOZE')).toBe(false);
  });

  it('keeps a saved order only when it has every element', () => {
    expect(currentOrder({ order: ['b', 'a'] }, ['a', 'b'])).toEqual(['b', 'a']);
    expect(currentOrder({ order: ['b'] }, ['a', 'b'])).toEqual(['a', 'b']);
    expect(currentOrder(undefined, ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('moves an element without going out of range', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('builds matching pairs, replacing and removing by left element', () => {
    let response: unknown = undefined;
    response = withPair(response, 'Java', 'JVM');
    response = withPair(response, 'C#', 'CLR');
    response = withPair(response, 'Java', 'GraalVM');
    expect(matchedRight(response, 'Java')).toBe('GraalVM');
    expect(matchedRight(response, 'C#')).toBe('CLR');
    response = withPair(response, 'C#', '');
    expect(response).toEqual({ pairs: [{ left: 'Java', right: 'GraalVM' }] });
  });

  it('fills unchosen gaps with -1, the index the corrector never matches', () => {
    expect(withGap(undefined, 3, 1, 2)).toEqual({ selectedIndexes: [-1, 2, -1] });
    expect(withGap({ selectedIndexes: [0, 2, -1] }, 3, 2, 1)).toEqual({
      selectedIndexes: [0, 2, 1],
    });
  });
});
