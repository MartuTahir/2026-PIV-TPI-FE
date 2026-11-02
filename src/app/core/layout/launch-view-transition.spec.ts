import { describe, expect, it, vi } from 'vitest';
import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

import { isIntroToLaunch, isLaunchToAttempt, limitViewTransition } from './launch-view-transition';

/** A root snapshot whose primary children lead to the given path, one segment per level. */
function snapshot(path: string): ActivatedRouteSnapshot {
  const parts = path.split('/').filter(part => part !== '');
  let child: unknown = null;
  for (const part of [...parts].reverse()) {
    child = { url: [{ path: part }], firstChild: child };
  }
  return { url: [], firstChild: child } as unknown as ActivatedRouteSnapshot;
}

describe('launch view transition', () => {
  const intro = snapshot('/courses/c-1/challenges/ch-1/intro');
  const launch = snapshot('/challenges/practical/launch/ch-1');

  it('animates only the introduction to the launch wizard', () => {
    expect(isIntroToLaunch(intro, launch)).toBe(true);
    expect(isIntroToLaunch(launch, snapshot('/challenges/practical/attempts/a-1'))).toBe(false);
    expect(isIntroToLaunch(snapshot('/courses'), launch)).toBe(false);
    expect(isIntroToLaunch(intro, snapshot('/challenges/theoretical/attempts/a-1'))).toBe(false);
  });

  it('skips the transition of every other navigation', () => {
    const skipTransition = vi.fn();
    const info = (from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): ViewTransitionInfo =>
      ({ from, to, transition: { skipTransition } }) as unknown as ViewTransitionInfo;

    limitViewTransition(info(intro, launch));
    expect(skipTransition).not.toHaveBeenCalled();

    limitViewTransition(info(launch, snapshot('/challenges/practical/attempts/a-1')));
    expect(skipTransition).not.toHaveBeenCalled();

    limitViewTransition(info(snapshot('/courses'), snapshot('/challenges/practical/attempts/a-1')));
    expect(skipTransition).toHaveBeenCalledTimes(1);
  });

  it('keeps the wizard in place from the preparing screen to the attempt it created', () => {
    const attempt = snapshot('/challenges/practical/attempts/a-1');
    expect(isLaunchToAttempt(launch, attempt)).toBe(true);
    expect(isLaunchToAttempt(intro, attempt)).toBe(false);
    expect(isLaunchToAttempt(launch, snapshot('/courses'))).toBe(false);
  });
});
