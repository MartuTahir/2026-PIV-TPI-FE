import { describe, expect, it } from 'vitest';

import { LAUNCH_RUNTIMES, detectLaunchRuntime } from './launch-runtime';

describe('detectLaunchRuntime', () => {
  it('preselects the microVM app on a Mac', () => {
    expect(detectLaunchRuntime('MacIntel')).toBe('vm');
    expect(detectLaunchRuntime('macOS')).toBe('vm');
  });

  it('preselects the container app on Windows, Linux and when the platform is unknown', () => {
    expect(detectLaunchRuntime('Win32')).toBe('container');
    expect(detectLaunchRuntime('Linux x86_64')).toBe('container');
    expect(detectLaunchRuntime('')).toBe('container');
    expect(detectLaunchRuntime(undefined)).toBe('container');
  });

  it('offers both runtimes', () => {
    expect([...LAUNCH_RUNTIMES].sort()).toEqual(['container', 'vm']);
  });
});
