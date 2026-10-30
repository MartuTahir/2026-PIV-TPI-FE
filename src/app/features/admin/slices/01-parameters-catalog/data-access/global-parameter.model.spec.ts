import { describe, expect, it } from 'vitest';

import { isDynamicParameterKey } from './global-parameter.model';

describe('isDynamicParameterKey', () => {
  it('isDynamicParameterKey_reservedParOrSysPrefix_returnsFalse', () => {
    // GIVEN
    const parKey = 'PAR-12';
    const sysKey = 'SYS-01';

    // WHEN
    const parResult = isDynamicParameterKey(parKey);
    const sysResult = isDynamicParameterKey(sysKey);

    // THEN
    expect(parResult).toBe(false);
    expect(sysResult).toBe(false);
  });

  it('isDynamicParameterKey_customKey_returnsTrue', () => {
    // GIVEN
    const microserviceKey = 't10.unit.characters_limit';
    const customKey = 'custom-key';

    // WHEN
    const microserviceResult = isDynamicParameterKey(microserviceKey);
    const customResult = isDynamicParameterKey(customKey);

    // THEN
    expect(microserviceResult).toBe(true);
    expect(customResult).toBe(true);
  });

  it('isDynamicParameterKey_lowercaseReservedPrefix_returnsTrue', () => {
    // GIVEN
    const lowercaseKey = 'par-12';

    // WHEN
    const result = isDynamicParameterKey(lowercaseKey);

    // THEN
    expect(result).toBe(true);
  });

  it('isDynamicParameterKey_nullUndefinedOrEmpty_returnsFalseDefensively', () => {
    // GIVEN
    const nullKey = null;
    const undefinedKey = undefined;
    const emptyKey = '   ';

    // WHEN / THEN
    expect(isDynamicParameterKey(nullKey)).toBe(false);
    expect(isDynamicParameterKey(undefinedKey)).toBe(false);
    expect(isDynamicParameterKey(emptyKey)).toBe(false);
  });
});
