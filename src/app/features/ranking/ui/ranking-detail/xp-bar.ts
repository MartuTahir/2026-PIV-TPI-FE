/** XP that completes one level of the ranking HUD. */
const XP_PER_LEVEL = 700;

/** Share of the current level already earned, as a whole percentage (0..100). */
export function xpLevelPct(xpTotal: number): number {
  return Math.round(((xpTotal % XP_PER_LEVEL) / XP_PER_LEVEL) * 100);
}

/**
 * Transform of the cover that hides the unearned part of the XP track. Sliding the cover
 * right reveals the earned share without moving or scaling the striped track behind it.
 */
export function xpBarMaskTransform(xpTotal: number): string {
  return `translateX(${xpLevelPct(xpTotal)}%)`;
}
