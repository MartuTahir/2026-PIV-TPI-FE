/**
 * Which desktop app the student opens the attempt with: the container app (Windows and Linux, the
 * Docker commands) or the microVM app (macOS, no Docker).
 */
export type LaunchRuntime = 'container' | 'vm';

/** Every runtime the page offers, in the order it shows them. */
export const LAUNCH_RUNTIMES: readonly LaunchRuntime[] = ['vm', 'container'];

/**
 * The runtime that fits the student's computer: the microVM app on a Mac, the container app anywhere
 * else. It is only the preselected option, the student can always change it.
 * @param platform the browser's platform string (`navigator.platform`), possibly empty
 * @returns the runtime to preselect
 */
export function detectLaunchRuntime(platform: string | undefined): LaunchRuntime {
  return /mac/i.test(platform ?? '') ? 'vm' : 'container';
}
