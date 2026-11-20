import { describe, expect, it } from 'vitest';

import { layoutCardFan, layoutRoundTable, layoutSemicircleTable } from './seat-layout';

describe('casino-3d seat-layout', () => {
  describe('layoutRoundTable', () => {
    it('places viewerSeatNo at +Z facing inward and orders remaining seats clockwise', () => {
      const layout = layoutRoundTable(4, { radius: 3, viewerSeatNo: 1 });
      expect(layout.seats).toHaveLength(4);

      const [s1, s2, s3, s4] = layout.seats;
      // Seat 1: front (+Z)
      expect(s1.position).toEqual({ x: 0, y: 0, z: 3 });
      expect(s1.rotationY).toBeCloseTo(0, 5);
      // Seat 2: clockwise -> viewer's left (-X)
      expect(s2.position.x).toBeCloseTo(-3, 5);
      expect(s2.position.z).toBeCloseTo(0, 5);
      // Seat 3: across (-Z)
      expect(s3.position.x).toBeCloseTo(0, 5);
      expect(s3.position.z).toBeCloseTo(-3, 5);
      // Seat 4: viewer's right (+X)
      expect(s4.position.x).toBeCloseTo(3, 5);
      expect(s4.position.z).toBeCloseTo(0, 5);
    });

    it('rotates table so any viewerSeatNo sits at the front (+Z)', () => {
      const layout = layoutRoundTable(6, { radius: 2.8, viewerSeatNo: 4 });
      const viewer = layout.seats.find(s => s.seatNo === 4);
      expect(viewer?.position.x).toBeCloseTo(0, 5);
      expect(viewer?.position.z).toBeCloseTo(2.8, 5);
      expect(viewer?.rotationY).toBeCloseTo(0, 5);
    });

    it('places cards and chips inside the felt radius and trick anchors near center', () => {
      const layout = layoutRoundTable(2, { radius: 3 });
      const seat1 = layout.seats[0];
      const cardDist = Math.hypot(seat1.cardAnchor.x, seat1.cardAnchor.z);
      const chipDist = Math.hypot(seat1.chipAnchor.x, seat1.chipAnchor.z);
      const trick = layout.trickCardAnchor(1);
      const trickDist = Math.hypot(trick.x, trick.z);

      expect(cardDist).toBeLessThan(3);
      expect(chipDist).toBeLessThan(cardDist);
      expect(trickDist).toBeLessThan(chipDist);
      expect(layout.centerAnchor).toEqual({ x: 0, y: 0, z: 0 });
    });

    it('returns empty seats for seatCount <= 0', () => {
      expect(layoutRoundTable(0).seats).toEqual([]);
    });
  });

  describe('layoutSemicircleTable', () => {
    it('places a single seat centered on +Z', () => {
      const layout = layoutSemicircleTable(1, { radius: 3.2 });
      expect(layout.seats).toHaveLength(1);
      expect(layout.seats[0].position.x).toBeCloseTo(0, 5);
      expect(layout.seats[0].position.z).toBeCloseTo(3.2, 5);
      expect(layout.seats[0].rotationY).toBeCloseTo(0, 5);
    });

    it('distributes 5 blackjack seats symmetrically along the front arc (seat 1 at dealer left = +X)', () => {
      const layout = layoutSemicircleTable(5, { radius: 3.2 });
      expect(layout.seats).toHaveLength(5);

      // Seat 1 on +X (dealer's left), seat 3 dead center, seat 5 on -X.
      expect(layout.seats[0].position.x).toBeGreaterThan(0);
      expect(layout.seats[2].position.x).toBeCloseTo(0, 5);
      expect(layout.seats[4].position.x).toBeLessThan(0);
      expect(layout.seats[0].position.x).toBeCloseTo(-layout.seats[4].position.x, 5);

      // Every seat lies in front of the dealer (+Z) and cards sit closer to center than betting circle.
      for (const seat of layout.seats) {
        expect(seat.position.z).toBeGreaterThan(0);
        const cardR = Math.hypot(seat.cardAnchor.x, seat.cardAnchor.z);
        const chipR = Math.hypot(seat.chipAnchor.x, seat.chipAnchor.z);
        const reserveR = Math.hypot(seat.reserveChipAnchor.x, seat.reserveChipAnchor.z);
        expect(cardR).toBeLessThan(chipR);
        expect(chipR).toBeLessThan(reserveR);
      }

      // Dealer, shoe, discard tray, and chip rack sit behind the midline (-Z).
      expect(layout.dealerCardAnchor.z).toBeLessThan(0);
      expect(layout.shoeAnchor.z).toBeLessThan(0);
      expect(layout.discardAnchor.z).toBeLessThan(0);
      expect(layout.dealerChipAnchor.z).toBeLessThan(0);
    });
  });

  describe('layoutCardFan', () => {
    it('centers cards symmetrically around anchor with ascending non-z-fighting elevations', () => {
      const poses = layoutCardFan({ x: 0, y: 0, z: 2 }, 0, 3, {
        spacing: 0.4,
        fanAngle: 0.2,
        elevationStep: 0.005,
      });

      expect(poses).toHaveLength(3);
      expect(poses[0].position.x).toBeCloseTo(-0.4, 5);
      expect(poses[1].position.x).toBeCloseTo(0, 5);
      expect(poses[2].position.x).toBeCloseTo(0.4, 5);
      expect(poses[0].elevation).toBe(0);
      expect(poses[1].elevation).toBeCloseTo(0.005, 5);
      expect(poses[2].elevation).toBeCloseTo(0.01, 5);
      expect(poses[0].rotationY).toBeCloseTo(0.1, 5);
      expect(poses[2].rotationY).toBeCloseTo(-0.1, 5);
    });
  });
});
