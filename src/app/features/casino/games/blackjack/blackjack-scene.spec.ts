import { describe, expect, it } from 'vitest';

import {
  createStageTheme,
  disposeObject3D,
  layoutSemicircleTable,
  readCasinoPalette,
} from '../../ui/casino-3d';
import {
  BLACKJACK_TABLE_RADIUS,
  computeDealerCardPoses,
  computeHandCardPoses,
  createCardShoe,
  createDealerChipRack,
  createDiscardTray,
  handAnchorForSeat,
} from './blackjack-scene';

describe('blackjack-scene', () => {
  it('places split hands side by side and rotates the 3rd card 90 deg when doubled', () => {
    const layout = layoutSemicircleTable(5, { radius: BLACKJACK_TABLE_RADIUS });
    const centerSeat = layout.seats[2]; // center seat facing -Z (rotationY = 0)

    const leftSplit = handAnchorForSeat(centerSeat, 0, 2);
    const rightSplit = handAnchorForSeat(centerSeat, 1, 2);
    expect(leftSplit.cardAnchor.x).toBeLessThan(centerSeat.cardAnchor.x);
    expect(rightSplit.cardAnchor.x).toBeGreaterThan(centerSeat.cardAnchor.x);
    expect(leftSplit.chipAnchor.x).toBeLessThan(rightSplit.chipAnchor.x);

    const normalPoses = computeHandCardPoses(centerSeat, 0, 1, 3, false);
    const doubledPoses = computeHandCardPoses(centerSeat, 0, 1, 3, true);
    expect(normalPoses[2].rotationY).toBeCloseTo(centerSeat.rotationY, 5);
    expect(doubledPoses[2].rotationY).toBeCloseTo(centerSeat.rotationY + Math.PI / 2, 5);
    expect(doubledPoses[2].position.y).toBeGreaterThan(doubledPoses[1].position.y);
  });

  it('spaces dealer cards cleanly along the top edge', () => {
    const layout = layoutSemicircleTable(5, { radius: BLACKJACK_TABLE_RADIUS });
    const poses = computeDealerCardPoses(layout, 3);
    expect(poses).toHaveLength(3);
    expect(poses[0].position.x).toBeLessThan(poses[1].position.x);
    expect(poses[1].position.x).toBeLessThan(poses[2].position.x);
    expect(poses[2].position.y).toBeGreaterThan(poses[0].position.y);
  });

  it('builds and disposes real-casino blackjack table hardware cleanly', () => {
    const palette = readCasinoPalette(createStageTheme());
    const layout = layoutSemicircleTable(5, { radius: BLACKJACK_TABLE_RADIUS });

    const shoe = createCardShoe(palette, layout.shoeAnchor);
    const tray = createDiscardTray(palette, layout.discardAnchor);
    const rack = createDealerChipRack(palette, layout.dealerChipAnchor);

    expect(shoe.name).toBe('blackjack-card-shoe');
    expect(tray.name).toBe('blackjack-discard-tray');
    expect(rack.name).toBe('blackjack-dealer-chip-rack');
    expect(rack.children.length).toBeGreaterThan(10);

    expect(() => disposeObject3D(shoe)).not.toThrow();
    expect(() => disposeObject3D(tray)).not.toThrow();
    expect(() => disposeObject3D(rack)).not.toThrow();
  });
});
