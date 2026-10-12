import { Spot } from './walkway-stations';

/**
 * Pure geometry of the walkway: where the characters, spots and door stand on
 * the line, how far the player may walk and what they stand next to. No signals
 * and no camera here, so the same rules can draw the line, a tower or rooms.
 */

/** Where the player starts, in world pixels: far enough for the whole sprite to show. */
export const START_X = 160;

/** How close the player has to be to talk to a character or use the door. */
export const TALK_RANGE = 80;

/** Empty floor after the door, so the camera never shows the end of the world. */
export const WORLD_TAIL = 240;

/** Whether the player can go back to a character already answered. */
export type WalkNavigation = 'FREE' | 'FORWARD_ONLY';

/**
 * The fixed positions of a walkway, in world pixels: where each character
 * stands with the door last, the gap between spots, and how many spots each
 * question has.
 */
export interface WalkLayout {
  slots: readonly number[];
  spotGap: number;
  spotCounts: readonly number[];
}

/**
 * Where each character stands, and the exit last: one spacing after the
 * previous character, plus the room its spots take, if it has any.
 * @param spacing the distance between two characters
 * @param spotGap the distance between two spots
 * @param spotCounts the number of spots of each question, from 0
 * @returns the x position of each character, then of the door
 */
export function walkwaySlots(
  spacing: number,
  spotGap: number,
  spotCounts: readonly number[],
): number[] {
  const xs = [START_X + spacing];
  for (const spots of spotCounts) {
    xs.push(xs[xs.length - 1] + spacing + spots * spotGap);
  }
  return xs;
}

/**
 * Where a character stands.
 * @param layout the walkway
 * @param index the question, from 0; the door is the last index
 * @returns the x position in world pixels
 */
export function npcXAt(layout: WalkLayout, index: number): number {
  return layout.slots[index];
}

/**
 * Where a spot stands: one spot gap after its character, and one more for each
 * spot before it.
 * @param layout the walkway
 * @param index the question, from 0
 * @param spot the spot, from 0
 * @returns the x position in world pixels
 */
export function spotXAt(layout: WalkLayout, index: number, spot: number): number {
  return npcXAt(layout, index) + (spot + 1) * layout.spotGap;
}

/**
 * The end of the world: the door plus the empty tail after it.
 * @param doorX where the door stands
 * @returns the width of the world in pixels
 */
export function worldWidthFor(doorX: number): number {
  return doorX + WORLD_TAIL;
}

/**
 * The last place a question's spots reach, or its character when it has none.
 * @param layout the walkway
 * @param index the question, from 0
 * @returns the x position in world pixels
 */
export function lastStopX(layout: WalkLayout, index: number): number {
  const spots = layout.spotCounts[index] ?? 0;
  return spots > 0 ? spotXAt(layout, index, spots - 1) : npcXAt(layout, index);
}

/**
 * The questions not talked to yet, in order.
 * @param count the number of questions
 * @param visited the questions already talked to
 * @returns their indexes, from 0
 */
export function pendingQuestions(count: number, visited: ReadonlySet<number>): number[] {
  return Array.from({ length: count }, (_, index) => index).filter(index => !visited.has(index));
}

/**
 * How far the player may walk. In `FORWARD_ONLY` they cannot walk past the first
 * character not talked to yet; in `FREE` only the end of the world stops them.
 * @param layout the walkway
 * @param navigation the navigation of the attempt
 * @param pending the questions not talked to yet, in order
 * @param worldWidth the width of the world
 * @returns the farthest x the player can reach
 */
export function maxWalkX(
  layout: WalkLayout,
  navigation: WalkNavigation,
  pending: readonly number[],
  worldWidth: number,
): number {
  if (navigation === 'FREE' || pending.length === 0) {
    return worldWidth - WORLD_TAIL / 2;
  }
  // A question with doors or a bridge lets the player reach all of its spots.
  return lastStopX(layout, pending[0]);
}

/**
 * What the player stands next to: the door, a character, or nothing. Nothing
 * while in the air, and only at the player's own level.
 * @param layout the walkway
 * @param playerX where the player stands
 * @param grounded whether the player stands on the ground
 * @param atLevel whether a point x is on the player's level
 * @returns the character's index, 'door', or null
 */
export function nearbyCharacter(
  layout: WalkLayout,
  playerX: number,
  grounded: boolean,
  atLevel: (x: number) => boolean,
): number | 'door' | null {
  if (!grounded) {
    return null;
  }
  const doorX = npcXAt(layout, layout.spotCounts.length);
  if (Math.abs(playerX - doorX) <= TALK_RANGE && atLevel(doorX)) {
    return 'door';
  }
  const index = layout.spotCounts.findIndex(
    (_, i) => Math.abs(playerX - npcXAt(layout, i)) <= TALK_RANGE && atLevel(npcXAt(layout, i)),
  );
  return index === -1 ? null : index;
}

/**
 * The spot the player stands at: the nearest one in reach. A spot is in reach
 * only within half a spot gap, so the nearest one wins over the rest.
 * @param layout the walkway
 * @param playerX where the player stands
 * @param grounded whether the player stands on the ground
 * @param atLevel whether a point x is on the player's level
 * @returns the question and the spot, or null
 */
export function nearbySpotAt(
  layout: WalkLayout,
  playerX: number,
  grounded: boolean,
  atLevel: (x: number) => boolean,
): { question: number; spot: number } | null {
  if (!grounded) {
    return null;
  }
  let best: { question: number; spot: number } | null = null;
  let bestDistance = Math.min(TALK_RANGE, layout.spotGap / 2);
  for (let question = 0; question < layout.spotCounts.length; question++) {
    for (let spot = 0; spot < layout.spotCounts[question]; spot++) {
      const x = spotXAt(layout, question, spot);
      const distance = Math.abs(playerX - x);
      if (distance <= bestDistance && atLevel(x)) {
        best = { question, spot };
        bestDistance = distance;
      }
    }
  }
  return best;
}

/**
 * The gap a plank or hole of a spot fills, to light it on the sign.
 * @param spot the spot the player stands at, if any
 * @returns its gap, or null for a door or a spot without a gap
 */
export function gapOfSpot(spot: Spot | null | undefined): number | null {
  return spot && (spot.kind === 'plank' || spot.kind === 'hole') ? spot.gap : null;
}

/**
 * Where the player goes next: the first pending character ahead of them, else
 * (in `FREE` only) the first one left, else the door.
 * @param pending the questions not talked to yet, in order
 * @param layout the walkway
 * @param playerX where the player stands
 * @param navigation the navigation of the attempt
 * @returns the question's index, or 'door'
 */
export function nextWalkTarget(
  pending: readonly number[],
  layout: WalkLayout,
  playerX: number,
  navigation: WalkNavigation,
): number | 'door' {
  const ahead = pending.find(index => npcXAt(layout, index) > playerX + TALK_RANGE / 2);
  const target = ahead ?? (navigation === 'FREE' ? pending[0] : undefined);
  return target ?? 'door';
}
