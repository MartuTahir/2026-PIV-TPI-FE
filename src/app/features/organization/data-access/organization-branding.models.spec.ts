import { describe, expect, it } from 'vitest';

import { logoUrlProblem } from './organization-branding.models';

describe('logoUrlProblem', () => {
  it('accepts empty and https URLs', () => {
    expect(logoUrlProblem('')).toBeNull();
    expect(logoUrlProblem('  ')).toBeNull();
    expect(logoUrlProblem('https://cdn.example.com/a.png')).toBeNull();
  });

  it('rejects http, javascript and malformed URLs', () => {
    expect(logoUrlProblem('http://cdn.example.com/a.png')).toBe('invalid');
    expect(logoUrlProblem('javascript:alert(1)')).toBe('invalid');
    expect(logoUrlProblem('data:image/png;base64,AAAA')).toBe('invalid');
    expect(logoUrlProblem('not a url')).toBe('invalid');
  });

  it('rejects URLs over 2048 characters', () => {
    expect(logoUrlProblem(`https://example.com/${'a'.repeat(2048)}`)).toBe('tooLong');
  });
});
