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

  it('readsTheTokenUsageOnlyWhenTheDoneEventCarriesIt', () => {
    expect(parseSse('event:done\ndata:\n\n').events).toEqual([{ type: 'done' }]);
    expect(parseSse('event:done\ndata:{"input_tokens":3,"output_tokens":2}\n\n').events).toEqual([
      { type: 'done', tokens: { inputTokens: 3, outputTokens: 2 } },
    ]);
  });
});
