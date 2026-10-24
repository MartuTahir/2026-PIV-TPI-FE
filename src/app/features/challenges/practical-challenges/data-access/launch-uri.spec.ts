import { describe, expect, it } from 'vitest';

import { VM_OPEN_URI } from './launch-uri';

describe('VM_OPEN_URI', () => {
  it('opens the microVM app without carrying a pairing code', () => {
    expect(VM_OPEN_URI).toBe('tpi-assessment-vm://open');
    expect(VM_OPEN_URI).not.toContain('code');
  });
});
