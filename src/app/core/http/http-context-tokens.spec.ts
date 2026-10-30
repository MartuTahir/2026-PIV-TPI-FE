import { HttpContext } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST, skipErrorToast } from './http-context-tokens';

describe('http-context-tokens', () => {
  it('marks SKIP_ERROR_TOAST as true by default in skipErrorToast', () => {
    const context = skipErrorToast();
    expect(context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('produces a new HttpContext instance each time by default', () => {
    const first = skipErrorToast();
    const second = skipErrorToast();
    expect(first).not.toBe(second);
  });

  it('sets SKIP_ERROR_TOAST on an existing HttpContext if provided', () => {
    const existing = new HttpContext();
    const result = skipErrorToast(existing);
    expect(result).toBe(existing);
    expect(result.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
