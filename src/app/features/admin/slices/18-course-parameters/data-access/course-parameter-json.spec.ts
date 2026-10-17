import { describe, expect, it } from 'vitest';

import { parseJsonValue, stringifyValue } from './course-parameter-json';

describe('course parameter JSON', () => {
  it('writes a value indented, and an unset one as empty text', () => {
    expect(stringifyValue({ initial_lives: 3 })).toBe('{\n  "initial_lives": 3\n}');
    expect(stringifyValue(5)).toBe('5');
    expect(stringifyValue(undefined)).toBe('');
  });

  it('reads an object with the same kind as the current value, keeping its keys', () => {
    expect(parseJsonValue('{"initial_lives": 5, "max_lives": 6}', { initial_lives: 3 })).toEqual({
      ok: true,
      value: { initial_lives: 5, max_lives: 6 },
    });
  });

  it('reads a number, a text and a list when the current value has that kind', () => {
    expect(parseJsonValue('7', 3)).toEqual({ ok: true, value: 7 });
    expect(parseJsonValue('"mensual"', 'anual')).toEqual({ ok: true, value: 'mensual' });
    expect(parseJsonValue('[1,2]', [3])).toEqual({ ok: true, value: [1, 2] });
  });

  it('reports a syntax problem with its detail', () => {
    const result = parseJsonValue('{"a": ', { a: 1 });

    expect(result).toMatchObject({ ok: false, reason: 'syntax' });
    expect(result.ok === false && result.reason === 'syntax' && result.detail).not.toBe('');
  });

  it('treats empty text as a syntax problem', () => {
    expect(parseJsonValue('', 3)).toMatchObject({ ok: false, reason: 'syntax' });
  });

  it.each([
    ['a number for an object', '5', { a: 1 }],
    ['a list for an object', '[1]', { a: 1 }],
    ['an object for a list', '{"a":1}', [1]],
    ['a text for a number', '"3"', 3],
    ['null for a number', 'null', 3],
  ])('rejects %s', (_label, text, current) => {
    expect(parseJsonValue(text, current)).toEqual({ ok: false, reason: 'type' });
  });
});
