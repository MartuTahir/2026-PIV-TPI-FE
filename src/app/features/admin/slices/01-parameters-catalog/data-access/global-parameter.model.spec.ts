import { describe, expect, it } from 'vitest';

import { isDynamicParameterKey } from './global-parameter.model';

describe('isDynamicParameterKey', () => {
  it('is false for the reserved PAR and SYS keys', () => {
    expect(isDynamicParameterKey('PAR-12')).toBe(false);
    expect(isDynamicParameterKey('SYS-01')).toBe(false);
  });

  it('is true for a key a team or an administrator created', () => {
    expect(isDynamicParameterKey('t10.unit.characters_limit')).toBe(true);
    expect(isDynamicParameterKey('custom-key')).toBe(true);
  });

  it('is case sensitive: the reserved prefixes are upper case', () => {
    expect(isDynamicParameterKey('par-12')).toBe(true);
  });
});
