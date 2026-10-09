import { describe, expect, it } from 'vitest';

import { xpBarMaskTransform, xpLevelPct } from './xp-bar';

describe('XP bar of the ranking detail', () => {
  it('measures progress inside the current level, not over the total XP', () => {
    expect(xpLevelPct(0)).toBe(0);
    expect(xpLevelPct(350)).toBe(50);
    // 1050 XP is one full level plus half of the next one.
    expect(xpLevelPct(1050)).toBe(50);
  });

  it('rounds to a whole percentage', () => {
    expect(xpLevelPct(1)).toBe(0);
    expect(xpLevelPct(699)).toBe(100);
  });

  it('keeps the track fully covered at the start of a level', () => {
    expect(xpBarMaskTransform(0)).toBe('translateX(0%)');
    expect(xpBarMaskTransform(700)).toBe('translateX(0%)');
  });

  it('slides the cover by the earned share so the stripes never move or stretch', () => {
    expect(xpBarMaskTransform(350)).toBe('translateX(50%)');
    expect(xpBarMaskTransform(1050)).toBe('translateX(50%)');
  });
});
