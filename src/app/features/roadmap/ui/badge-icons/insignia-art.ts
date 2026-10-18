import type { InsigniaKind } from '@2026-p4-fe/ui';

import { BADGE_ICONS } from './badge-icons';
import { GENERIC_ICONS } from './generic-icons';

// Closest `GenericInsigniaIcon` art for each badge icon code (badge-icons.ts + generic-icons.ts).
// The UI kit only draws 8 arts, so several codes share one; the catalog picker still shows the
// original pixel icon.
const ART: Record<string, InsigniaKind> = {
  badge_perfect_section: 'shield',
  badge_first_try: 'target',
  badge_second_chance: 'heart',
  badge_milestone_xp_bronze: 'trophy',
  badge_milestone_xp_silver: 'trophy',
  badge_milestone_xp_gold: 'trophy',
  badge_level_up: 'up',
  badge_elite_zone: 'crown',
  badge_first_steps: 'flag',
  badge_explorer: 'flag',
  badge_marathon: 'bolt',
  badge_pioneer: 'flag',
  badge_boss: 'crown',
  badge_event: 'bolt',
  generic_star: 'trophy',
  generic_gem: 'crown',
  generic_sword: 'shield',
  generic_book: 'target',
  generic_lightning: 'bolt',
  generic_medal: 'trophy',
  generic_key: 'shield',
  generic_skull: 'target',
};

/** Art for a badge code; codes arrive in either case from the backend. Unknown codes get a shield. */
export function insigniaArtOf(code: string | undefined): InsigniaKind {
  return ART[code?.toLowerCase() ?? ''] ?? 'shield';
}

/** Index of the main fill in the pixel icons' palette (1 is the outline). */
const MAIN_FILL = 2;

/**
 * Main color of a badge's own pixel icon, the one the catalog draws. The kit only has 8 arts, so
 * badges that share one (bronze, silver and gold milestones are all a trophy) are told apart by
 * this color, as in the catalog.
 * @param code badge icon code, in either case
 * @returns the color, or undefined for the kit's default accent
 */
export function insigniaColorOf(code: string | undefined): string | undefined {
  const key = code?.toLowerCase() ?? '';
  return (BADGE_ICONS[key] ?? GENERIC_ICONS[key])?.colors[MAIN_FILL];
}
