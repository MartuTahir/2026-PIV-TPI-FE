import { describe, expect, it } from 'vitest';

import { isArcadeCompatible } from './arcade-compatibility';

const choice = (statement: string, options: string[]): { statement: string; payload: unknown } => ({
  statement,
  payload: { options },
});

describe('isArcadeCompatible (D-D)', () => {
  it('accepts a short question with short options', () => {
    expect(isArcadeCompatible(choice('¿Qué es HTTP?', ['Un protocolo', 'Un lenguaje']))).toBe(true);
  });

  it('accepts a very long statement: the arcade dialog scrolls it', () => {
    expect(isArcadeCompatible(choice('a'.repeat(2000), ['sí', 'no']))).toBe(true);
  });

  it('accepts a long option and a statement with many lines', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `línea ${i}`).join('\n');
    expect(isArcadeCompatible(choice(lines, ['b'.repeat(400), 'corta']))).toBe(true);
  });

  it('rejects a question with a code block in the statement', () => {
    expect(isArcadeCompatible(choice('¿Qué imprime?\n```java\nx();\n```', ['1', '2']))).toBe(false);
  });

  it('rejects a question with a code block in an option', () => {
    expect(isArcadeCompatible(choice('¿Cuál?', ['```\nx\n```', 'no']))).toBe(false);
  });

  it('looks for code in the strings of a payload that is not a choice', () => {
    const pairs = { pairs: [{ left: '```\nx\n```', right: 'y' }] };
    expect(isArcadeCompatible({ statement: 'Une', payload: pairs })).toBe(false);
  });

  it('does not count numbers or flags in the payload as text', () => {
    expect(
      isArcadeCompatible({ statement: 'Calculá', payload: { values: { a: 3 }, ok: true } }),
    ).toBe(true);
  });
});
