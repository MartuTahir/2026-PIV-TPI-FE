import { describe, expect, it } from 'vitest';

import {
  MAX_ARCADE_LINES,
  MAX_ARCADE_OPTION_CHARS,
  MAX_ARCADE_STATEMENT_CHARS,
  isArcadeCompatible,
} from './arcade-compatibility';

const choice = (statement: string, options: string[]): { statement: string; payload: unknown } => ({
  statement,
  payload: { options },
});

describe('isArcadeCompatible (D-D)', () => {
  it('accepts a short question with short options', () => {
    expect(isArcadeCompatible(choice('¿Qué es HTTP?', ['Un protocolo', 'Un lenguaje']))).toBe(true);
  });

  it('accepts a statement right at the character limit', () => {
    const statement = 'a'.repeat(MAX_ARCADE_STATEMENT_CHARS);
    expect(isArcadeCompatible(choice(statement, ['sí', 'no']))).toBe(true);
  });

  it('rejects a statement one character over the limit', () => {
    const statement = 'a'.repeat(MAX_ARCADE_STATEMENT_CHARS + 1);
    expect(isArcadeCompatible(choice(statement, ['sí', 'no']))).toBe(false);
  });

  it('rejects an option longer than the option limit', () => {
    const long = 'b'.repeat(MAX_ARCADE_OPTION_CHARS + 1);
    expect(isArcadeCompatible(choice('¿Cuál?', ['corta', long]))).toBe(false);
  });

  it('rejects a question with a code block in the statement', () => {
    expect(isArcadeCompatible(choice('¿Qué imprime?\n```java\nx();\n```', ['1', '2']))).toBe(false);
  });

  it('rejects a question with a code block in an option', () => {
    expect(isArcadeCompatible(choice('¿Cuál?', ['```\nx\n```', 'no']))).toBe(false);
  });

  it('rejects a question with too many lines across the statement and the options', () => {
    const statement = Array.from({ length: MAX_ARCADE_LINES }, (_, i) => `línea ${i}`).join('\n');
    expect(isArcadeCompatible(choice(statement, ['sí']))).toBe(false);
    expect(isArcadeCompatible(choice(statement.split('\n').slice(1).join('\n'), ['sí']))).toBe(
      true,
    );
  });

  it('measures the strings of a payload that is not a choice', () => {
    const pairs = { pairs: [{ left: 'x'.repeat(MAX_ARCADE_OPTION_CHARS + 1), right: 'y' }] };
    expect(isArcadeCompatible({ statement: 'Une', payload: pairs })).toBe(false);
  });

  it('does not count numbers or flags in the payload as text', () => {
    expect(
      isArcadeCompatible({ statement: 'Calculá', payload: { values: { a: 3 }, ok: true } }),
    ).toBe(true);
  });
});
