import { describe, expect, it } from 'vitest';

import { VM_URI_SCHEME, vmLaunchUri } from './vm-launch-uri';

describe('vmLaunchUri', () => {
  it('opens the macOS app with the same pairing link', () => {
    expect(vmLaunchUri('tpi-assessment://pair?code=7KQX-M2XP')).toBe(
      `${VM_URI_SCHEME}://pair?code=7KQX-M2XP`,
    );
  });

  it('gives no link when the backend sent none or an unusable one', () => {
    expect(vmLaunchUri(null)).toBeNull();
    expect(vmLaunchUri(undefined)).toBeNull();
    expect(vmLaunchUri('')).toBeNull();
    expect(vmLaunchUri('pair?code=7KQX-M2XP')).toBeNull();
    expect(vmLaunchUri('://pair')).toBeNull();
  });
});
