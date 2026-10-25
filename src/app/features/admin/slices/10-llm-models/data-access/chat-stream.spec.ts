import { parseSse } from './chat-stream';

describe('parseSse', () => {
  it('keepsTheLineBreaksOfAMultiLineAnswer', () => {
    // Spring writes every newline of the provider text as its own `data:` field.
    const parsed = parseSse('event:delta\ndata:Hola\ndata:\ndata:mundo\n\nevent:done\ndata:\n\n');

    expect(parsed.events).toEqual([{ type: 'delta', text: 'Hola\n\nmundo' }, { type: 'done' }]);
    expect(parsed.rest).toBe('');
  });

  it('waitsForTheBlankLineThatEndsAnEvent', () => {
    const first = parseSse('event:delta\ndata:Ho');
    expect(first.events).toEqual([]);
    expect(first.rest).toBe('event:delta\ndata:Ho');

    const second = parseSse(`${first.rest}la\n\n`);
    expect(second.events).toEqual([{ type: 'delta', text: 'Hola' }]);
    expect(second.rest).toBe('');
  });

  it('ignoresCommentsAndUnknownEvents', () => {
    const parsed = parseSse(': keep-alive\n\nevent:ping\ndata:1\n\nevent:delta\ndata:Hola\n\n');

    expect(parsed.events).toEqual([{ type: 'delta', text: 'Hola' }]);
  });

  it('keepsTheTextAfterABlankLineInsideADelta', () => {
    // The provider text is written verbatim in one `data:` field: a blank line inside it arrives
    // as a block with no fields of its own, and it is still part of the answer.
    const parsed = parseSse('event:delta\ndata:Hola\n\nmundo\n\nevent:done\ndata:\n\n');

    expect(parsed.events).toEqual([
      { type: 'delta', text: 'Hola' },
      { type: 'delta', text: '\n\nmundo' },
      { type: 'done' },
    ]);
  });

  it('keepsTheTextThatContinuesADeltaFromThePreviousChunk', () => {
    const first = parseSse('event:delta\ndata:Hola\n\n');
    expect(first.lastType).toBe('delta');

    // A chunk boundary can fall right where the text had its blank line.
    const second = parseSse('mundo\n\n', first.lastType);

    expect(second.events).toEqual([{ type: 'delta', text: '\n\nmundo' }]);
  });

  it('doesNotTurnTextAfterTheEndOfTheStreamIntoAnAnswer', () => {
    const parsed = parseSse('event:done\ndata:\n\nmundo\n\n');

    expect(parsed.events).toEqual([{ type: 'done' }]);
  });

  it('dropsTheCommentsMixedWithTheTextOfAContinuation', () => {
    const parsed = parseSse(
      'event:delta\ndata:Hola\n\nmundo\n: keep-alive\n\nevent:done\ndata:\n\n',
    );

    expect(parsed.events).toEqual([
      { type: 'delta', text: 'Hola' },
      { type: 'delta', text: '\n\nmundo' },
      { type: 'done' },
    ]);
  });

  it('readsTheTokenUsageOnlyWhenTheDoneEventCarriesIt', () => {
    expect(parseSse('event:done\ndata:\n\n').events).toEqual([{ type: 'done' }]);
    expect(parseSse('event:done\ndata:{"input_tokens":3,"output_tokens":2}\n\n').events).toEqual([
      { type: 'done', tokens: { inputTokens: 3, outputTokens: 2 } },
    ]);
  });
});
